-- Adds optional 1-5 star ratings to private.beta_feedback and exposes
-- aggregated rating metrics on public.beta_progress_snapshot.

alter table private.beta_feedback
  add column if not exists rating smallint
  check (rating is null or rating between 1 and 5);

alter table public.beta_progress_snapshot
  add column if not exists feedback_rating_avg numeric(2,1)
    check (feedback_rating_avg is null or feedback_rating_avg between 1.0 and 5.0),
  add column if not exists feedback_rating_count integer not null default 0
    check (feedback_rating_count >= 0);

grant select (feedback_rating_avg, feedback_rating_count)
  on public.beta_progress_snapshot to anon, authenticated;

create or replace function private.submit_beta_feedback(p_input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  op uuid;
  fingerprint text;
  receipt public.mutation_receipts%rowtype;
  v_category text;
  v_rating smallint := null;
  v_rating_text text;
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
    where k not in ('operation_id', 'category', 'rating', 'message', 'context_note', 'notice_version')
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

  if (p_input ? 'rating') and jsonb_typeof(p_input->'rating') is distinct from 'null' then
    if jsonb_typeof(p_input->'rating') is distinct from 'number' then
      raise exception using errcode = '22023', message = 'Choose a rating from 1 to 5 stars.';
    end if;
    v_rating_text := p_input->>'rating';
    if v_rating_text !~ '^[1-5]$' then
      raise exception using errcode = '22023', message = 'Choose a rating from 1 to 5 stars.';
    end if;
    v_rating := v_rating_text::smallint;
  end if;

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
    user_id, sender_email, category, rating, context_note, message, notice_version
  ) values (
    actor, v_email, v_category, v_rating, v_context, v_message, v_notice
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
    jsonb_build_object('operation_id', op, 'category', v_category, 'rating', v_rating, 'notice_version', v_notice)
  );
  insert into public.mutation_receipts (actor_id, operation_id, operation, input_hash, result)
  values (actor, op, 'beta_submit_feedback', fingerprint, result);

  return result;
end;
$$;

create or replace function private.claim_beta_email()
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
      'rating', fb.rating,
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

create or replace function private.refresh_beta_progress()
returns void language plpgsql set search_path = '' as $$
begin
  insert into public.beta_progress_snapshot (
    id, approved_testers, practice_sessions_published, improvements_shipped,
    feedback_rating_avg, feedback_rating_count, updated_at
  )
  select true,
    (select count(*) from public.beadle_applications a
      join public.pilot_beadles b on b.user_id = a.user_id and b.enabled
      where a.status = 'approved' and a.user_id is distinct from s.operator_user_id
        and not (a.id = any(array_remove(s.excluded_application_ids, null)))),
    s.practice_sessions_published,
    s.improvements_shipped,
    (select round(avg(f.rating)::numeric, 1) from private.beta_feedback f where f.rating is not null),
    (select count(f.rating)::integer from private.beta_feedback f where f.rating is not null),
    statement_timestamp()
  from private.beta_settings s where s.id and s.progress_started
  on conflict (id) do update set
    approved_testers = excluded.approved_testers,
    practice_sessions_published = excluded.practice_sessions_published,
    improvements_shipped = excluded.improvements_shipped,
    feedback_rating_avg = excluded.feedback_rating_avg,
    feedback_rating_count = excluded.feedback_rating_count,
    updated_at = excluded.updated_at
  where beta_progress_snapshot.updated_at <= excluded.updated_at;
end;
$$;
