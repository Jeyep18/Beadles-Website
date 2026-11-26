-- V2 class lifecycle. Existing class and enrollment identities remain stable.
alter table public.classes
  add column archived_at timestamptz,
  add column revision integer not null default 1 check (revision > 0),
  alter column pilot_slot drop not null,
  drop constraint classes_main_beadle_id_key,
  add constraint active_classes_require_slot check ((archived_at is null) = (pilot_slot is not null));
create unique index one_active_class_per_beadle on public.classes(main_beadle_id)
  where archived_at is null;

-- Retain the existing metered M2 entry point and receipt checks. The core
-- resolves command targets under the same advisory lock as attendance writes.
create or replace function private.m2_command_impl(p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  op uuid;
  fingerprint text;
  receipt public.mutation_receipts%rowtype;
  c public.classes%rowtype;
  inv public.class_invites%rowtype;
  req public.join_requests%rowtype;
  enrollment public.enrollments%rowtype;
  result jsonb;
  cid uuid;
  entity uuid;
  slot smallint;
  last_day date;
  changes jsonb := '{}'::jsonb;
  names text[];
  ids uuid[];
  hours integer;
  allowed text[];
begin
  if actor is null or not private.current_user_is_eligible() then
    raise exception using errcode='42501',message='University Google access required.';
  end if;
  allowed := case p_action
    when 'create_class' then array['title','code','section','term']
    when 'edit_class' then array['class_id','revision','title','code','section','term']
    when 'archive_class' then array['class_id','revision']
    when 'rename_enrollment' then array['class_id','enrollment_id','roster_revision','roster_name']
    when 'end_enrollment' then array['class_id','enrollment_id','roster_revision','eligible_until','reason']
    when 'add_roster' then array['class_id','names']
    when 'create_invite' then array['class_id','token','expires_hours']
    when 'revoke_invite' then array['invite_id']
    when 'request_join' then array['token','roster_name']
    when 'review_join' then array['request_id','enrollment_id','decision','revision']
    else null end;
  if allowed is null or jsonb_typeof(p_input) is distinct from 'object'
    or not (p_input ? 'operation_id') or octet_length(p_input::text)>24000 then
    raise exception using errcode='22023',message='Invalid command.';
  end if;
  if exists (select 1 from jsonb_object_keys(p_input) k where k <> 'operation_id' and not k=any(allowed)) then
    raise exception using errcode='22023',message='Unexpected command fields.';
  end if;
  op := (p_input->>'operation_id')::uuid;
  if op is null then raise exception using errcode='22023',message='Operation ID required.'; end if;
  fingerprint := encode(sha256(convert_to((p_input-'operation_id')::text,'UTF8')),'hex');
  -- Capped three-class pilot: serialize short domain writes, including receipt lookup.
  -- Fixed slots and unique keys also enforce caps independently of browser checks.
  perform pg_advisory_xact_lock(7726002);
  select * into receipt from public.mutation_receipts where actor_id=actor and operation_id=op;
  if found then
    if receipt.operation<>p_action or receipt.input_hash<>fingerprint then
      raise exception using errcode='23505',message='Operation ID already used for different input.';
    end if;
    return receipt.result;
  end if;

  if p_action='create_class' then
    if exists(select 1 from unnest(array['title','code','section','term']) k where jsonb_typeof(p_input->k) is distinct from 'string') then
      raise exception using errcode='22023',message='Class fields must be text.';
    end if;
    if not exists(select 1 from public.pilot_beadles where user_id=actor and enabled) then
      raise exception using errcode='42501',message='Main-beadle permission required.';
    end if;
    if exists(select 1 from public.classes where main_beadle_id=actor and archived_at is null) then
      raise exception using errcode='23505',message='One pilot class per main beadle.';
    end if;
    select s into slot from generate_series(1,3) s where not exists(select 1 from public.classes where pilot_slot=s) order by s limit 1;
    if slot is null then raise exception using errcode='23514',message='Three-class pilot limit reached.'; end if;
    insert into public.classes(pilot_slot,main_beadle_id,title,code,section,term)
      values(slot,actor,btrim(p_input->>'title'),btrim(p_input->>'code'),btrim(p_input->>'section'),btrim(p_input->>'term')) returning * into c;
    cid:=c.id; entity:=c.id;
    insert into public.class_memberships(class_id,user_id,role,approved_by) values(cid,actor,'main_beadle',actor);
    result:=jsonb_build_object('id',cid);
  elsif p_action in ('edit_class','archive_class','rename_enrollment','end_enrollment','add_roster','create_invite') then
    cid:=(p_input->>'class_id')::uuid;
    if not private.m2_is_manager(cid) then raise exception using errcode='42501',message='Class management permission required.'; end if;
    select * into c from public.classes where id=cid for update;
    if c.archived_at is not null then
      raise exception using errcode='22023',message='This class is archived.';
    end if;

    if p_action in ('edit_class','archive_class') then
      if (p_input->>'revision')::integer is distinct from c.revision then
        raise exception using errcode='40001',message='Class details changed. Refresh before saving.';
      end if;
      if p_action='archive_class' then
        if exists(select 1 from public.class_sessions where class_id=cid and state='draft') then
          raise exception using errcode='23514',message='Publish or cancel draft meetings before archiving.';
        end if;
        update public.classes set archived_at=now(),pilot_slot=null,revision=revision+1
          where id=cid returning * into c;
        update public.class_invites set revoked_at=now() where class_id=cid and revoked_at is null;
        update public.join_requests
          set state='denied',revision=revision+1,reviewed_at=now(),reviewed_by=actor
          where class_id=cid and state='pending';
      else
        if exists(select 1 from unnest(array['title','code','section','term']) k
          where jsonb_typeof(p_input->k) is distinct from 'string') then
          raise exception using errcode='22023',message='Class fields must be text.';
        end if;
        update public.classes set title=btrim(p_input->>'title'),code=btrim(p_input->>'code'),
          section=btrim(p_input->>'section'),term=btrim(p_input->>'term'),revision=revision+1
          where id=cid returning * into c;
      end if;
      entity:=cid;
      result:=jsonb_build_object('id',cid,'revision',c.revision);
    elsif p_action in ('rename_enrollment','end_enrollment') then
      if (p_input->>'roster_revision')::integer is distinct from c.roster_revision then
        raise exception using errcode='40001',message='Roster changed. Refresh before saving.';
      end if;
      select * into enrollment from public.enrollments
        where class_id=cid and id=(p_input->>'enrollment_id')::uuid for update;
      if not found then
        raise exception using errcode='22023',message='Enrollment unavailable for linking.';
      end if;
      entity:=enrollment.id;
      if p_action='rename_enrollment' then
        if jsonb_typeof(p_input->'roster_name') is distinct from 'string'
          or length(btrim(p_input->>'roster_name')) not between 1 and 120 then
          raise exception using errcode='22023',message='Enter your roster name.';
        end if;
        update public.enrollments set roster_name=btrim(p_input->>'roster_name') where id=entity;
      else
        last_day:=(p_input->>'eligible_until')::date;
        if last_day is null or not isfinite(last_day) or last_day<enrollment.eligible_from
          or (enrollment.eligible_until is not null and last_day>=enrollment.eligible_until) then
          raise exception using errcode='22023',message='Last eligible date must fall within the current enrollment dates.';
        end if;
        if jsonb_typeof(p_input->'reason') is distinct from 'string'
          or length(btrim(p_input->>'reason')) not between 1 and 500 then
          raise exception using errcode='22023',message='Invalid class action input. Review the fields before retrying.';
        end if;
        update public.enrollments set eligible_until=last_day where id=entity;
        changes:=jsonb_build_object(
          'before',enrollment.eligible_until,'last_eligible_date',last_day,
          'reason',btrim(p_input->>'reason')
        );
      end if;
      select roster_revision into c.roster_revision from public.classes where id=cid;
      result:=jsonb_build_object('id',entity,'revision',c.roster_revision);
    elsif p_action='add_roster' then
      if jsonb_typeof(p_input->'names') is distinct from 'array'
        or jsonb_array_length(p_input->'names') not between 1 and 100
        or exists(select 1 from jsonb_array_elements(p_input->'names') n where jsonb_typeof(n)<>'string' or length(btrim(n#>>'{}')) not between 1 and 120) then
        raise exception using errcode='22023',message='Review 1 to 100 names, each at most 120 characters.';
      end if;
      select array_agg(btrim(n)) into names from jsonb_array_elements_text(p_input->'names') n;
      if (select count(*) from public.enrollments where class_id=cid)+cardinality(names)>100 then
        raise exception using errcode='23514',message='Pilot roster limit is 100 entries.';
      end if;
      with added as (insert into public.enrollments(class_id,roster_name) select cid,unnest(names) returning id)
        select array_agg(id) into ids from added;
      entity:=cid; result:=jsonb_build_object('ids',ids);
    else
      hours:=(p_input->>'expires_hours')::integer;
      if hours is null or hours not between 1 and 168 or not coalesce((p_input->>'token') ~ '^[0-9a-f]{64}$',false) then
        raise exception using errcode='22023',message='Invalid invitation settings.';
      end if;
      insert into public.class_invites(class_id,token_hash,expires_at,created_by)
        values(cid,encode(sha256(convert_to(p_input->>'token','UTF8')),'hex'),now()+make_interval(hours=>hours),actor) returning * into inv;
      entity:=inv.id; result:=jsonb_build_object('id',inv.id,'expires_at',inv.expires_at);
    end if;
  elsif p_action='revoke_invite' then
    select * into inv from public.class_invites where id=(p_input->>'invite_id')::uuid for update;
    if not found or not private.m2_is_manager(inv.class_id) then raise exception using errcode='42501',message='Class management permission required.'; end if;
    cid:=inv.class_id; entity:=inv.id;
    if exists(select 1 from public.classes where id=cid and archived_at is not null) then
      raise exception using errcode='22023',message='This class is archived.';
    end if;
    update public.class_invites set revoked_at=coalesce(revoked_at,now()) where id=inv.id;
    result:=jsonb_build_object('id',inv.id);
  elsif p_action='request_join' then
    if not coalesce((p_input->>'token') ~ '^[0-9a-f]{64}$',false) then
      raise exception using errcode='22023',message='Invitation unavailable. Ask the main beadle for a new link.';
    end if;
    select * into inv from public.class_invites
      where token_hash=encode(sha256(convert_to(p_input->>'token','UTF8')),'hex') and revoked_at is null and expires_at>clock_timestamp();
    if not found then raise exception using errcode='22023',message='Invitation unavailable. Ask the main beadle for a new link.'; end if;
    cid:=inv.class_id;
    if jsonb_typeof(p_input->'roster_name') is distinct from 'string' or length(btrim(coalesce(p_input->>'roster_name',''))) not between 1 and 120 then
      raise exception using errcode='22023',message='Enter your roster name.';
    end if;
    select * into req from public.join_requests where class_id=cid and user_id=actor;
    if not found then
      if exists(select 1 from public.class_memberships where class_id=cid and user_id=actor and role<>'main_beadle') then
        raise exception using errcode='23505',message='Account already has class access.';
      end if;
      insert into public.join_requests(class_id,user_id,roster_name) values(cid,actor,btrim(p_input->>'roster_name')) returning * into req;
    end if;
    entity:=req.id; result:=jsonb_build_object('id',req.id,'state',req.state,'revision',req.revision);
  elsif p_action='review_join' then
    select * into req from public.join_requests where id=(p_input->>'request_id')::uuid for update;
    if not found or not private.m2_is_manager(req.class_id) then raise exception using errcode='42501',message='Class management permission required.'; end if;
    cid:=req.class_id; entity:=req.id;
    if exists(select 1 from public.classes where id=cid and archived_at is not null) then
      raise exception using errcode='22023',message='This class is archived.';
    end if;
    if p_input->>'decision' is null or p_input->>'decision' not in ('approved','denied') then
      raise exception using errcode='22023',message='Invalid review decision.';
    end if;
    if req.state<>'pending' then
      if req.state=p_input->>'decision' and req.enrollment_id is not distinct from (p_input->>'enrollment_id')::uuid then
        result:=jsonb_build_object('id',req.id,'state',req.state,'revision',req.revision);
      else raise exception using errcode='23505',message='Request already reviewed.'; end if;
    else
      if (p_input->>'revision')::integer is distinct from req.revision then raise exception using errcode='40001',message='Request changed. Refresh before review.'; end if;
      if p_input->>'decision'='approved' then
        if not exists (
          select 1 from auth.users u join auth.identities i on i.user_id=u.id and i.provider='google'
          where u.id=req.user_id and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
            and lower(u.email) ~ '^[^@[:space:]]+@adnu[.]edu[.]ph$'
            and lower(i.identity_data->>'email')=lower(u.email)
            and i.identity_data->'email_verified'='true'::jsonb
            and (u.banned_until is null or u.banned_until<=now())
        ) then raise exception using errcode='42501',message='Requester is no longer eligible.'; end if;
        select * into enrollment from public.enrollments where class_id=cid and id=(p_input->>'enrollment_id')::uuid for update;
        if not found or enrollment.linked_user_id is not null
          or enrollment.eligible_until < (now() at time zone 'Asia/Manila')::date then raise exception using errcode='23505',message='Enrollment unavailable for linking.'; end if;
        if exists(select 1 from public.enrollments where class_id=cid and linked_user_id=req.user_id) then raise exception using errcode='23505',message='Account already linked.'; end if;
        -- A main beadle may independently link their roster enrollment. Preserve
        -- their existing management membership rather than downgrading the role.
        insert into public.class_memberships(class_id,user_id,role,approved_by) values(cid,req.user_id,'student',actor)
          on conflict(class_id,user_id) do nothing;
        update public.enrollments set linked_user_id=req.user_id where id=enrollment.id;
      elsif p_input->>'enrollment_id' is not null then
        raise exception using errcode='22023',message='Denied requests cannot link an enrollment.';
      end if;
      update public.join_requests set state=p_input->>'decision', revision=revision+1,
        enrollment_id=case when p_input->>'decision'='approved' then enrollment.id else null end,
        reviewed_by=actor,reviewed_at=now() where id=req.id returning * into req;
      result:=jsonb_build_object('id',req.id,'state',req.state,'revision',req.revision);
    end if;
  end if;
  insert into public.audit_events(class_id,actor_id,operation,entity_id,details)
    values(cid,actor,p_action,entity,jsonb_build_object('operation_id',op,'result',result)||changes);
  insert into public.mutation_receipts(actor_id,operation_id,operation,input_hash,result)
    values(actor,op,p_action,fingerprint,result);
  return result;
end;
$$;

create or replace function private.m2_command_unmetered(p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  return private.m2_command_impl(p_action,p_input);
exception when others then
  if sqlerrm = any(array[
    'University Google access required.', 'Invalid command.', 'Unexpected command fields.',
    'Operation ID required.', 'Operation ID already used for different input.',
    'Main-beadle permission required.', 'One pilot class per main beadle.',
    'Three-class pilot limit reached.', 'Class fields must be text.',
    'Class management permission required.', 'Review 1 to 100 names, each at most 120 characters.',
    'Pilot roster limit is 100 entries.', 'Invalid invitation settings.',
    'Invitation unavailable. Ask the main beadle for a new link.', 'Enter your roster name.',
    'Account already has class access.', 'Invalid review decision.', 'Request already reviewed.',
    'Request changed. Refresh before review.', 'Requester is no longer eligible.',
    'Enrollment unavailable for linking.', 'Account already linked.',
    'Denied requests cannot link an enrollment.',
    'Class details changed. Refresh before saving.',
    'This class is archived.',
    'Publish or cancel draft meetings before archiving.',
    'Roster changed. Refresh before saving.',
    'Last eligible date must fall within the current enrollment dates.'
  ]) then
    raise exception using errcode=sqlstate,message=sqlerrm;
  end if;
  raise exception using errcode='22023',message='Invalid class action input. Review the fields before retrying.';
end;
$$;

-- Block new attendance writes while allowing committed receipts to replay.
create or replace function private.m3_command(action text,input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); op uuid; cid uuid;
begin
  if actor is null or not private.current_user_is_eligible() then raise exception using errcode='42501',message='M3: University Google access required.'; end if;
  if jsonb_typeof(input) is distinct from 'object' or octet_length(input::text)>30000 then raise exception using errcode='22023',message='M3: Invalid attendance input.'; end if;
  begin op:=(input->>'operation_id')::uuid;
  exception when invalid_text_representation then raise exception using errcode='22023',message='M3: Invalid attendance input.'; end;
  perform pg_advisory_xact_lock(7726002);
  if not private.current_user_is_eligible() then raise exception using errcode='42501',message='M3: University Google access required.'; end if;
  if not exists(select 1 from public.mutation_receipts where actor_id=actor and operation_id=op) then
    perform private.m4_check_write_budget(actor);
    begin cid:=(input->>'class_id')::uuid;
    exception when invalid_text_representation then
      raise exception using errcode='22023',message='M3: Invalid attendance input.';
    end;
    if exists(select 1 from public.classes where id=cid and archived_at is not null
      and main_beadle_id=actor) then
      raise exception using errcode='22023',message='M3: This class is archived.';
    end if;
  end if;
  return private.m3_command_unmetered(action,input);
end; $$;

-- Refreshing class access should not rewrite an already claimed approval.
create or replace function private.activate_pilot_permission()
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); approved boolean;
begin
  if actor is null or not private.current_user_is_eligible() then
    raise exception using errcode='42501',message='University Google access required.';
  end if;
  update private.pilot_beadle_permissions p
    set claimed_by=actor,claimed_at=coalesce(p.claimed_at,now())
    where p.email=(select lower(u.email) from auth.users u where u.id=actor)
      and p.claimed_by is null;
  approved:=found or exists(
    select 1 from private.pilot_beadle_permissions where claimed_by=actor
      and email=(select lower(u.email) from auth.users u where u.id=actor)
  );
  if approved then
    -- Never re-enable an operator-disabled permission on a subsequent login.
    insert into public.pilot_beadles(user_id) values(actor) on conflict(user_id) do nothing;
  end if;
  return exists(select 1 from public.pilot_beadles where user_id=actor and enabled);
end;
$$;

notify pgrst,'reload schema';
