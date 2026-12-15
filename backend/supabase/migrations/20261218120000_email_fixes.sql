-- P1-8 email fixes (2026-12-18):
-- 1. Stale email jobs expire: pending jobs never attempted for 7 days become
--    failed/expired_unsent (visible on /operator) instead of sending late.
-- 2. "Access is now open" email: when new beadle access opens, applicants approved
--    while it was paused get one access_open email (only if applicant emails are on).
-- 3. /operator flags pending applicants whose beadle access was previously disabled,
--    because approving re-enables it.
begin;

alter table private.beta_email_queue drop constraint beta_email_queue_kind_check;
alter table private.beta_email_queue add constraint beta_email_queue_kind_check
  check (kind in ('operator', 'receipt', 'ready', 'paused', 'declined', 'feedback', 'demo_feedback', 'access_open'));

create or replace function private.claim_beta_email()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  job private.beta_email_queue%rowtype;
  app public.beadle_applications%rowtype;
  fb private.beta_feedback%rowtype;
  demo private.demo_feedback%rowtype;
  settings private.beta_settings%rowtype;
  acceptance_uncertain boolean;
  blocked_reason text;
begin
  -- Jobs that never became sendable (applicant emails switched off, or a notice
  -- version change) expire after 7 days so they surface on /operator instead of
  -- sending a stale message much later.
  update private.beta_email_queue set
    state = 'failed', last_outcome = 'expired_unsent', updated_at = now()
  where state = 'pending' and attempts = 0 and next_attempt_at < now() - interval '7 days';

  select * into settings from private.beta_settings where id;
  if settings.email_notice_version is null or settings.operator_user_id is null
    or settings.operator_email is null then
    return null;
  end if;

  select q.* into job from private.beta_email_queue q
  left join public.beadle_applications a on a.id = q.application_id
  left join private.beta_feedback f on f.id = q.feedback_id
  where q.state in ('pending', 'sending') and q.next_attempt_at <= now()
    and (q.kind in ('operator', 'feedback', 'demo_feedback') or settings.applicant_emails_enabled)
    and (
      (q.application_id is not null and a.notice_version = settings.email_notice_version)
      or (q.feedback_id is not null and f.notice_version = settings.email_notice_version)
      -- Demo responses are queued only under the notice that discloses this email.
      or q.demo_feedback_id is not null
    )
  order by q.next_attempt_at, q.id limit 1 for update of q skip locked;
  if not found then return null; end if;

  acceptance_uncertain := job.uncertain or job.state = 'sending';
  if job.attempts >= 5 or job.first_attempt_at <= now() - interval '23 hours' then
    blocked_reason := 'retry_window_closed';
  end if;

  if job.kind = 'feedback' then
    select * into fb from private.beta_feedback where id = job.feedback_id;
  elsif job.kind = 'demo_feedback' then
    select * into demo from private.demo_feedback where id = job.demo_feedback_id;
  else
    select * into app from public.beadle_applications where id = job.application_id;
    if blocked_reason is null and job.kind <> 'operator' and not exists (
      select 1 from auth.users u join auth.identities i on i.user_id = u.id and i.provider = 'google'
      where u.id = app.user_id and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false)
        and lower(u.email) = app.applicant_email
        and lower(i.identity_data ->> 'email') = app.applicant_email
        and (i.identity_data -> 'email_verified') = 'true'::jsonb
    ) then
      blocked_reason := 'recipient_changed';
    elsif blocked_reason is null and job.kind in ('ready', 'access_open') then
      if not exists (select 1 from public.pilot_beadles where user_id = app.user_id and enabled) then
        blocked_reason := 'access_changed';
      elsif not private.manager_access_open() then
        if job.kind = 'ready' and job.attempts = 0 then job.kind := 'paused';
        else blocked_reason := 'access_changed';
        end if;
      end if;
    end if;
  end if;

  if blocked_reason is not null then
    update private.beta_email_queue set
      state = case when blocked_reason = 'retry_window_closed' and not acceptance_uncertain then 'failed' else 'needs_review' end,
      uncertain = acceptance_uncertain, last_outcome = blocked_reason, updated_at = now()
    where id = job.id;
    return jsonb_build_object('skipped', true);
  end if;

  update private.beta_email_queue set
    kind = job.kind, state = 'sending', attempts = attempts + 1,
    first_attempt_at = coalesce(first_attempt_at, now()),
    next_attempt_at = now() + interval '2 minutes', uncertain = acceptance_uncertain,
    last_outcome = 'sending', updated_at = now()
  where id = job.id returning * into job;

  if job.kind = 'feedback' then
    return jsonb_build_object(
      'id', job.id, 'attempt', job.attempts, 'kind', 'feedback',
      'feedbackId', fb.id,
      'recipient', settings.operator_email,
      'senderEmail', fb.sender_email,
      'category', fb.category,
      'rating', fb.rating,
      'contextNote', fb.context_note,
      'message', fb.message,
      'submittedAt', fb.created_at
    );
  end if;

  if job.kind = 'demo_feedback' then
    return jsonb_build_object(
      'id', job.id, 'attempt', job.attempts, 'kind', 'demo_feedback',
      'demoFeedbackId', demo.id,
      'recipient', settings.operator_email,
      'rating', demo.rating,
      'comment', demo.comment,
      'submittedAt', demo.created_at
    );
  end if;

  return jsonb_build_object(
    'id', job.id, 'attempt', job.attempts, 'kind', job.kind,
    'applicationId', app.id,
    'recipient', case when job.kind = 'operator' then settings.operator_email else app.applicant_email end,
    'firstName', case when job.kind <> 'operator' then substring(app.applicant_name from '[^[:space:]]+') end
  );
