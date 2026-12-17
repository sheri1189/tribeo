-- 0009: dev auto-approve flag (seeded ON for the closed dev phase) + staff verification review RPCs.
insert into app_config (key, value) values ('dev_auto_approve_verification', 'true') on conflict (key) do nothing;

create or replace function admin_list_verifications(p_status text default 'pending') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'user_id', v.user_id, 'first_name', p.first_name, 'selfie_path', v.selfie_path,
    'status', v.status, 'created_at', v.created_at) order by v.created_at) from verifications v join profiles p on p.id = v.user_id
    where v.status = p_status), '[]'::jsonb);
end $$;

create or replace function admin_review_verification(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v verifications%rowtype;
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  select * into v from verifications where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  update verifications set status = case when p_approve then 'approved' else 'rejected' end, reviewed_at = now(), reviewed_by = auth.uid(), note = p_note where id = p_id;
  if p_approve then update profiles set verified = true, verified_at = now() where id = v.user_id; end if;
  perform notify_user(v.user_id, 'verification', 'circle', case when p_approve then 'You''re verified' else 'Verification needs a retry' end,
    case when p_approve then 'Thanks — let''s finish setting up your profile.' else 'Please retake your selfie in good light.' end, '{}', 'verif:' || p_id);
end $$;
grant execute on function admin_list_verifications(text), admin_review_verification(uuid, boolean, text) to authenticated;
