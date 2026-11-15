-- Synthetic only. Run with Supabase CLI `test db` on an isolated local stack.
-- Transaction rolls back every fixture. This file has NOT run without Docker/Postgres.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(24);

select is(private.before_user_created('{"user":{"email":"synthetic@adnu.edu.ph","app_metadata":{"provider":"google"},"user_metadata":{"email_verified":true}}}')::text, '{}'::text, 'exact verified Google email allowed');
select is(private.before_user_created('{"user":{"email":"synthetic@ADNU.EDU.PH","app_metadata":{"provider":"google"},"user_metadata":{"email_verified":true}}}')::text, '{}'::text, 'case normalized');
select ok(private.before_user_created('{}') ? 'error', 'missing identity rejected');
select ok(private.before_user_created('{"user":{"email":"synthetic@adnu.edu.ph.attacker.invalid","app_metadata":{"provider":"google"},"user_metadata":{"email_verified":true}}}') ? 'error', 'suffix rejected');
select ok(private.before_user_created('{"user":{"email":"synthetic@sub.adnu.edu.ph","app_metadata":{"provider":"google"},"user_metadata":{"email_verified":true}}}') ? 'error', 'subdomain rejected');
select ok(private.before_user_created('{"user":{"email":"synthetic@adnu.edu.ph","app_metadata":{"provider":"email"},"user_metadata":{"email_verified":true}}}') ? 'error', 'email provider rejected');
select ok(private.before_user_created('{"user":{"email":"synthetic@adnu.edu.ph","app_metadata":{"provider":"google"},"user_metadata":{"email_verified":false}}}') ? 'error', 'unverified rejected');
select ok(private.before_user_created('{"user":{"email":"synthetic@adnu.edu.ph","app_metadata":{"provider":"google"},"user_metadata":{"email_verified":"true"}}}') ? 'error', 'string boolean rejected');
select ok(private.before_user_created('{"user":{"email":"synthetic@@adnu.edu.ph","app_metadata":{"provider":"google"},"user_metadata":{"email_verified":true}}}') ? 'error', 'multiple at signs rejected');
select ok(private.before_user_created('{"user":{"email":"synthetic@adnu.edu.ph ","app_metadata":{"provider":"google"},"user_metadata":{"email_verified":true}}}') ? 'error', 'whitespace rejected');
select ok(not has_function_privilege('authenticated','private.before_user_created(jsonb)','execute'), 'hook hidden from authenticated');
select ok(not has_function_privilege('anon','private.before_user_created(jsonb)','execute'), 'hook hidden from anon');
select ok(has_function_privilege('supabase_auth_admin','private.before_user_created(jsonb)','execute'), 'Auth can call hook');
select ok(not has_table_privilege('authenticated','public.profiles','insert'), 'no self-created profiles or roles');
select ok(not has_table_privilege('authenticated','public.profiles','update'), 'no self-elevation');
select ok(not has_table_privilege('anon','public.profiles','select'), 'anonymous cannot read profiles');

-- Insert before identity/confirmation to exercise the actual Auth creation order.
insert into auth.users(id, email, raw_app_meta_data, raw_user_meta_data)
values ('00000000-0000-4000-8000-000000000001','synthetic-a@adnu.edu.ph','{"provider":"google"}','{}'),
       ('00000000-0000-4000-8000-000000000002','synthetic-b@adnu.edu.ph','{"provider":"google"}','{}');
select is((select count(*) from public.profiles where id in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002')),2::bigint,'trigger tolerates identity inserted later');
insert into auth.identities(id, provider_id, user_id, provider, identity_data)
values ('10000000-0000-4000-8000-000000000001','synthetic-google-a','00000000-0000-4000-8000-000000000001','google','{"sub":"synthetic-google-a","email":"synthetic-a@adnu.edu.ph","email_verified":true}'),
       ('10000000-0000-4000-8000-000000000002','synthetic-google-b','00000000-0000-4000-8000-000000000002','google','{"sub":"synthetic-google-b","email":"synthetic-b@adnu.edu.ph","email_verified":true}');
update auth.users set email_confirmed_at=now() where id in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select ok(public.current_user_is_eligible(),'eligible existing user accepted');
select is((select count(*) from public.profiles),1::bigint,'RLS returns only own profile');
select is((select count(*) from public.profiles where id='00000000-0000-4000-8000-000000000002'),0::bigint,'other user profile hidden');
reset role;
update auth.users set email='synthetic@other.invalid',raw_user_meta_data='{"email":"synthetic-a@adnu.edu.ph","email_verified":true,"role":"main_beadle"}' where id='00000000-0000-4000-8000-000000000001';
set local role authenticated;
select ok(not public.current_user_is_eligible(),'changed domain and spoofed editable metadata rejected');
select is((select count(*) from public.profiles),0::bigint,'ineligible existing account denied by RLS');
reset role;
update auth.users set email='synthetic-a@adnu.edu.ph' where id='00000000-0000-4000-8000-000000000001';
update auth.identities set identity_data='{"email":"synthetic-a@adnu.edu.ph","email_verified":false}' where user_id='00000000-0000-4000-8000-000000000001';
set local role authenticated;
select ok(not public.current_user_is_eligible(),'provider-owned verification required');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','',true);
select ok(not public.current_user_is_eligible(),'missing user denied');
reset role;
select * from finish();
rollback;
