begin;

create table public.class_capacity_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  requested_slots integer not null check (requested_slots between 1 and 8),
  reason text not null check (reason = btrim(reason, E' \t\r\n') and length(reason) between 10 and 500),
  status text not null default 'pending' check (status in ('pending','approved','partially_approved','declined')),
  granted_slots integer,
  allowance_before integer not null check (allowance_before between 1 and 10),
  allowance_after integer check (allowance_after between 1 and 10),
  decision_note text check (length(decision_note) <= 500),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  notice_version text not null,
  check (case when status = 'pending' then
    granted_slots is null and allowance_after is null and reviewed_at is null and decision_note is null
  else
    granted_slots is not null and reviewed_at is not null and allowance_after is not null
    and allowance_after = allowance_before + granted_slots
    and case status when 'approved' then granted_slots = requested_slots
      when 'declined' then granted_slots = 0
      else granted_slots between 1 and requested_slots - 1 end
  end)
);
create unique index one_pending_capacity_request on public.class_capacity_requests(user_id) where status = 'pending';
create index capacity_request_history on public.class_capacity_requests(user_id, created_at desc);
alter table public.class_capacity_requests enable row level security;
revoke all on public.class_capacity_requests from public, anon, authenticated;
grant select on public.class_capacity_requests to authenticated;
create policy own_capacity_requests on public.class_capacity_requests for select to authenticated
  using (user_id = (select auth.uid()) and (select private.current_user_is_eligible()));

