-- Public launch hardening after the December 12 release review.
--
-- 1. Privacy notice 2026-12-12: the notice gained the public demo feedback section
--    (anonymous storage, daily network-address hash, operator email) after 2026-12-02.
-- 2. Student erasure works after a roster removal. Removal unlinks the account and can
--    delete the enrollment row, so the erasure routine records the unlinked account
--    privately, matches audit history by stable IDs only, and can finish an erasure
--    for an enrollment that no longer exists.
-- 3. Restore replay for individual erasures, mirroring class tombstones.
-- 4. Write budget sized for public use: receipts older than the retry window are pruned,
--    the daily limit applies per account, and the size check reads relation sizes
--    instead of scanning both log tables on every write.
-- 5. Demo feedback rate limiting trusts only Cloudflare's cf-connecting-ip header and
--    groups IPv6 visitors by /64.
-- 6. Row-level security on the private intake flag (defense in depth).
-- 7. Retired beta progress snapshot is no longer readable by visitors.
-- 8. Access requests and in-app feedback are deleted after 12 months.
-- 9. The public demo figure is the response count only (no gameable average).
--
-- Requires 20261202120000_v5_public_launch_controls.sql and
-- 20261211120000_public_demo_feedback.sql. Fails loudly when they are missing.
begin;

do $$
begin
  if to_regprocedure('private.erase_student_enrollment(uuid,uuid,text)') is null
    or to_regclass('private.privacy_policy_config') is null
    or to_regclass('private.demo_feedback') is null then
    raise exception 'Apply the V5 public launch and public demo feedback migrations first.';
  end if;
end;
$$;

-- 1. Privacy notice version -------------------------------------------------------

alter table private.privacy_policy_config
  alter column active_notice_version set default '2026-12-12';
update private.privacy_policy_config
  set active_notice_version = '2026-12-12', updated_at = now()
  where id;

-- Keep operator and applicant email flowing for submissions under the new notice.
-- Queue rows accepted under 2026-12-02 stay unsent, as with any notice change.
update private.beta_settings
  set email_notice_version = '2026-12-12'
  where email_notice_version = '2026-12-02';

-- 2. Erasure after roster removal ---------------------------------------------------

-- Stores only the account ID that a removal unlinked, so a later erasure can find the
-- student's join requests and audit history. Deleted with the class or the erasure.
create table private.enrollment_unlinks (
  class_id uuid not null references public.classes(id) on delete cascade,
  enrollment_id uuid not null,
  user_id uuid not null,
  unlinked_at timestamptz not null default now(),
  primary key (class_id, enrollment_id, user_id)
);
alter table private.enrollment_unlinks enable row level security;
revoke all on private.enrollment_unlinks from public, anon, authenticated, service_role;

