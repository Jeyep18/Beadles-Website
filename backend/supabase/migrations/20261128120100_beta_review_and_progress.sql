create table private.beta_settings (
  id boolean primary key default true check (id),
  operator_user_id uuid references auth.users(id) on delete set null,
  operator_email text check (operator_email ~ '^[^@[:space:]]+@adnu[.]edu[.]ph$'),
  email_notice_version text,
  applicant_emails_enabled boolean not null default false,
  progress_started boolean not null default false,
  excluded_application_ids uuid[] not null default '{}',
  practice_sessions_published integer not null default 0 check (practice_sessions_published >= 0),
  improvements_shipped integer not null default 0 check (improvements_shipped >= 0)
);
insert into private.beta_settings default values;
alter table private.beta_settings enable row level security;
revoke all on private.beta_settings from public, anon, authenticated, service_role;

create table private.beta_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sender_email text not null check (sender_email = lower(sender_email) and sender_email ~ '^[^@[:space:]]+@adnu[.]edu[.]ph$'),
  category text not null check (category in ('bug', 'suggestion', 'general')),
  context_note text check (context_note is null or length(btrim(context_note)) between 1 and 200),
  message text not null check (length(btrim(message)) between 10 and 2000),
  notice_version text not null check (length(btrim(notice_version)) between 1 and 40),
  created_at timestamptz not null default now()
);
create index beta_feedback_user_recent on private.beta_feedback (user_id, created_at desc);
alter table private.beta_feedback enable row level security;
revoke all on private.beta_feedback from public, anon, authenticated, service_role;

create table private.beta_email_queue (
  id uuid primary key default gen_random_uuid(),
  application_id uuid references public.beadle_applications(id) on delete cascade,
  feedback_id uuid references private.beta_feedback(id) on delete cascade,
  kind text not null check (kind in ('operator', 'receipt', 'ready', 'paused', 'declined', 'feedback')),
  state text not null default 'pending'
    check (state in ('pending', 'sending', 'sent', 'failed', 'needs_review', 'manually_handled')),
  attempts integer not null default 0,
  first_attempt_at timestamptz,
  next_attempt_at timestamptz not null default now(),
  uncertain boolean not null default false,
  provider_id text,
  last_outcome text,
  updated_at timestamptz not null default now(),
  check (
    (kind = 'feedback' and feedback_id is not null and application_id is null)
    or (kind <> 'feedback' and application_id is not null and feedback_id is null)
  )
);
create unique index beta_email_one_per_event
  on private.beta_email_queue (application_id, (case when kind in ('ready','paused','declined') then 'decision' else kind end))
  where application_id is not null;
create unique index beta_email_one_per_feedback
  on private.beta_email_queue (feedback_id)
  where feedback_id is not null;
create index beta_email_due on private.beta_email_queue (next_attempt_at) where state in ('pending', 'sending');
alter table private.beta_email_queue enable row level security;
revoke all on private.beta_email_queue from public, anon, authenticated, service_role;

create function private.enqueue_beta_email()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  send_applicant boolean := coalesce(
    (select applicant_emails_enabled from private.beta_settings where id),
    false
  );
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    insert into private.beta_email_queue(application_id, kind) values (new.id, 'operator');
    if send_applicant then
      insert into private.beta_email_queue(application_id, kind) values (new.id, 'receipt');
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('approved', 'denied') then
    if send_applicant then
      insert into private.beta_email_queue(application_id, kind) values
        (new.id, case
          when new.status = 'denied' then 'declined'
          when private.manager_access_open() then 'ready'
          else 'paused'
        end);
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.enqueue_beta_email() from public, anon, authenticated, service_role;

-- The helper grants permission after updating the decision. Check both again before sending.
create trigger enqueue_beta_email after insert or update of status
  on public.beadle_applications for each row execute function private.enqueue_beta_email();

