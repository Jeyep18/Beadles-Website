-- Local M3 only. No live data or hosted application is authorized by this file.
alter table public.classes add column roster_revision integer not null default 1;
alter table public.enrollments add column eligible_from date not null default '-infinity';
alter table public.enrollments add column eligible_until date;
alter table public.enrollments add constraint enrollment_dates check (eligible_until is null or eligible_until>=eligible_from);

-- Use the M2 lock as well: roster mutations and publication must serialize together.
create function private.m3_roster_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(7726002);
  update public.classes set roster_revision=roster_revision+1 where id=coalesce(new.class_id,old.class_id);
  return coalesce(new,old);
end; $$;
revoke all on function private.m3_roster_changed() from public,anon,authenticated;
create trigger attendance_roster_insert after insert or delete on public.enrollments for each row execute function private.m3_roster_changed();
create trigger attendance_roster_update after update of roster_name,eligible_from,eligible_until on public.enrollments for each row execute function private.m3_roster_changed();

create table public.class_sessions (
  id uuid primary key default gen_random_uuid(), class_id uuid not null references public.classes(id),
  local_date date not null check (isfinite(local_date)), scheduled_time time not null check(scheduled_time<'24:00'::time),
  scheduled_start timestamptz not null, duration_minutes integer not null check(duration_minutes between 1 and 720),
  state text not null default 'draft' check(state in ('draft','published','cancelled')),
  revision integer not null default 1 check(revision>0), created_by uuid not null references auth.users(id),
  published_at timestamptz, cancellation_reason text,
  unique(class_id,id), unique(class_id,local_date,scheduled_time),
  check(scheduled_start=(local_date+scheduled_time) at time zone 'Asia/Manila')
);
create index sessions_by_date on public.class_sessions(class_id,local_date,scheduled_time);
create table public.attendance_drafts (
  session_id uuid primary key, class_id uuid not null, manager_id uuid not null references auth.users(id),
  base_revision integer not null, revision integer not null default 1, roster_revision integer not null,
  roster jsonb not null, marks jsonb not null, saved_at timestamptz not null default clock_timestamp(), retired_at timestamptz,
  foreign key(class_id,session_id) references public.class_sessions(class_id,id)
);
create table public.session_roster (
  class_id uuid not null, session_id uuid not null, enrollment_id uuid not null, roster_name text not null,
  primary key(session_id,enrollment_id), unique(class_id,session_id,enrollment_id),
  foreign key(class_id,session_id) references public.class_sessions(class_id,id),
  foreign key(class_id,enrollment_id) references public.enrollments(class_id,id)
);
create table public.attendance_records (
  class_id uuid not null, session_id uuid not null, enrollment_id uuid not null,
  mark text not null check(mark in ('P','A','L')), revision integer not null,
  actor_id uuid not null references auth.users(id), updated_at timestamptz not null default clock_timestamp(),
  primary key(session_id,enrollment_id),
  foreign key(class_id,session_id,enrollment_id) references public.session_roster(class_id,session_id,enrollment_id)
);
create table public.attendance_corrections (
  id uuid primary key default gen_random_uuid(), class_id uuid not null, session_id uuid not null, enrollment_id uuid not null,
  before_mark text not null check(before_mark in ('P','A','L')), after_mark text not null check(after_mark in ('P','A','L')),
  actor_id uuid not null references auth.users(id), changed_at timestamptz not null default clock_timestamp(),
  reason text not null check(length(btrim(reason)) between 1 and 500), revision integer not null,
  foreign key(class_id,session_id,enrollment_id) references public.session_roster(class_id,session_id,enrollment_id)
);
create table public.class_attendance_contacts (
  class_id uuid primary key references public.classes(id), contact text not null check(length(btrim(contact)) between 1 and 500),
  approved_by uuid not null references auth.users(id), approved_at timestamptz not null default clock_timestamp(), revision integer not null
);
create function private.m3_own_enrollment(cid uuid,eid uuid) returns boolean language sql stable security definer set search_path='' as $$
  select private.m2_is_member(cid) and exists(select 1 from public.enrollments e where e.class_id=cid and e.id=eid and e.linked_user_id=auth.uid());
