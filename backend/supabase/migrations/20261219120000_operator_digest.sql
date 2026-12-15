-- P1-9 daily operator digest (2026-12-19).
-- private.enqueue_operator_digest() (scheduled at 08:00 Asia/Manila, see beta-cron.sql)
-- queues one 'digest' email per Manila day, only when there is something to act on:
-- pending applications, new applications or feedback in the last 24 hours, or email
-- jobs that failed or need review. The worker sends it to the operator like other
-- operator-bound mail; the figures are computed when the email is claimed.
begin;

alter table private.beta_email_queue add column digest_date date;

alter table private.beta_email_queue drop constraint beta_email_queue_kind_check;
alter table private.beta_email_queue add constraint beta_email_queue_kind_check
  check (kind in ('operator', 'receipt', 'ready', 'paused', 'declined', 'feedback', 'demo_feedback',
    'access_open', 'digest'));

alter table private.beta_email_queue drop constraint beta_email_queue_check;
alter table private.beta_email_queue add constraint beta_email_queue_check check (
  (kind = 'feedback' and feedback_id is not null and application_id is null and demo_feedback_id is null
    and digest_date is null)
  or (kind = 'demo_feedback' and demo_feedback_id is not null and application_id is null and feedback_id is null
    and digest_date is null)
  or (kind = 'digest' and digest_date is not null and application_id is null and feedback_id is null
    and demo_feedback_id is null)
  or (kind not in ('feedback', 'demo_feedback', 'digest') and application_id is not null
      and feedback_id is null and demo_feedback_id is null and digest_date is null)
);

create unique index beta_email_one_digest_per_day
  on private.beta_email_queue (digest_date)
  where digest_date is not null;

create function private.operator_digest_summary()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pendingApplications', (select count(*) from public.beadle_applications where status = 'pending'),
    'newApplications',
      (select count(*) from public.beadle_applications where submitted_at > now() - interval '24 hours'),
    'feedback', (select count(*) from private.beta_feedback where created_at > now() - interval '24 hours'),
    'feedbackAverage', (select round(avg(rating), 1) from private.beta_feedback
      where created_at > now() - interval '24 hours'),
    'demoFeedback', (select count(*) from private.demo_feedback where created_at > now() - interval '24 hours'),
    'demoAverage', (select round(avg(rating), 1) from private.demo_feedback
      where created_at > now() - interval '24 hours'),
    'emailIssues', (select count(*) from private.beta_email_queue where state in ('failed', 'needs_review')),
    'applicationsOpen', coalesce((select is_open from private.beadle_application_intake where id), false),
    'managerAccessOpen', private.manager_access_open(),
    'appHold', coalesce((select app_hold from private.launch_controls where id), true)
  );
$$;
revoke all on function private.operator_digest_summary() from public, anon, authenticated, service_role;

create function private.enqueue_operator_digest()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  s jsonb := private.operator_digest_summary();
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  if (s->>'pendingApplications')::int + (s->>'newApplications')::int + (s->>'feedback')::int
     + (s->>'demoFeedback')::int + (s->>'emailIssues')::int = 0 then
    return false;
  end if;
  insert into private.beta_email_queue (kind, digest_date) values ('digest', today)
  on conflict (digest_date) where digest_date is not null do nothing;
  return found;
end;
$$;
revoke all on function private.enqueue_operator_digest() from public, anon, authenticated, service_role;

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
    and (q.kind in ('operator', 'feedback', 'demo_feedback', 'digest') or settings.applicant_emails_enabled)
    and (
      (q.application_id is not null and a.notice_version = settings.email_notice_version)
      or (q.feedback_id is not null and f.notice_version = settings.email_notice_version)
      -- Demo responses are queued only under the notice that discloses this email.
      or q.demo_feedback_id is not null
      or q.kind = 'digest'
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
  elsif job.kind = 'digest' then
    null;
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

  if job.kind = 'digest' then
    return jsonb_build_object(
      'id', job.id, 'attempt', job.attempts, 'kind', 'digest',
      'recipient', settings.operator_email,
      'date', job.digest_date
    ) || private.operator_digest_summary();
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

commit;
