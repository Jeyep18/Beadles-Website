begin;

-- One row per distinct error per day. The checks allow only technical values, so
-- names, emails, class IDs, links, marks and error text are refused by the database.
-- Days are UTC, so each one closes at 08:00 in Manila, when the digest is queued.
create table private.error_reports (
  day date not null default (now() at time zone 'UTC')::date,
  source text not null check (source in ('screen', 'script', 'server')),
  name text not null check (name ~ '^[A-Za-z][A-Za-z0-9_]{0,59}$'),
  code text not null check (code ~ '^[A-Z0-9]{0,8}$'),
  screen text not null check (screen ~ '^/[a-z$/-]{0,60}$'),
  position text not null check (position ~ '^([A-Za-z0-9_-]{1,60}\.js:[0-9]{1,7}:[0-9]{1,7})?$'),
  release text not null check (release ~ '^[A-Za-z0-9_-]{1,60}$'),
  browser text not null check (browser in ('Chrome', 'Edge', 'Firefox', 'Safari', 'Samsung', 'Other')),
  occurrences integer not null default 1,
  last_seen_at timestamptz not null default now(),
  primary key (day, source, name, code, screen, position, release, browser)
);
alter table private.error_reports enable row level security;
revoke all on private.error_reports from public, anon, authenticated, service_role;

create function public.report_app_error(p_input jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
begin
  if jsonb_typeof(p_input) is distinct from 'object' or octet_length(p_input::text) > 1000 then
    raise exception using errcode = '22023', message = 'Invalid error report.';
  end if;
  update private.error_reports set occurrences = occurrences + 1, last_seen_at = now()
  where day = today and occurrences < 1000
    and (source, name, code, screen, position, release, browser) =
      (p_input->>'source', p_input->>'name', p_input->>'code', p_input->>'screen',
       p_input->>'position', p_input->>'release', p_input->>'browser');
  if found or (select count(*) from private.error_reports where day = today) >= 200 then
    return;
  end if;
  insert into private.error_reports (source, name, code, screen, position, release, browser)
  values (p_input->>'source', p_input->>'name', p_input->>'code', p_input->>'screen',
    p_input->>'position', p_input->>'release', p_input->>'browser')
  on conflict do nothing;
exception when check_violation or not_null_violation then
  -- The database error would repeat the refused value, so it is replaced.
  raise exception using errcode = '22023', message = 'Invalid error report.';
end;
$$;
revoke all on function public.report_app_error(jsonb) from public;
grant execute on function public.report_app_error(jsonb) to anon, authenticated;

create function private.error_report_summary()
returns jsonb language sql stable security definer set search_path = '' as $$
  with closed_day as (
    select * from private.error_reports where day = (now() at time zone 'UTC')::date - 1
  )
  select jsonb_build_object(
    'errorCount', (select coalesce(sum(occurrences), 0) from closed_day),
    'errors', (select coalesce(jsonb_agg(line), '[]') from (
      select concat_ws(' ', occurrences || 'x', name, nullif(code, ''), 'on', screen, nullif(position, ''),
        '(' || browser || ', ' || release || ')') line
      from closed_day order by occurrences desc, last_seen_at desc limit 10) top)
      || case when (select count(*) from closed_day) >= 200
        then '["Report limit reached. Some errors were not recorded."]'::jsonb else '[]'::jsonb end
  );
$$;
revoke all on function private.error_report_summary() from public, anon, authenticated, service_role;

do $migration$
declare
  patch record;
  definition text;
begin
  for patch in select * from (values
    ('private.operator_digest_summary()', $old$'appHold', coalesce((select app_hold from private.launch_controls where id), true)
  )$old$, $new$'appHold', coalesce((select app_hold from private.launch_controls where id), true)
  ) || private.error_report_summary()$new$),
    ('private.enqueue_operator_digest()', $old$if (s->>'pendingCapacityRequests')::int$old$,
      $new$delete from private.error_reports where day < today - 30;
  if (s->>'errorCount')::bigint + (s->>'pendingCapacityRequests')::int$new$)
  ) as edits(signature, anchor, replacement) loop
    definition := replace(pg_get_functiondef(patch.signature::regprocedure), E'\r\n', E'\n');
    patch.anchor := replace(patch.anchor, E'\r\n', E'\n');
    if cardinality(string_to_array(definition, patch.anchor)) <> 2 then
      raise exception 'Unexpected definition for %', patch.signature;
    end if;
    execute replace(definition, patch.anchor, patch.replacement);
  end loop;
end;
$migration$;

commit;