$$;
create function private.m3_visible_session(sid uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.class_sessions s where s.id=sid and private.m2_is_member(s.class_id)
    and s.state in ('published','cancelled') and s.scheduled_start<=clock_timestamp()
    and exists(select 1 from public.session_roster r where r.session_id=s.id and private.m3_own_enrollment(r.class_id,r.enrollment_id)));
$$;
revoke all on function private.m3_own_enrollment(uuid,uuid),private.m3_visible_session(uuid) from public,anon,authenticated;
grant execute on function private.m3_own_enrollment(uuid,uuid),private.m3_visible_session(uuid) to authenticated;

alter table public.class_sessions enable row level security;
alter table public.attendance_drafts enable row level security;
alter table public.session_roster enable row level security;
alter table public.attendance_records enable row level security;
alter table public.attendance_corrections enable row level security;
alter table public.class_attendance_contacts enable row level security;
revoke all on public.class_sessions,public.attendance_drafts,public.session_roster,public.attendance_records,public.attendance_corrections,public.class_attendance_contacts from public,anon,authenticated;
grant select on public.class_sessions,public.attendance_drafts,public.session_roster,public.attendance_records,public.attendance_corrections,public.class_attendance_contacts to authenticated;
create policy visible_sessions on public.class_sessions for select to authenticated using(private.m2_is_manager(class_id) or private.m3_visible_session(id));
create policy manager_drafts on public.attendance_drafts for select to authenticated using(private.m2_is_manager(class_id) and manager_id=auth.uid());
create policy own_snapshot on public.session_roster for select to authenticated using(private.m2_is_manager(class_id) or (private.m3_visible_session(session_id) and private.m3_own_enrollment(class_id,enrollment_id)));
create policy own_records on public.attendance_records for select to authenticated using(private.m2_is_manager(class_id) or (private.m3_visible_session(session_id) and private.m3_own_enrollment(class_id,enrollment_id) and exists(select 1 from public.class_sessions s where s.id=session_id and s.state='published')));
create policy own_corrections on public.attendance_corrections for select to authenticated using(private.m2_is_manager(class_id) or (private.m3_visible_session(session_id) and private.m3_own_enrollment(class_id,enrollment_id)));
create policy member_contact on public.class_attendance_contacts for select to authenticated using(private.m2_is_member(class_id));

create function private.m3_roster(cid uuid,day date) returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',roster_name) order by roster_name,id),'[]')
  from public.enrollments where class_id=cid and eligible_from<=day and (eligible_until is null or eligible_until>=day);
$$;
revoke all on function private.m3_roster(uuid,date) from public,anon,authenticated;