create function private.review_class_capacity(p_request_id uuid, p_granted_slots integer, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  req public.class_capacity_requests%rowtype;
  manager public.pilot_beadles%rowtype;
  decision jsonb;
begin
  perform private.require_beta_operator();
  perform pg_advisory_xact_lock(7726002);
  select * into req from public.class_capacity_requests where id = p_request_id for update;
  if req.status is distinct from 'pending' then
    raise exception using errcode = 'PT409', message = 'Request already reviewed.';
  end if;
  if p_granted_slots is null or p_granted_slots not between 0 and req.requested_slots then
    raise exception using errcode = '22023', message = 'Invalid granted slots.';
  end if;
  if length(p_note) > 500 then
    raise exception using errcode = '22023', message = 'Decision note too long.';
  end if;
  select * into manager from public.pilot_beadles where user_id = req.user_id for update;
  if not found then
    raise exception using errcode = 'PT409', message = 'Manager unavailable.';
  end if;
  if p_granted_slots > 0 then
    if not manager.enabled then
      raise exception using errcode = '42501', message = 'Manager access is suspended.';
    end if;
    if manager.class_allowance + p_granted_slots > 10 then
      raise exception using errcode = '22023', message = 'Class allowance exceeds 10.';
    end if;
    update public.pilot_beadles set class_allowance = class_allowance + p_granted_slots
      where user_id = req.user_id;
  end if;
  update public.class_capacity_requests set
    status = case when p_granted_slots = 0 then 'declined'
      when p_granted_slots = requested_slots then 'approved' else 'partially_approved' end,
    granted_slots = p_granted_slots, decision_note = nullif(btrim(p_note, E' \t\r\n'), ''),
    allowance_before = manager.class_allowance, allowance_after = manager.class_allowance + p_granted_slots,
    reviewed_at = now()
  where id = req.id returning * into req;
  decision := jsonb_build_object('id', req.id, 'status', req.status, 'granted_slots', req.granted_slots,
    'allowance_before', req.allowance_before, 'allowance_after', req.allowance_after,
    'reviewed_at', req.reviewed_at);
  insert into public.audit_events(actor_id, operation, entity_id, details)
    values(auth.uid(), 'review_class_capacity', req.id, decision);
  return decision || jsonb_build_object('decision_note', req.decision_note);
end;
$$;

create function private.adjust_class_capacity(
  p_user_id uuid, p_class_allowance integer, p_expected_allowance integer, p_note text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  adjustment_note text := nullif(btrim(p_note, E' \t\r\n'), '');
  previous integer;
  result jsonb;
begin
  perform private.require_beta_operator();
  perform pg_advisory_xact_lock(7726002);
  if p_class_allowance is null or p_class_allowance not between 1 and 10 then
    raise exception using errcode = '22023', message = 'Invalid class allowance.';
  end if;
  if length(p_note) > 500 then
    raise exception using errcode = '22023', message = 'Decision note too long.';
  end if;
  if adjustment_note is null then
    raise exception using errcode = '22023', message = 'Adjustment note required.';
  end if;
  select class_allowance into previous from public.pilot_beadles where user_id = p_user_id for update;
  if not found then
    raise exception using errcode = 'PT409', message = 'Manager unavailable.';
  end if;
  if previous is distinct from p_expected_allowance then
    raise exception using errcode = 'PT409', message = 'Class allowance changed.';
  end if;
  update public.pilot_beadles set class_allowance = p_class_allowance where user_id = p_user_id;
  result := jsonb_build_object('user_id', p_user_id, 'allowance_before', previous, 'allowance_after', p_class_allowance);
  insert into public.audit_events(actor_id, operation, entity_id, details)
    values(auth.uid(), 'adjust_class_capacity', p_user_id, result || jsonb_build_object('note', adjustment_note));
  return result;
end;
$$;

create function public.review_class_capacity(p_request_id uuid, p_granted_slots integer, p_note text default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.review_class_capacity(p_request_id, p_granted_slots, p_note);
$$;
create function public.adjust_class_capacity(
  p_user_id uuid, p_class_allowance integer, p_expected_allowance integer, p_note text
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.adjust_class_capacity(p_user_id, p_class_allowance, p_expected_allowance, p_note);
$$;
revoke all on function private.review_class_capacity(uuid,integer,text), public.review_class_capacity(uuid,integer,text),
  private.adjust_class_capacity(uuid,integer,integer,text), public.adjust_class_capacity(uuid,integer,integer,text)
  from public, anon, authenticated, service_role;
grant execute on function private.review_class_capacity(uuid,integer,text), public.review_class_capacity(uuid,integer,text),
  private.adjust_class_capacity(uuid,integer,integer,text), public.adjust_class_capacity(uuid,integer,integer,text)
  to authenticated;

do $migration$
declare
  patch record;
  definition text;
begin
  for patch in select * from (values
    ('private.m2_command_impl(text,jsonb)', 'allowed := case p_action',
      $new$allowed := case p_action
        when 'request_class_capacity' then array['requested_slots','reason','notice_version']$new$),
    ('private.m2_command_impl(text,jsonb)', $old$if p_action = 'activate_manager_access' then$old$,
      $new$if p_action = 'request_class_capacity' then
        declare
          manager public.pilot_beadles%rowtype;
          slots integer;
          justification text := btrim(p_input->>'reason', E' \t\r\n');
        begin
          if not private.manager_access_for_caller() then
            raise exception using errcode = '42501', message = 'Beadle approvals are currently closed during review.';
          end if;
          select * into manager from public.pilot_beadles where user_id = actor for update;
          if not found then
            raise exception using errcode = '42501', message = 'Main-beadle permission required.';
          elsif not manager.enabled then
            raise exception using errcode = '42501', message = 'Manager access is suspended.';
          end if;
          if not exists (select 1 from private.class_capacity_controls where id and requests_open for share) then
            raise exception using errcode = '42501', message = 'Capacity requests are closed.';
          end if;
          if p_input->>'notice_version' is distinct from v_active_notice then
            raise exception using errcode = '22023', message = 'Please review the latest privacy notice before continuing.';
          end if;
          if jsonb_typeof(p_input->'requested_slots') is distinct from 'number'
             or p_input->>'requested_slots' !~ '^[1-8]$' then
            raise exception using errcode = '22023', message = 'Invalid requested slots.';
          end if;
          slots := (p_input->>'requested_slots')::integer;
          if jsonb_typeof(p_input->'reason') is distinct from 'string' or length(justification) not between 10 and 500 then
            raise exception using errcode = '22023', message = 'Invalid capacity reason.';
          end if;
          if manager.class_allowance + slots > 10 then
            raise exception using errcode = '22023', message = 'Class allowance exceeds 10.';
          end if;
          if (select count(*) from public.classes where main_beadle_id = actor and archived_at is null)
             < manager.class_allowance then
            raise exception using errcode = '23514', message = 'Class slots still available.';
          end if;
          if exists (select 1 from public.class_capacity_requests where user_id = actor and status = 'pending') then
            raise exception using errcode = '23505', message = 'Capacity request already pending.';
          end if;
          insert into public.class_capacity_requests(user_id, requested_slots, reason, allowance_before, notice_version)
            values(actor, slots, justification, manager.class_allowance, v_active_notice) returning id into entity;
          cid := null;
          changes := jsonb_build_object('requested_slots', slots, 'allowance_before', manager.class_allowance);
          result := jsonb_build_object('id', entity, 'state', 'pending');
        end;
      elsif p_action = 'activate_manager_access' then$new$),
    ('private.m2_command_unmetered(text,jsonb)', $old$'Class limit reached.',$old$,
      $new$'Class limit reached.', 'Capacity requests are closed.', 'Invalid requested slots.',
        'Invalid capacity reason.', 'Class allowance exceeds 10.', 'Class slots still available.',
        'Capacity request already pending.', 'Invalid granted slots.', 'Decision note too long.',
        'Manager unavailable.', 'Invalid class allowance.', 'Adjustment note required.', 'Class allowance changed.',$new$),
    ('private.operator_overview()', $old$return jsonb_build_object($old$,
      $new$return (
    with active as (
      select main_beadle_id, count(*) as total from public.classes where archived_at is null
        and (delete_after is null or delete_after > (clock_timestamp() at time zone 'Asia/Manila')::date)
      group by main_beadle_id
    ), managers as (
      select b.user_id, u.email, a.applicant_name as name, b.enabled, b.class_allowance,
        coalesce(c.total, 0) as active_classes, b.activated_at
      from public.pilot_beadles b join auth.users u on u.id = b.user_id
      left join public.beadle_applications a on a.user_id = b.user_id
      left join active c on c.main_beadle_id = b.user_id
    )
    select jsonb_build_object(
      'capacity_summary', jsonb_build_object(
        'active_managers', (select count(*) from managers where enabled),
        'active_classes', (select coalesce(sum(total),0) from active),
        'suspended', (select count(*) from managers where not enabled),
        'pending', (select count(*) from public.class_capacity_requests where status = 'pending')
      ),
      'managers', coalesce((select jsonb_agg(m order by m.email, m.user_id)
        from (select * from managers order by email, user_id limit 200) m), '[]'::jsonb),
      'capacity_requests', coalesce((select jsonb_agg(p order by p.created_at, p.id) from (
        select r.id, r.user_id, m.name, m.email, m.active_classes, m.class_allowance, m.enabled,
          r.requested_slots, r.reason, r.created_at
        from public.class_capacity_requests r join managers m using(user_id)
        where r.status = 'pending' order by r.created_at, r.id limit 200
      ) p), '[]'::jsonb),
      'capacity_decisions', coalesce((select jsonb_agg(d order by d.reviewed_at desc, d.id) from (
        select r.id, r.user_id, m.name, m.email, r.requested_slots, r.status, r.granted_slots,
          r.allowance_before, r.allowance_after, r.decision_note, r.reviewed_at
        from public.class_capacity_requests r left join managers m using(user_id)
        where r.reviewed_at is not null order by r.reviewed_at desc, r.id limit 10
      ) d), '[]'::jsonb)
    )
  ) || jsonb_build_object($new$),
    ('private.operator_digest_summary()', $old$'pendingApplications',$old$,
      $new$'pendingCapacityRequests', (select count(*) from public.class_capacity_requests where status = 'pending'),
    'pendingApplications',$new$),
    ('private.enqueue_operator_digest()', $old$if (s->>'pendingApplications')::int$old$,
      $new$if (s->>'pendingCapacityRequests')::int + (s->>'pendingApplications')::int$new$),
    ('private.purge_expired_applications_and_feedback()', 'n_feedback integer := 0;',
      $new$n_feedback integer := 0;
  n_capacity integer := 0;$new$),
    ('private.purge_expired_applications_and_feedback()', 'n_feedback := cardinality(v_ids) - n_applications;',
      $new$n_feedback := cardinality(v_ids) - n_applications;
  with gone as (
    delete from public.class_capacity_requests where created_at < now() - interval '12 months' returning id
  )
  select v_ids || coalesce(array_agg(id), '{}') into v_ids from gone;
  n_capacity := cardinality(v_ids) - n_applications - n_feedback;$new$),
    ('private.purge_expired_applications_and_feedback()', $old$'feedback', n_feedback$old$,
      $new$'feedback', n_feedback, 'capacity_requests', n_capacity$new$)
  ) as edits(signature, anchor, replacement) loop
    patch.anchor := replace(patch.anchor, E'\r\n', E'\n');
    definition := replace(pg_get_functiondef(patch.signature::regprocedure), E'\r\n', E'\n');
    if cardinality(string_to_array(definition, patch.anchor)) <> 2 then
      raise exception 'Unexpected definition for % at %', patch.signature, patch.anchor;
    end if;
    execute replace(definition, patch.anchor, patch.replacement);
  end loop;
end;
$migration$;

commit;
