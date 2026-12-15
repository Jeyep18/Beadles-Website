-- Owner operator page (/operator): one read-only snapshot for the verified beta operator.
-- Pending applications (decided through the existing decide_beta_application RPC),
-- recent decisions, recent signed-in and demo feedback, email jobs that need
-- attention, and the current launch switches (read-only; switches stay SQL-only).
begin;

create function private.operator_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_beta_operator();
  perform set_config('response.headers', '[{"Cache-Control":"no-store"}]', true);
  return jsonb_build_object(
    'generated_at', now(),
    'launch', private.launch_state(),
    'pending_count',
      (select count(*) from public.beadle_applications where status = 'pending'),
    'pending_applications', coalesce((
      select jsonb_agg(row_to_json(a)::jsonb order by a.submitted_at, a.id)
      from (
        select id, applicant_name, applicant_email, referral_source, submitted_at
        from public.beadle_applications
        where status = 'pending'
        order by submitted_at, id
        limit 200
      ) a
    ), '[]'::jsonb),
    'recent_decisions', coalesce((
      select jsonb_agg(row_to_json(d)::jsonb order by d.reviewed_at desc, d.id)
      from (
        select id, applicant_name, applicant_email, status, reviewed_at
        from public.beadle_applications
        where status <> 'pending' and reviewed_at is not null
        order by reviewed_at desc, id
        limit 10
      ) d
    ), '[]'::jsonb),
    'beta_feedback', coalesce((
      select jsonb_agg(row_to_json(f)::jsonb order by f.created_at desc, f.id)
      from (
        select id, sender_email, category, rating, context_note, message, created_at
        from private.beta_feedback
        order by created_at desc, id
        limit 30
      ) f
    ), '[]'::jsonb),
    'demo_feedback', coalesce((
      select jsonb_agg(row_to_json(f)::jsonb order by f.created_at desc, f.id)
      from (
        select id, rating, comment, created_at
        from private.demo_feedback
        order by created_at desc, id
        limit 30
      ) f
    ), '[]'::jsonb),
    'email_counts', (
      select jsonb_build_object(
        'pending', count(*) filter (where state in ('pending', 'sending')),
        'failed', count(*) filter (where state = 'failed'),
        'needs_review', count(*) filter (where state = 'needs_review')
      )
      from private.beta_email_queue
    ),
    'email_issues', coalesce((
      select jsonb_agg(row_to_json(e)::jsonb order by e.updated_at desc, e.id)
      from (
        select q.id, q.kind, q.state, q.attempts, q.last_outcome, q.updated_at,
          coalesce(a.applicant_email, f.sender_email) as recipient_context
        from private.beta_email_queue q
        left join public.beadle_applications a on a.id = q.application_id
        left join private.beta_feedback f on f.id = q.feedback_id
        where q.state in ('failed', 'needs_review')
        order by q.updated_at desc, q.id
        limit 50
      ) e
    ), '[]'::jsonb)
  );
end;
$$;

create function public.operator_overview()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.operator_overview();
$$;

revoke all on function private.operator_overview(), public.operator_overview()
  from public, anon, authenticated, service_role;
grant execute on function private.operator_overview(), public.operator_overview() to authenticated;

commit;
