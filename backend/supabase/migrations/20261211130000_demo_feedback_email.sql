-- Email the operator about accepted public demo feedback through the existing beta
-- email queue. At most 25 demo emails are queued per rolling 24 hours; responses past
-- the cap are still stored and counted, only not emailed. Responses accepted before
-- this migration are never queued, because their notice said demo feedback is not emailed.
begin;

alter table private.beta_email_queue
  add column demo_feedback_id uuid references private.demo_feedback(id) on delete cascade;

alter table private.beta_email_queue drop constraint beta_email_queue_kind_check;
alter table private.beta_email_queue add constraint beta_email_queue_kind_check
  check (kind in ('operator', 'receipt', 'ready', 'paused', 'declined', 'feedback', 'demo_feedback'));

alter table private.beta_email_queue drop constraint beta_email_queue_check;
alter table private.beta_email_queue add constraint beta_email_queue_check check (
  (kind = 'feedback' and feedback_id is not null and application_id is null and demo_feedback_id is null)
  or (kind = 'demo_feedback' and demo_feedback_id is not null and application_id is null and feedback_id is null)
  or (kind not in ('feedback', 'demo_feedback') and application_id is not null
      and feedback_id is null and demo_feedback_id is null)
);

create unique index beta_email_one_per_demo_feedback
  on private.beta_email_queue (demo_feedback_id)
  where demo_feedback_id is not null;

alter table private.demo_feedback_settings
  add column daily_email_limit integer not null default 25 check (daily_email_limit >= 0);

create function private.enqueue_demo_feedback_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Runs inside the submitting transaction, which already holds the demo advisory lock.
  if (
    select count(*) from private.beta_email_queue q
    join private.demo_feedback f on f.id = q.demo_feedback_id
    where q.kind = 'demo_feedback' and f.created_at > now() - interval '24 hours'
  ) < (select daily_email_limit from private.demo_feedback_settings where id) then
    insert into private.beta_email_queue (demo_feedback_id, kind) values (new.id, 'demo_feedback');
  end if;
  return new;
end;
$$;
revoke all on function private.enqueue_demo_feedback_email() from public, anon, authenticated, service_role;

create trigger enqueue_demo_feedback_email after insert on private.demo_feedback
  for each row execute function private.enqueue_demo_feedback_email();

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
    elsif blocked_reason is null and job.kind = 'ready' then
      if not exists (select 1 from public.pilot_beadles where user_id = app.user_id and enabled) then
        blocked_reason := 'access_changed';
      elsif not private.manager_access_open() then
        if job.attempts = 0 then job.kind := 'paused';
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

commit;
