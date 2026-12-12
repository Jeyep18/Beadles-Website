-- Public /demo feedback: anonymous 1-5 ratings and optional short comments,
-- segregated from private.beta_feedback and the beta email queue.
-- Raw responses stay private; anon can only submit and read aggregate figures.
-- Owner review: select created_at, rating, comment from private.demo_feedback order by created_at desc;
begin;

create table private.demo_feedback_settings (
  id boolean primary key default true check (id),
  -- Salt for the daily visitor hash. Never exposed; rotating it unlinks stored hashes.
  hash_salt text not null check (length(hash_salt) >= 32),
  per_visitor_daily_limit integer not null default 3 check (per_visitor_daily_limit > 0),
  global_daily_limit integer not null default 300 check (global_daily_limit > 0),
  retention interval not null default interval '12 months'
);
alter table private.demo_feedback_settings enable row level security;
revoke all on private.demo_feedback_settings from public, anon, authenticated, service_role;
insert into private.demo_feedback_settings (hash_salt)
values (encode(sha256(convert_to(
  gen_random_uuid()::text || gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')), 'hex'));

create table private.demo_feedback (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique,
  input_hash text not null,
  rating smallint check (rating is null or rating between 1 and 5),
  comment text check (comment is null or length(comment) between 1 and 500),
  notice_version text not null check (length(btrim(notice_version)) between 1 and 40),
  created_at timestamptz not null default now(),
  check (rating is not null or comment is not null)
);
create index demo_feedback_created on private.demo_feedback (created_at);
alter table private.demo_feedback enable row level security;
revoke all on private.demo_feedback from public, anon, authenticated, service_role;

-- One row per hashed visitor per Manila day. No raw IP is stored; rows older than
-- yesterday are deleted on every submission.
create table private.demo_feedback_rate (
  visitor_day_hash text not null,
  day date not null,
  accepted integer not null default 0 check (accepted >= 0),
  primary key (visitor_day_hash, day)
);
alter table private.demo_feedback_rate enable row level security;
revoke all on private.demo_feedback_rate from public, anon, authenticated, service_role;

create function private.purge_expired_demo_feedback()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  removed integer;
begin
  delete from private.demo_feedback
  where created_at < now() - (select retention from private.demo_feedback_settings where id);
  get diagnostics removed = row_count;
  delete from private.demo_feedback_rate
  where day < (now() at time zone 'Asia/Manila')::date - 1;
  return removed;
end;
$$;
revoke all on function private.purge_expired_demo_feedback() from public, anon, authenticated, service_role;

create function public.submit_demo_feedback(p_input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  settings private.demo_feedback_settings%rowtype;
  submission uuid;
  fingerprint text;
  existing private.demo_feedback%rowtype;
  v_rating smallint := null;
  v_comment text := null;
  v_notice text;
  headers jsonb;
  visitor_ip text;
  today date := (now() at time zone 'Asia/Manila')::date;
  visitor text := null;
  used integer;
  v_id uuid;
begin
  if jsonb_typeof(p_input) is distinct from 'object' or octet_length(p_input::text) > 4000 then
    raise exception using errcode = '22023', message = 'Invalid feedback submission.';
  end if;
  if exists (
    select 1 from jsonb_object_keys(p_input) k
    where k not in ('submission_id', 'rating', 'comment', 'notice_version')
  ) then
    raise exception using errcode = '22023', message = 'Unexpected feedback fields.';
  end if;
  begin
    submission := (p_input->>'submission_id')::uuid;
  exception when invalid_text_representation then
    submission := null;
  end;
  if submission is null then
    raise exception using errcode = '22023', message = 'Submission ID required.';
  end if;
  fingerprint := encode(sha256(convert_to((p_input - 'submission_id')::text, 'UTF8')), 'hex');

  -- Serializes demo submissions so retries and limit counts cannot race.
  perform pg_advisory_xact_lock(7726003);
  select * into existing from private.demo_feedback where submission_id = submission;
  if found then
    if existing.input_hash <> fingerprint then
      raise exception using errcode = '23505', message = 'Submission ID already used for different input.';
    end if;
    return jsonb_build_object('id', existing.id, 'state', 'accepted');
  end if;

  if (p_input ? 'rating') and jsonb_typeof(p_input->'rating') is distinct from 'null' then
    if jsonb_typeof(p_input->'rating') is distinct from 'number'
      or (p_input->>'rating') !~ '^[1-5]$' then
      raise exception using errcode = '22023', message = 'Choose a rating from 1 to 5 stars.';
    end if;
    v_rating := (p_input->>'rating')::smallint;
  end if;

  if (p_input ? 'comment') and jsonb_typeof(p_input->'comment') is distinct from 'null' then
    if jsonb_typeof(p_input->'comment') is distinct from 'string' then
      raise exception using errcode = '22023', message = 'Keep your comment to 500 characters or fewer.';
    end if;
    v_comment := nullif(btrim(p_input->>'comment'), '');
    if length(v_comment) > 500 then
      raise exception using errcode = '22023', message = 'Keep your comment to 500 characters or fewer.';
    end if;
    if v_comment ~ '[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+' then
      raise exception using errcode = '22023', message = 'Remove email addresses from your comment.';
    end if;
  end if;

  if v_rating is null and v_comment is null then
    raise exception using errcode = '22023', message = 'Choose a rating or write a comment.';
  end if;

  if jsonb_typeof(p_input->'notice_version') is distinct from 'string'
    or btrim(p_input->>'notice_version') is distinct from private.active_privacy_notice_version() then
    raise exception using errcode = '22023', message = 'Please refresh to review the latest privacy notice.';
  end if;
  v_notice := btrim(p_input->>'notice_version');

  select * into settings from private.demo_feedback_settings where id;
  perform private.purge_expired_demo_feedback();

  if (
    select count(*) from private.demo_feedback where created_at > now() - interval '24 hours'
  ) >= settings.global_daily_limit then
    raise exception using errcode = '23514', message = 'Demo feedback is paused for today. Please try again tomorrow.';
  end if;

  -- Cloudflare sets cf-connecting-ip in front of the Supabase API. Without a usable
  -- address only the global cap applies, so missing headers never block everyone.
  begin
    headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    headers := null;
  end;
  visitor_ip := nullif(btrim(coalesce(
    headers->>'cf-connecting-ip',
    split_part(headers->>'x-forwarded-for', ',', 1)
  )), '');
  if visitor_ip is not null then
    visitor := encode(sha256(convert_to(
      settings.hash_salt || ':' || today::text || ':' || visitor_ip, 'UTF8')), 'hex');
    select accepted into used from private.demo_feedback_rate
    where visitor_day_hash = visitor and day = today;
    if coalesce(used, 0) >= settings.per_visitor_daily_limit then
      raise exception using errcode = '23514', message = 'Daily feedback limit reached. Please try again tomorrow.';
    end if;
  end if;

  insert into private.demo_feedback (submission_id, input_hash, rating, comment, notice_version)
  values (submission, fingerprint, v_rating, v_comment, v_notice)
  returning id into v_id;

  if visitor is not null then
    insert into private.demo_feedback_rate (visitor_day_hash, day, accepted)
    values (visitor, today, 1)
    on conflict (visitor_day_hash, day) do update
      set accepted = private.demo_feedback_rate.accepted + 1;
  end if;

  return jsonb_build_object('id', v_id, 'state', 'accepted');
end;
$$;
revoke all on function public.submit_demo_feedback(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.submit_demo_feedback(jsonb) to anon;

-- Aggregates only. Rows past retention are excluded even before the nightly purge runs.
create function public.demo_feedback_metrics()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'responses', count(*),
    'ratings', count(f.rating),
    'average', round(avg(f.rating)::numeric, 1)
  )
  from private.demo_feedback f
  where f.created_at >= now() - (select retention from private.demo_feedback_settings where id);
$$;
revoke all on function public.demo_feedback_metrics() from public, anon, authenticated, service_role;
grant execute on function public.demo_feedback_metrics() to anon, authenticated;

commit;
