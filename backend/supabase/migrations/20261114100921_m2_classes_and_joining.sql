-- M2. Local development only until separately approved for a hosted environment.
-- Operator-owned eligibility: deliberately empty. Never seed real identities here.
create table public.pilot_beadles (
  user_id uuid primary key references auth.users(id),
  enabled boolean not null default true
);
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  pilot_slot smallint not null unique check (pilot_slot between 1 and 3),
  main_beadle_id uuid not null unique references public.pilot_beadles(user_id),
  manager_role text not null default 'main_beadle' check (manager_role = 'main_beadle'),
  title text not null check (length(btrim(title)) between 1 and 120),
  code text not null check (length(btrim(code)) between 1 and 40),
  section text not null check (length(btrim(section)) between 1 and 40),
  term text not null check (length(btrim(term)) between 1 and 60),
  timezone text not null default 'Asia/Manila' check (timezone = 'Asia/Manila'),
  created_at timestamptz not null default now(),
  unique (id, main_beadle_id)
);
create table public.class_memberships (
  class_id uuid not null references public.classes(id),
  user_id uuid not null references auth.users(id),
  role text not null check (role in ('main_beadle','student')),
  state text not null default 'active' check (state = 'active'),
  approved_by uuid not null references auth.users(id),
  approved_at timestamptz not null default now(),
  primary key (class_id,user_id),
  unique (class_id,user_id,role)
);
create unique index one_manager_per_class on public.class_memberships(class_id) where role='main_beadle';
-- A class cannot commit without its one matching main-beadle membership.
alter table public.classes add constraint class_requires_manager
  foreign key (id,main_beadle_id,manager_role)
  references public.class_memberships(class_id,user_id,role) deferrable initially deferred;
create index memberships_by_user on public.class_memberships(user_id,class_id);
create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id),
  roster_name text not null check (length(btrim(roster_name)) between 1 and 120),
  linked_user_id uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique(class_id,id),
  unique(class_id,linked_user_id),
  foreign key(class_id,linked_user_id) references public.class_memberships(class_id,user_id)
    deferrable initially deferred
);
create index enrollments_roster on public.enrollments(class_id,roster_name,id);
create table public.class_invites (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  check (expires_at > created_at and expires_at <= created_at + interval '7 days')
);
create index invites_by_class on public.class_invites(class_id);
create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id),
  user_id uuid not null references auth.users(id),
  roster_name text not null check (length(btrim(roster_name)) between 1 and 120),
  state text not null default 'pending' check (state in ('pending','denied','approved')),
  revision integer not null default 1 check (revision > 0),
  enrollment_id uuid,
  created_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  unique(class_id,user_id),
  foreign key(class_id,enrollment_id) references public.enrollments(class_id,id),
  check ((state='approved') = (enrollment_id is not null)),
  check ((state='pending') = (reviewed_at is null and reviewed_by is null))
);
create index requests_by_user on public.join_requests(user_id,class_id);
create index requests_for_review on public.join_requests(class_id,state,created_at);
create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id),
  actor_id uuid not null references auth.users(id),
  operation text not null,
  entity_id uuid not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_by_class on public.audit_events(class_id,created_at);
create table public.mutation_receipts (
  actor_id uuid not null references auth.users(id),
  operation_id uuid not null,
  operation text not null,
  input_hash text not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(actor_id,operation_id)
);