create function private.record_enrollment_unlink()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('beadle.retention_purge', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  if old.linked_user_id is not null
    and (tg_op = 'DELETE' or new.linked_user_id is distinct from old.linked_user_id) then
    insert into private.enrollment_unlinks (class_id, enrollment_id, user_id)
    values (old.class_id, old.id, old.linked_user_id)
    on conflict do nothing;
  end if;
  return coalesce(new, old);
end;
$$;
revoke all on function private.record_enrollment_unlink() from public, anon, authenticated, service_role;

create trigger enrollments_record_unlink
  after update of linked_user_id or delete on public.enrollments
  for each row execute function private.record_enrollment_unlink();

drop function private.erase_student_enrollment(uuid, uuid, text);

create function private.erase_student_enrollment(
  p_class_id uuid,
  p_enrollment_id uuid,
  p_reason text,
  p_user_id uuid default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.classes%rowtype;
  v_enrollment public.enrollments%rowtype;
  v_found boolean;
  v_users uuid[];
  v_requests uuid[];
  v_clean_reason text;
  n_corrections integer := 0;
  n_records integer := 0;
  n_snapshots integer := 0;
  n_drafts integer := 0;
  n_join_requests integer := 0;
  n_memberships integer := 0;
  n_enrollments integer := 0;
  n_audits integer := 0;
  n_receipts integer := 0;
  v_counts jsonb;
begin
  if p_class_id is null or p_enrollment_id is null then
    raise exception using errcode = '22023', message = 'Class ID and enrollment ID are required.';
  end if;
  v_clean_reason := nullif(btrim(coalesce(p_reason, '')), '');
  if v_clean_reason is null or length(v_clean_reason) > 500 then
    raise exception using errcode = '22023', message = 'Erasure reason must be between 1 and 500 characters.';
  end if;

  perform pg_advisory_xact_lock(7726002);
  perform set_config('beadle.retention_purge', 'on', true);

  select * into c from public.classes where id = p_class_id for update;
  if not found then
    raise exception using errcode = '22023', message = 'Class not found.';
  end if;

  select * into v_enrollment
  from public.enrollments
  where class_id = p_class_id and id = p_enrollment_id
  for update;
  v_found := found;

  -- Accounts ever linked to this enrollment: the current link, any link a removal
  -- recorded, and an owner-supplied account for removals made before this migration.
  select coalesce(array_agg(distinct u), '{}') into v_users
  from (
    select v_enrollment.linked_user_id as u where v_found
    union all
    select user_id from private.enrollment_unlinks
      where class_id = p_class_id and enrollment_id = p_enrollment_id
    union all
    select p_user_id
  ) linked
  where u is not null and u <> c.main_beadle_id;

  if not v_found
    and cardinality(v_users) = 0
    and not exists (
      select 1 from public.audit_events
      where class_id = p_class_id and entity_id = p_enrollment_id
    ) then
    raise exception using errcode = '22023', message = 'Enrollment not found.';
  end if;

  delete from public.attendance_corrections
  where class_id = p_class_id and enrollment_id = p_enrollment_id;
  get diagnostics n_corrections = row_count;

  delete from public.attendance_records
  where class_id = p_class_id and enrollment_id = p_enrollment_id;
  get diagnostics n_records = row_count;

  delete from public.session_roster
  where class_id = p_class_id and enrollment_id = p_enrollment_id;
  get diagnostics n_snapshots = row_count;

  update public.attendance_drafts d
    set marks = d.marks - p_enrollment_id::text,
        roster = coalesce(
          (
            select jsonb_agg(t.elem order by t.ord)
            from jsonb_array_elements(d.roster) with ordinality as t(elem, ord)
            where t.elem->>'id' is distinct from p_enrollment_id::text
          ),
          '[]'::jsonb
        ),
        revision = d.revision + 1
  where d.class_id = p_class_id
    and (
      d.marks ? p_enrollment_id::text
      or exists (
        select 1 from jsonb_array_elements(d.roster) elem
        where elem->>'id' = p_enrollment_id::text
      )
    );
  get diagnostics n_drafts = row_count;

  select coalesce(array_agg(id), '{}') into v_requests
  from public.join_requests
  where class_id = p_class_id
    and (enrollment_id = p_enrollment_id or user_id = any(v_users));

  delete from public.join_requests where id = any(v_requests);
  get diagnostics n_join_requests = row_count;

  delete from public.enrollments
  where class_id = p_class_id and id = p_enrollment_id;
  get diagnostics n_enrollments = row_count;

  if cardinality(v_users) > 0 then
    delete from public.class_memberships
    where class_id = p_class_id
      and user_id = any(v_users)
      and role = 'student';
    get diagnostics n_memberships = row_count;
  end if;

  -- Stable identifiers only. A roster name can belong to another classmate.
  delete from public.audit_events
  where class_id = p_class_id
    and (
      entity_id = p_enrollment_id
      or entity_id = any(v_requests)
      or details->>'enrollment_id' = p_enrollment_id::text
    );
  get diagnostics n_audits = row_count;

  -- Keep each receipt so its operation ID stays consumed (a delayed retry of the
  -- original roster addition must not re-insert the erased student), but drop the
  -- result that names this enrollment.
  update public.mutation_receipts
    set result = jsonb_build_object('erased', true),
        -- Tie the marker to the class so it leaves with the class at the retention purge.
        class_id = p_class_id
  where (class_id = p_class_id or class_id is null)
    and result is distinct from jsonb_build_object('erased', true)
    and (
      result->>'id' = p_enrollment_id::text
      or result::text like '%' || p_enrollment_id::text || '%'
      or exists (
        select 1 from unnest(v_requests) r(id)
        where result::text like '%' || r.id::text || '%'
      )
    );
  get diagnostics n_receipts = row_count;

  delete from private.enrollment_unlinks
  where class_id = p_class_id and enrollment_id = p_enrollment_id;

  v_counts := jsonb_build_object(
    'attendance_corrections', n_corrections,
    'attendance_records', n_records,
    'session_roster', n_snapshots,
    'attendance_drafts_scrubbed', n_drafts,
    'join_requests', n_join_requests,
    'class_memberships', n_memberships,
    'enrollments', n_enrollments,
    'audit_events', n_audits,
    'mutation_receipts', n_receipts
  );

  insert into private.class_retention_log (
    class_id, action, scheduled_delete_after, details
  ) values (
    p_class_id,
    'owner_student_erasure',
    c.delete_after,
    jsonb_build_object('reason', v_clean_reason, 'counts', v_counts)
  );

  -- The returned IDs go into the off-database erasure ledger (no names).
  return jsonb_build_object(
    'class_id', p_class_id,
    'enrollment_id', p_enrollment_id,
    'user_ids', to_jsonb(v_users),
    'counts', v_counts
  );
end;
$$;
revoke all on function private.erase_student_enrollment(uuid, uuid, text, uuid)
  from public, anon, authenticated, service_role;

-- 3. Restore replay for individual erasures -----------------------------------------

-- p_erasures: [{"class_id": "...", "enrollment_id": "...", "user_ids": ["..."]}, ...]
-- from the off-database ledger. Classes already purged are skipped.
create function private.reapply_student_erasures(p_erasures jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  v_class uuid;
  v_enrollment uuid;
  v_user uuid;
  v_reapplied integer := 0;
  v_skipped integer := 0;
begin
  if jsonb_typeof(p_erasures) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Pass the erasure ledger as a JSON array.';
  end if;
  -- Validate the whole ledger first so a malformed entry stops the restore check.
  for item in select value from jsonb_array_elements(p_erasures) loop
    if jsonb_typeof(item) is distinct from 'object'
      or coalesce(item->>'class_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(item->>'enrollment_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or jsonb_typeof(coalesce(item->'user_ids', '[]'::jsonb)) is distinct from 'array'
      or exists (
        select 1 from jsonb_array_elements(coalesce(item->'user_ids', '[]'::jsonb)) u
        where coalesce(u #>> '{}', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      ) then
      raise exception using errcode = '22023',
        message = format('Erasure ledger entry %s is malformed. Correct it before reopening access.', item::text);
    end if;
  end loop;

  for item in select value from jsonb_array_elements(p_erasures) loop
    v_class := (item->>'class_id')::uuid;
    v_enrollment := (item->>'enrollment_id')::uuid;
    if not exists (select 1 from public.classes where id = v_class) then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    -- Record every ledger account so the erasure below covers them all.
    for v_user in
      select value::uuid from jsonb_array_elements_text(coalesce(item->'user_ids', '[]'))
    loop
      insert into private.enrollment_unlinks (class_id, enrollment_id, user_id)
      values (v_class, v_enrollment, v_user)
      on conflict do nothing;
    end loop;
    begin
      perform private.erase_student_enrollment(v_class, v_enrollment, 'Restore replay of a recorded erasure');
      v_reapplied := v_reapplied + 1;
    exception when sqlstate '22023' then
      -- Valid entry, but nothing of this enrollment exists in the restored snapshot.
      v_skipped := v_skipped + 1;
    end;
  end loop;
  return jsonb_build_object('reapplied', v_reapplied, 'skipped', v_skipped);
end;
$$;
revoke all on function private.reapply_student_erasures(jsonb) from public, anon, authenticated, service_role;

-- 4. Write budget and receipt retention ---------------------------------------------

create index if not exists mutation_receipts_by_time on public.mutation_receipts(created_at);

-- Receipts exist so an uncertain save or publish can be retried exactly. Two weeks is
-- far beyond any retry from an open page.
create function private.prune_mutation_receipts(p_keep interval default interval '14 days')
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if p_keep < interval '1 day' then
    raise exception using errcode = '22023', message = 'Keep receipts for at least one day.';
  end if;
  -- Erasure markers stay so an erased operation ID can never run again; they hold
  -- no personal data and leave with their class at the retention purge.
  delete from public.mutation_receipts
  where created_at < now() - p_keep
    and result is distinct from jsonb_build_object('erased', true);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function private.prune_mutation_receipts(interval) from public, anon, authenticated, service_role;

create or replace function private.m4_check_write_budget(p_actor uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  -- One stable cutoff lets both counts use the (actor_id, created_at) index.
  v_now timestamptz := statement_timestamp();
  recent bigint;
  daily bigint;
  bytes bigint;
begin
  select count(*) into recent from public.mutation_receipts
    where actor_id = p_actor and created_at > v_now - interval '1 minute';
  -- Per account, so one busy or abusive account cannot pause writes for everyone.
  select count(*) into daily from public.mutation_receipts
    where actor_id = p_actor and created_at > v_now - interval '24 hours';
  -- Relation size only falls after VACUUM FULL; see the operations runbook.
  bytes := pg_total_relation_size('public.mutation_receipts')
    + pg_total_relation_size('public.audit_events');
  if recent >= 120 or daily >= 5000 or bytes > 268435456 then
    raise exception using errcode = 'P0001',
      message = 'Beadles++ is temporarily not accepting changes. Keep your page open, use your usual attendance process for now, and contact the operator.';
  end if;
end;
$$;
revoke all on function private.m4_check_write_budget(uuid) from public, anon, authenticated, service_role;

-- 5. Demo feedback: trust only Cloudflare's client address header --------------------

create or replace function private.demo_feedback_visitor_ip()
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  headers jsonb;
  ip text;
begin
  begin
    headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    return null;
  end;
  -- x-forwarded-for is client-controlled before Cloudflare, so it is never used.
  ip := nullif(btrim(headers->>'cf-connecting-ip'), '');
  -- One IPv6 subscriber usually controls a whole /64, so limit by that prefix.
  if ip like '%:%' then
    begin
      return host(set_masklen(ip::inet, 64)::cidr);
    exception when others then
      return ip;
    end;
  end if;
  return ip;
end;
$$;
revoke all on function private.demo_feedback_visitor_ip() from public, anon, authenticated, service_role;

do $$
declare
  src text;
  fixed text;
begin
  select pg_get_functiondef('public.submit_demo_feedback(jsonb)'::regprocedure) into src;
  -- Whitespace-tolerant so a checkout with CRLF line endings still matches.
  fixed := regexp_replace(
    src,
    'visitor_ip := nullif\(btrim\(coalesce\(\s*headers->>''cf-connecting-ip'',\s*split_part\(headers->>''x-forwarded-for'', '','', 1\)\s*\)\), ''''\);',
    'visitor_ip := private.demo_feedback_visitor_ip();'
  );
  if fixed = src then
    raise exception 'submit_demo_feedback no longer matches the expected address lookup.';
  end if;
  execute fixed;
end;
$$;

-- 6. Defense in depth for the intake flag (private schema, no grants already) ---------

alter table private.beadle_application_intake enable row level security;

-- 8. Twelve-month retention for access requests and in-app feedback -------------------

-- Access requests are deleted 12 months after submission, but kept while the account
-- still has enabled beadle access. In-app feedback is deleted 12 months after sending.
-- Queued emails for deleted rows go with them (on delete cascade).
create function private.purge_expired_applications_and_feedback()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  n_applications integer := 0;
  n_feedback integer := 0;
  v_ids uuid[];
begin
  with gone as (
    delete from public.beadle_applications a
    where a.submitted_at < now() - interval '12 months'
      and not exists (
        select 1 from public.pilot_beadles p where p.user_id = a.user_id and p.enabled
      )
    returning a.id
  )
  select coalesce(array_agg(id), '{}') into v_ids from gone;
  n_applications := cardinality(v_ids);

  with gone as (
    delete from private.beta_feedback where created_at < now() - interval '12 months'
    returning id
  )
  select v_ids || coalesce(array_agg(id), '{}') into v_ids from gone;
  n_feedback := cardinality(v_ids) - n_applications;

  -- Account-level audit rows about those requests and messages go with them.
  delete from public.audit_events where class_id is null and entity_id = any(v_ids);

  return jsonb_build_object('applications', n_applications, 'feedback', n_feedback);
end;
$$;
revoke all on function private.purge_expired_applications_and_feedback()
  from public, anon, authenticated, service_role;

-- 9. Public demo metrics show the response count only -----------------------------------

-- Anonymous ratings can be gamed, so the public figure is the count of responses.
-- Ratings stay private for the operator.
create or replace function public.demo_feedback_metrics()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('responses', count(*))
  from private.demo_feedback f
  where f.created_at >= now() - (select retention from private.demo_feedback_settings where id);
$$;
revoke all on function public.demo_feedback_metrics() from public, anon, authenticated, service_role;
grant execute on function public.demo_feedback_metrics() to anon, authenticated;

-- 7. Retired public beta progress ----------------------------------------------------

do $$
begin
  if to_regclass('public.beta_progress_snapshot') is not null then
    revoke all on public.beta_progress_snapshot from anon, authenticated;
    drop policy if exists read_beta_progress on public.beta_progress_snapshot;
  end if;
end;
$$;

commit;
