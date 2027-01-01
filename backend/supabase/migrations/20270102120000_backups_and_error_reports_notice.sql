begin;

alter table private.privacy_policy_config
  alter column active_notice_version set default '2027-01-02';

do $$
begin
  update private.privacy_policy_config
  set active_notice_version = '2027-01-02', updated_at = now()
  where id and active_notice_version = '2026-12-31';
  if not found then
    raise exception 'Unexpected active privacy notice. Check the release baseline.';
  end if;

  update private.beta_settings
  set email_notice_version = '2027-01-02'
  where id and email_notice_version = '2026-12-31';
  if not found and not exists (
    select 1 from private.beta_settings where id and email_notice_version is null
  ) then
    raise exception 'Unexpected email notice. Check the release baseline.';
  end if;
end;
$$;

commit;