create function private.m2_is_manager(p_class uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select private.current_user_is_eligible() and exists (
    select 1 from public.classes c join public.pilot_beadles b on b.user_id=c.main_beadle_id
    where c.id=p_class and c.main_beadle_id=(select auth.uid()) and b.enabled
  );
$$;
create function private.m2_is_member(p_class uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select private.current_user_is_eligible() and exists (
    select 1 from public.class_memberships m
    where m.class_id=p_class and m.user_id=(select auth.uid()) and m.state='active'
  );
$$;
revoke all on function private.m2_is_manager(uuid), private.m2_is_member(uuid) from public,anon,authenticated;
grant execute on function private.m2_is_manager(uuid), private.m2_is_member(uuid) to authenticated;

alter table public.pilot_beadles enable row level security;
alter table public.classes enable row level security;
alter table public.class_memberships enable row level security;
alter table public.enrollments enable row level security;
alter table public.class_invites enable row level security;
alter table public.join_requests enable row level security;
alter table public.audit_events enable row level security;
alter table public.mutation_receipts enable row level security;
revoke all on public.pilot_beadles, public.classes, public.class_memberships, public.enrollments,
  public.class_invites, public.join_requests, public.audit_events, public.mutation_receipts from public,anon,authenticated;
grant select on public.pilot_beadles, public.classes, public.class_memberships, public.enrollments,
  public.join_requests, public.audit_events to authenticated;
grant select(id,class_id,expires_at,revoked_at,created_at) on public.class_invites to authenticated;
create policy own_beadle_eligibility on public.pilot_beadles for select to authenticated
  using (user_id=(select auth.uid()) and (select private.current_user_is_eligible()));
create policy member_class on public.classes for select to authenticated
  using (private.m2_is_member(id));
create policy own_or_managed_membership on public.class_memberships for select to authenticated
  using ((select private.current_user_is_eligible()) and (user_id=(select auth.uid()) or private.m2_is_manager(class_id)));
create policy own_or_managed_enrollment on public.enrollments for select to authenticated
  using ((select private.current_user_is_eligible()) and (linked_user_id=(select auth.uid()) or private.m2_is_manager(class_id)));
create policy manager_invites on public.class_invites for select to authenticated
  using (private.m2_is_manager(class_id));
create policy own_or_managed_request on public.join_requests for select to authenticated
  using ((select private.current_user_is_eligible()) and (user_id=(select auth.uid()) or private.m2_is_manager(class_id)));
create policy manager_audit on public.audit_events for select to authenticated
  using (private.m2_is_manager(class_id));
-- Receipts have no client reads or writes. Controlled commands alone handle retries.

-- Privileged transaction boundary lives in a non-exposed schema. The public wrapper
-- is invoker-only; every command rechecks the current provider-owned identity.
create function private.m2_command(p_action text,p_input jsonb)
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
    if exists(select 1 from public.classes where main_beadle_id=actor) then
      raise exception using errcode='23505',message='One pilot class per main beadle.';
    end if;
    select s into slot from generate_series(1,3) s where not exists(select 1 from public.classes where pilot_slot=s) order by s limit 1;
    if slot is null then raise exception using errcode='23514',message='Three-class pilot limit reached.'; end if;
    insert into public.classes(pilot_slot,main_beadle_id,title,code,section,term)
      values(slot,actor,btrim(p_input->>'title'),btrim(p_input->>'code'),btrim(p_input->>'section'),btrim(p_input->>'term')) returning * into c;
    cid:=c.id; entity:=c.id;
    insert into public.class_memberships(class_id,user_id,role,approved_by) values(cid,actor,'main_beadle',actor);
    result:=jsonb_build_object('id',cid);
  elsif p_action in ('add_roster','create_invite') then
    cid:=(p_input->>'class_id')::uuid;
    if not private.m2_is_manager(cid) then raise exception using errcode='42501',message='Class management permission required.'; end if;
    if p_action='add_roster' then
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
        if not found or enrollment.linked_user_id is not null then raise exception using errcode='23505',message='Enrollment unavailable for linking.'; end if;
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
    values(cid,actor,p_action,entity,jsonb_build_object('operation_id',op,'result',result));
  insert into public.mutation_receipts(actor_id,operation_id,operation,input_hash,result)
    values(actor,op,p_action,fingerprint,result);
  return result;
end;
$$;
revoke all on function private.m2_command(text,jsonb) from public,anon,authenticated;
grant execute on function private.m2_command(text,jsonb) to authenticated;
create function public.m2_command(p_action text,p_input jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select private.m2_command(p_action,p_input);
$$;
revoke all on function public.m2_command(text,jsonb) from public,anon,authenticated;
grant execute on function public.m2_command(text,jsonb) to authenticated;