create function private.m3_command(action text,input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
<<cmd>>
declare
  actor uuid:=auth.uid(); op uuid; cid uuid; sid uuid; result jsonb; fingerprint text; allowed text[];
  receipt public.mutation_receipts%rowtype; s public.class_sessions%rowtype; d public.attendance_drafts%rowtype;
  roster jsonb; marks jsonb; rr integer; eid uuid; oldmark text; rev integer; details jsonb;
begin
  if actor is null or not private.current_user_is_eligible() then raise exception using errcode='42501',message='M3: University Google access required.'; end if;
  allowed:=case action
    when 'create_session' then array['class_id','local_date','scheduled_time','duration_minutes']
    when 'save_draft' then array['class_id','session_id','revision','draft_revision','roster_revision','marks']
    when 'reconcile_draft' then array['class_id','session_id','revision','draft_revision']
    when 'publish' then array['class_id','session_id','revision','draft_revision','roster_revision','marks','roster_checked']
    when 'correct' then array['class_id','session_id','revision','enrollment_id','mark','reason']
    when 'cancel' then array['class_id','session_id','revision','reason']
    when 'set_contact' then array['class_id','revision','contact','approved']
    when 'set_eligibility' then array['class_id','enrollment_id','roster_revision','eligible_from','eligible_until','reason']
    else null end;
  if allowed is null or jsonb_typeof(input) is distinct from 'object' or octet_length(input::text)>30000
    or exists(select 1 from jsonb_object_keys(input) k where k<>'operation_id' and not k=any(allowed)) then
    raise exception using errcode='22023',message='M3: Invalid attendance input.';
  end if;
  op:=(input->>'operation_id')::uuid; cid:=(input->>'class_id')::uuid;
  if op is null or cid is null then raise exception using errcode='22023',message='M3: Invalid attendance input.'; end if;
  perform pg_advisory_xact_lock(7726002);
  if not private.m2_is_manager(cid) or not exists(select 1 from public.class_memberships where class_id=cid and user_id=actor and role='main_beadle' and state='active') then
    raise exception using errcode='42501',message='M3: Main-beadle permission required.';
  end if;
  fingerprint:=encode(sha256(convert_to((input-'operation_id')::text,'UTF8')),'hex');
  select * into receipt from public.mutation_receipts where actor_id=actor and operation_id=op;
  if found then
    if receipt.operation<>'m3_'||action or receipt.input_hash<>fingerprint then raise exception using errcode='40001',message='M3: Conflict. Operation ID was already used.'; end if;
    return receipt.result;
  end if;
  select roster_revision into rr from public.classes where id=cid for update;
  if action='set_contact' then
    select revision into rev from public.class_attendance_contacts where class_id=cid;
    if (input->>'revision')::integer is distinct from coalesce(rev,0) then raise exception using errcode='40001',message='M3: Conflict. Contact changed.'; end if;
    if input->'approved' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='M3: Approve contact visibility first.'; end if;
    insert into public.class_attendance_contacts(class_id,contact,approved_by,revision) values(cid,btrim(input->>'contact'),actor,coalesce(rev,0)+1)
    on conflict(class_id) do update set contact=excluded.contact,approved_by=actor,approved_at=clock_timestamp(),revision=excluded.revision;
    sid:=cid;
  elsif action='set_eligibility' then
    if (input->>'roster_revision')::integer is distinct from rr then raise exception using errcode='40001',message='M3: Conflict. Roster changed.'; end if;
    if length(btrim(coalesce(input->>'reason',''))) not between 1 and 500 then raise exception using errcode='22023',message='M3: A reason is required.'; end if;
    eid:=(input->>'enrollment_id')::uuid;
    select jsonb_build_object('eligible_from',eligible_from,'eligible_until',eligible_until) into details from public.enrollments where class_id=cid and id=eid;
    if not found then raise exception using errcode='22023',message='M3: Enrollment unavailable.'; end if;
    update public.enrollments set eligible_from=(input->>'eligible_from')::date,eligible_until=(input->>'eligible_until')::date where class_id=cid and id=eid;
    sid:=eid;
    details:=jsonb_build_object('before',details,'after',jsonb_build_object('eligible_from',input->'eligible_from','eligible_until',input->'eligible_until'),'reason',input->>'reason');
  elsif action='create_session' then
    if (select count(*) from public.class_sessions where class_id=cid)>=500 then raise exception using errcode='22023',message='M3: Pilot meeting limit reached.'; end if;
    insert into public.class_sessions(class_id,local_date,scheduled_time,scheduled_start,duration_minutes,created_by)
      values(cid,(input->>'local_date')::date,(input->>'scheduled_time')::time,
      ((input->>'local_date')::date+(input->>'scheduled_time')::time) at time zone 'Asia/Manila',(input->>'duration_minutes')::integer,actor) returning * into s;
    sid:=s.id; roster:=private.m3_roster(cid,s.local_date);
    if jsonb_array_length(roster)=0 then raise exception using errcode='22023',message='M3: Eligible roster is empty. Check enrollment dates.'; end if;
    select jsonb_object_agg(r->>'id','P') into marks from jsonb_array_elements(roster) r;
    insert into public.attendance_drafts(session_id,class_id,manager_id,base_revision,roster_revision,roster,marks) values(sid,cid,actor,s.revision,rr,roster,marks);
  else
    sid:=(input->>'session_id')::uuid;
    select * into s from public.class_sessions where id=sid and class_id=cid for update;
    if not found then raise exception using errcode='42501',message='M3: Meeting unavailable.'; end if;
    if (input->>'revision')::integer is distinct from s.revision then raise exception using errcode='40001',message='M3: Conflict. Meeting changed.'; end if;
    if action in ('save_draft','reconcile_draft','publish') then
      select * into d from public.attendance_drafts where session_id=sid for update;
      if s.state<>'draft' or d.retired_at is not null or d.base_revision<>s.revision or d.manager_id<>actor
        or (input->>'draft_revision')::integer is distinct from d.revision then raise exception using errcode='40001',message='M3: Conflict. Draft changed or retired.'; end if;
      roster:=private.m3_roster(cid,s.local_date);
      if action='reconcile_draft' then
        if jsonb_array_length(roster)=0 then raise exception using errcode='22023',message='M3: Eligible roster is empty. Check enrollment dates.'; end if;
        select jsonb_object_agg(r->>'id',coalesce(d.marks->>(r->>'id'),'P')) into marks from jsonb_array_elements(roster) r;
      else
        if rr<>d.roster_revision or (input->>'roster_revision')::integer is distinct from rr or roster<>d.roster then raise exception using errcode='40001',message='M3: Conflict. Roster changed.'; end if;
        marks:=input->'marks';
      end if;
      if jsonb_typeof(marks) is distinct from 'object' or jsonb_array_length(roster)=0 then raise exception using errcode='22023',message='M3: Complete eligible marks are required.'; end if;
      if (select count(*) from jsonb_object_keys(marks))<>jsonb_array_length(roster)
        or exists(select 1 from jsonb_array_elements(roster) r where not marks ? (r->>'id') or jsonb_typeof(marks->(r->>'id')) is distinct from 'string' or marks->>(r->>'id') not in ('P','A','L')) then
        raise exception using errcode='22023',message='M3: Complete eligible marks are required.';
      end if;
      if action='publish' then
        if s.scheduled_start>clock_timestamp() then raise exception using errcode='22023',message='M3: Future meetings cannot be published.'; end if;
        if input->'roster_checked' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='M3: Check the roster before publication.'; end if;
        insert into public.session_roster(class_id,session_id,enrollment_id,roster_name) select cid,sid,(r->>'id')::uuid,r->>'name' from jsonb_array_elements(roster) r;
        insert into public.attendance_records(class_id,session_id,enrollment_id,mark,revision,actor_id) select cid,sid,(r->>'id')::uuid,marks->>(r->>'id'),s.revision+1,actor from jsonb_array_elements(roster) r;
        update public.class_sessions set state='published',revision=revision+1,published_at=clock_timestamp() where id=sid;
        update public.attendance_drafts set retired_at=clock_timestamp() where session_id=sid;
      else
        update public.attendance_drafts t set marks=cmd.marks,roster=cmd.roster,roster_revision=rr,revision=t.revision+1,saved_at=clock_timestamp() where session_id=sid;
      end if;
    elsif action='correct' then
      if s.state<>'published' then raise exception using errcode='40001',message='M3: Conflict. Meeting is not published.'; end if;
      eid:=(input->>'enrollment_id')::uuid;
      if input->>'mark' not in ('P','A','L') or length(btrim(coalesce(input->>'reason',''))) not between 1 and 500 then raise exception using errcode='22023',message='M3: A mark and reason are required.'; end if;
      select mark into oldmark from public.attendance_records where session_id=sid and enrollment_id=eid;
      if not found or oldmark=input->>'mark' then raise exception using errcode='22023',message='M3: Select an existing record and a different mark.'; end if;
      insert into public.attendance_corrections(class_id,session_id,enrollment_id,before_mark,after_mark,actor_id,reason,revision) values(cid,sid,eid,oldmark,input->>'mark',actor,btrim(input->>'reason'),s.revision+1);
      update public.attendance_records set mark=input->>'mark',revision=s.revision+1,actor_id=actor,updated_at=clock_timestamp() where session_id=sid and enrollment_id=eid;
      update public.class_sessions set revision=revision+1 where id=sid;
    elsif action='cancel' then
      if s.state='cancelled' then raise exception using errcode='40001',message='M3: Conflict. Meeting already cancelled.'; end if;
      if length(btrim(coalesce(input->>'reason',''))) not between 1 and 500 then raise exception using errcode='22023',message='M3: A reason is required.'; end if;
      update public.class_sessions set state='cancelled',revision=revision+1,cancellation_reason=btrim(input->>'reason') where id=sid;
      update public.attendance_drafts set retired_at=clock_timestamp() where session_id=sid;
      details:=jsonb_build_object('before',s.state,'after','cancelled','reason',input->>'reason');
    end if;
  end if;
  result:=jsonb_build_object('id',sid,'action',action);
  if action in ('create_session','save_draft','reconcile_draft','publish','correct','cancel') then
    result:=result || jsonb_build_object('session',(select to_jsonb(t) from public.class_sessions t where id=sid),'draft',(select to_jsonb(t) from public.attendance_drafts t where session_id=sid));
  end if;
  insert into public.audit_events(class_id,actor_id,operation,entity_id,details) values(cid,actor,'m3_'||action,sid,coalesce(details,jsonb_build_object('revision',result->'session'->'revision')));
  insert into public.mutation_receipts(actor_id,operation_id,operation,input_hash,result) values(actor,op,'m3_'||action,fingerprint,result);
  return result;
exception when others then
  if left(sqlerrm,4)='M3: ' then raise exception using errcode=sqlstate,message=sqlerrm; end if;
  raise exception using errcode='22023',message='M3: Invalid attendance input. Review fields before retrying.';
end; $$;
revoke all on function private.m3_command(text,jsonb) from public,anon,authenticated;
grant execute on function private.m3_command(text,jsonb) to authenticated;
create function public.m3_command(p_action text,p_input jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.m3_command(p_action,p_input)$$;
revoke all on function public.m3_command(text,jsonb) from public,anon,authenticated;
grant execute on function public.m3_command(text,jsonb) to authenticated;

-- One SQL statement gives a consistent MVCC read of marks, revisions and totals.
-- Invoker semantics preserve the same table grants and RLS as direct reads.
create function public.m3_workspace(p_class uuid) returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'serverTime',statement_timestamp(),
    'sessions',coalesce((select jsonb_agg(to_jsonb(s) order by s.local_date desc,s.scheduled_time desc) from public.class_sessions s where class_id=p_class),'[]'),
    'drafts',coalesce((select jsonb_agg(to_jsonb(d)) from public.attendance_drafts d where class_id=p_class),'[]'),
    'records',coalesce((select jsonb_agg(to_jsonb(r)) from public.attendance_records r where class_id=p_class),'[]'),
    'corrections',coalesce((select jsonb_agg(to_jsonb(c) order by changed_at) from public.attendance_corrections c where class_id=p_class),'[]'),
    'snapshots',coalesce((select jsonb_agg(to_jsonb(r)) from public.session_roster r where class_id=p_class),'[]'),
    'contact',(select to_jsonb(c) from public.class_attendance_contacts c where class_id=p_class),
    'rosterRevision',coalesce((select roster_revision from public.classes where id=p_class),0),
    'enrollments',coalesce((select jsonb_agg(jsonb_build_object('id',id,'roster_name',roster_name,'eligible_from',eligible_from,'eligible_until',eligible_until) order by roster_name,id) from public.enrollments where class_id=p_class),'[]')
  );
$$;
revoke all on function public.m3_workspace(uuid) from public,anon,authenticated;
grant execute on function public.m3_workspace(uuid) to authenticated;
notify pgrst,'reload schema';