create or replace function private.review_beadle_application(
  p_application_id uuid, p_decision text, p_note text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  app public.beadle_applications%rowtype;
  clean_note text := nullif(btrim(p_note), '');
begin
  if p_decision is null or p_decision not in ('approved', 'denied') then
    raise exception using errcode = '22023', message = 'Invalid review decision.';
  end if;
  if length(clean_note) > 500 then
    raise exception using errcode = '22023', message = 'Decision note must be 500 characters or fewer.';
  end if;

  update public.beadle_applications
    set status = p_decision, reviewed_at = now(), decision_note = clean_note
    where id = p_application_id and status = 'pending'
    returning * into app;
  if not found then
    raise exception using errcode = 'PT409', message = 'Application is no longer pending or does not exist.';
  end if;

  if p_decision = 'approved' then
    insert into public.pilot_beadles (user_id, enabled)
    values (app.user_id, true)
    on conflict (user_id) do update set enabled = true;

    insert into private.pilot_beadle_permissions (email, approved_at, claimed_by, claimed_at)
    values (app.applicant_email, now(), app.user_id, now())
    on conflict (email) do update
      set claimed_by = excluded.claimed_by,
          claimed_at = coalesce(private.pilot_beadle_permissions.claimed_at, excluded.claimed_at);
  end if;

  return jsonb_build_object(
    'id', app.id, 'user_id', app.user_id, 'status', app.status,
    'approvals_open', private.manager_access_open()
  );
end;
$$;
revoke all on function private.review_beadle_application(uuid, text, text) from public, anon, authenticated, service_role;

create function private.require_beta_operator()
returns void language plpgsql stable set search_path = '' as $$
begin
  if not private.current_user_is_eligible() or not exists (
    select 1 from private.beta_settings s
    join auth.users u on u.id = s.operator_user_id and lower(u.email) = s.operator_email
    where s.id and u.id = (select auth.uid())
  ) then
    raise exception using errcode = '42501', message = 'Operator access required.';
  end if;
end;
$$;
revoke all on function private.require_beta_operator() from public, anon, authenticated, service_role;

create function private.get_beta_application(p_application_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  perform private.require_beta_operator();
  perform set_config('response.headers', '[{"Cache-Control":"no-store"}]', true);
  select jsonb_build_object(
    'applicant_name', applicant_name, 'applicant_email', applicant_email,
    'referral_source', referral_source, 'submitted_at', submitted_at, 'status', status
  ) into result
  from public.beadle_applications where id = p_application_id;
  if not found then
    raise exception using errcode = 'PT404', message = 'Application not found.';
  end if;
  return result;
end;
$$;

create function private.decide_beta_application(p_application_id uuid, p_decision text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_beta_operator();
  perform private.review_beadle_application(p_application_id, p_decision);
end;
$$;

create function private.submit_beta_feedback(p_input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  op uuid;
  fingerprint text;
  receipt public.mutation_receipts%rowtype;
  v_category text;
  v_message text;
  v_context text;
  v_notice text;
  v_email text;
  v_id uuid;
  result jsonb;
begin
  if actor is null or not private.current_user_is_eligible() then
    raise exception using errcode = '42501', message = 'University Google access required.';
  end if;
  if jsonb_typeof(p_input) is distinct from 'object'
    or not (p_input ? 'operation_id')
    or octet_length(p_input::text) > 12000 then
    raise exception using errcode = '22023', message = 'Invalid feedback submission.';
  end if;
  if exists (
    select 1 from jsonb_object_keys(p_input) k
    where k not in ('operation_id', 'category', 'message', 'context_note', 'notice_version')
  ) then
    raise exception using errcode = '22023', message = 'Unexpected feedback fields.';
  end if;

  begin
    op := (p_input->>'operation_id')::uuid;
  exception when invalid_text_representation then
    op := null;
  end;
  if op is null then
    raise exception using errcode = '22023', message = 'Operation ID required.';
  end if;
  fingerprint := encode(sha256(convert_to((p_input - 'operation_id')::text, 'UTF8')), 'hex');

  perform pg_advisory_xact_lock(7726002);
  select * into receipt from public.mutation_receipts where actor_id = actor and operation_id = op;
  if found then
    if receipt.operation <> 'beta_submit_feedback' or receipt.input_hash <> fingerprint then
      raise exception using errcode = '23505', message = 'Operation ID already used for different input.';
    end if;
    return receipt.result;
  end if;

  if jsonb_typeof(p_input->'category') is distinct from 'string'
    or p_input->>'category' not in ('bug', 'suggestion', 'general') then
    raise exception using errcode = '22023', message = 'Choose a feedback category.';
  end if;
  v_category := p_input->>'category';

  if jsonb_typeof(p_input->'message') is distinct from 'string' then
    raise exception using errcode = '22023', message = 'Enter between 10 and 2,000 characters of feedback.';
  end if;
  v_message := btrim(p_input->>'message');
  if length(v_message) not between 10 and 2000 then
    raise exception using errcode = '22023', message = 'Enter between 10 and 2,000 characters of feedback.';
  end if;

  v_context := null;
  if (p_input ? 'context_note') and jsonb_typeof(p_input->'context_note') is distinct from 'null' then
    if jsonb_typeof(p_input->'context_note') is distinct from 'string' then
      raise exception using errcode = '22023', message = 'Keep the device or page note to 200 characters or fewer.';
    end if;
    v_context := nullif(btrim(p_input->>'context_note'), '');
    if v_context is not null and length(v_context) > 200 then
      raise exception using errcode = '22023', message = 'Keep the device or page note to 200 characters or fewer.';
    end if;
  end if;

  if jsonb_typeof(p_input->'notice_version') is distinct from 'string'
    or length(btrim(p_input->>'notice_version')) not between 1 and 40 then
    raise exception using errcode = '22023', message = 'Invalid privacy notice version.';
  end if;
  v_notice := btrim(p_input->>'notice_version');

  if (
    select count(*) from private.beta_feedback
    where user_id = actor and created_at > now() - interval '24 hours'
  ) >= 5 then
    raise exception using errcode = '23514', message = 'Daily feedback limit reached. Please try again tomorrow.';
  end if;

  select lower(u.email) into v_email from auth.users u where u.id = actor;

  insert into private.beta_feedback (
    user_id, sender_email, category, context_note, message, notice_version
  ) values (
    actor, v_email, v_category, v_context, v_message, v_notice
  ) returning id into v_id;

  insert into private.beta_email_queue (feedback_id, kind)
  values (v_id, 'feedback');

  result := jsonb_build_object('id', v_id, 'state', 'queued');

  insert into public.audit_events (class_id, actor_id, operation, entity_id, details)
  values (
    null,
    actor,
    'beta_submit_feedback',
    v_id,
    jsonb_build_object('operation_id', op, 'category', v_category, 'notice_version', v_notice)
  );
  insert into public.mutation_receipts (actor_id, operation_id, operation, input_hash, result)
  values (actor, op, 'beta_submit_feedback', fingerprint, result);

  return result;
end;
$$;

create function public.get_beta_application(p_application_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.get_beta_application(p_application_id);
$$;
create function public.decide_beta_application(p_application_id uuid, p_decision text)
returns void language sql security invoker set search_path = '' as $$
  select private.decide_beta_application(p_application_id, p_decision);
$$;
create function public.submit_beta_feedback(p_input jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.submit_beta_feedback(p_input);
$$;

revoke all on function private.get_beta_application(uuid), private.decide_beta_application(uuid, text),
  private.submit_beta_feedback(jsonb),
  public.get_beta_application(uuid), public.decide_beta_application(uuid, text),
  public.submit_beta_feedback(jsonb)
  from public, anon, authenticated, service_role;
grant execute on function private.get_beta_application(uuid), private.decide_beta_application(uuid, text),
  private.submit_beta_feedback(jsonb),
  public.get_beta_application(uuid), public.decide_beta_application(uuid, text),
  public.submit_beta_feedback(jsonb) to authenticated;

create function private.claim_beta_email()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  job private.beta_email_queue%rowtype;
  app public.beadle_applications%rowtype;
  fb private.beta_feedback%rowtype;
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
    and (q.kind in ('operator', 'feedback') or settings.applicant_emails_enabled)
    and (
      (q.application_id is not null and a.notice_version = settings.email_notice_version)
      or (q.feedback_id is not null and f.notice_version = settings.email_notice_version)
    )
  order by q.next_attempt_at, q.id limit 1 for update of q skip locked;
  if not found then return null; end if;

  acceptance_uncertain := job.uncertain or job.state = 'sending';
  if job.attempts >= 5 or job.first_attempt_at <= now() - interval '23 hours' then
    blocked_reason := 'retry_window_closed';
  end if;

  if job.kind = 'feedback' then
    select * into fb from private.beta_feedback where id = job.feedback_id;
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
      'contextNote', fb.context_note,
      'message', fb.message,
      'submittedAt', fb.created_at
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

create function private.finish_beta_email(p_id uuid, p_attempt integer, p_outcome text, p_provider_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_outcome is null or p_outcome not in ('accepted', 'rate_limited', 'uncertain', 'rejected', 'conflict')
    or (p_outcome = 'accepted' and not coalesce(p_provider_id ~ '^[a-zA-Z0-9_-]{1,100}$', false)) then
    raise exception using errcode = '22023', message = 'Invalid email outcome.';
  end if;
  update private.beta_email_queue set
    state = case
      when p_outcome = 'accepted' then 'sent'
      when p_outcome = 'conflict' then 'needs_review'
      when p_outcome in ('rate_limited', 'uncertain') and attempts < 5 then 'pending'
      when uncertain or p_outcome = 'uncertain' then 'needs_review'
      else 'failed'
    end,
    uncertain = p_outcome <> 'accepted' and (uncertain or p_outcome in ('uncertain','conflict')),
    provider_id = case when p_outcome = 'accepted' then p_provider_id end,
    last_outcome = p_outcome, updated_at = now(),
    next_attempt_at = now() + interval '1 minute' * power(2, attempts - 1)
  where id = p_id and state = 'sending' and attempts = p_attempt;
  return found;
end;
$$;

create function public.claim_beta_email()
returns jsonb language sql security invoker set search_path = '' as $$
  select private.claim_beta_email();
$$;
create function public.finish_beta_email(p_id uuid, p_attempt integer, p_outcome text, p_provider_id text)
returns boolean language sql security invoker set search_path = '' as $$
  select private.finish_beta_email(p_id, p_attempt, p_outcome, p_provider_id);
$$;
revoke all on function private.claim_beta_email(), private.finish_beta_email(uuid, integer, text, text),
  public.claim_beta_email(), public.finish_beta_email(uuid, integer, text, text)
  from public, anon, authenticated, service_role;
grant usage on schema private to service_role;
grant execute on function private.claim_beta_email(), private.finish_beta_email(uuid, integer, text, text),
  public.claim_beta_email(), public.finish_beta_email(uuid, integer, text, text) to service_role;

create table public.beta_progress_snapshot (
  id boolean primary key default true check (id),
  approved_testers integer not null check (approved_testers >= 0),
  practice_sessions_published integer not null check (practice_sessions_published >= 0),
  improvements_shipped integer not null check (improvements_shipped >= 0),
  updated_at timestamptz not null
);
alter table public.beta_progress_snapshot enable row level security;
revoke all on public.beta_progress_snapshot from public, anon, authenticated, service_role;
grant select (approved_testers, practice_sessions_published, improvements_shipped, updated_at)
  on public.beta_progress_snapshot to anon, authenticated;
create policy read_beta_progress on public.beta_progress_snapshot for select to anon, authenticated using (true);

create function private.refresh_beta_progress()
returns void language plpgsql set search_path = '' as $$
begin
  insert into public.beta_progress_snapshot (
    id, approved_testers, practice_sessions_published, improvements_shipped, updated_at
  )
  select true,
    (select count(*) from public.beadle_applications a
      join public.pilot_beadles b on b.user_id = a.user_id and b.enabled
      where a.status = 'approved' and a.user_id is distinct from s.operator_user_id
        and not (a.id = any(array_remove(s.excluded_application_ids, null)))),
    s.practice_sessions_published, s.improvements_shipped, statement_timestamp()
  from private.beta_settings s where s.id and s.progress_started
  on conflict (id) do update set
    approved_testers = excluded.approved_testers,
    practice_sessions_published = excluded.practice_sessions_published,
    improvements_shipped = excluded.improvements_shipped,
    updated_at = excluded.updated_at
  where beta_progress_snapshot.updated_at <= excluded.updated_at;
end;
$$;
revoke all on function private.refresh_beta_progress() from public, anon, authenticated, service_role;