end;
$$;

create function private.enqueue_access_open_emails()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.approvals_open or not new.approvals_open
    or not coalesce((select applicant_emails_enabled from private.beta_settings where id), false) then
    return new;
  end if;
  -- One per application (the unique event index keeps access_open separate from the
  -- decision email). Skip anyone whose decision email already said access is ready.
  insert into private.beta_email_queue (application_id, kind)
  select a.id, 'access_open'
  from public.beadle_applications a
  join public.pilot_beadles pb on pb.user_id = a.user_id and pb.enabled
  where a.status = 'approved'
    and not exists (
      select 1 from private.beta_email_queue q
      where q.application_id = a.id
        and (q.kind = 'access_open' or (q.kind = 'ready' and q.state in ('pending', 'sending', 'sent')))
    );
  return new;
end;
$$;
revoke all on function private.enqueue_access_open_emails() from public, anon, authenticated, service_role;

create trigger enqueue_access_open_emails after update of approvals_open
  on private.manager_access_config for each row execute function private.enqueue_access_open_emails();

create or replace function private.operator_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_beta_operator();
  perform set_config('response.headers', '[{"Cache-Control":"no-store"}]', true);
  return jsonb_build_object(
    'generated_at', now(),
    'launch', private.launch_state(),
    'pending_count',
      (select count(*) from public.beadle_applications where status = 'pending'),
    'pending_applications', coalesce((
      select jsonb_agg(row_to_json(p)::jsonb order by p.submitted_at, p.id)
      from (
        select a.id, a.applicant_name, a.applicant_email, a.referral_source, a.submitted_at,
          exists (
            select 1 from public.pilot_beadles pb where pb.user_id = a.user_id and not pb.enabled
          ) as previously_disabled
        from public.beadle_applications a
        where a.status = 'pending'
        order by a.submitted_at, a.id
        limit 200
      ) p
    ), '[]'::jsonb),
    'recent_decisions', coalesce((
      select jsonb_agg(row_to_json(d)::jsonb order by d.reviewed_at desc, d.id)
      from (
        select id, applicant_name, applicant_email, status, reviewed_at
        from public.beadle_applications
        where status <> 'pending' and reviewed_at is not null
        order by reviewed_at desc, id
        limit 10
      ) d
    ), '[]'::jsonb),
    'beta_feedback', coalesce((
      select jsonb_agg(row_to_json(f)::jsonb order by f.created_at desc, f.id)
      from (
        select id, sender_email, category, rating, context_note, message, created_at
        from private.beta_feedback
        order by created_at desc, id
        limit 30
      ) f
    ), '[]'::jsonb),
    'demo_feedback', coalesce((
      select jsonb_agg(row_to_json(f)::jsonb order by f.created_at desc, f.id)
      from (
        select id, rating, comment, created_at
        from private.demo_feedback
        order by created_at desc, id
        limit 30
      ) f
    ), '[]'::jsonb),
    'email_counts', (
      select jsonb_build_object(
        'pending', count(*) filter (where state in ('pending', 'sending')),
        'failed', count(*) filter (where state = 'failed'),
        'needs_review', count(*) filter (where state = 'needs_review')
      )
      from private.beta_email_queue
    ),
    'email_issues', coalesce((
      select jsonb_agg(row_to_json(e)::jsonb order by e.updated_at desc, e.id)
      from (
        select q.id, q.kind, q.state, q.attempts, q.last_outcome, q.updated_at,
          coalesce(a.applicant_email, f.sender_email) as recipient_context
        from private.beta_email_queue q
        left join public.beadle_applications a on a.id = q.application_id
        left join private.beta_feedback f on f.id = q.feedback_id
        where q.state in ('failed', 'needs_review')
        order by q.updated_at desc, q.id
        limit 50
      ) e
    ), '[]'::jsonb)
  );
end;
$$;

commit;
