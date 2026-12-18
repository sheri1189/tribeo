create function public.my_sessions() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare
  uid uuid := private.require_user();
  claims jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
  sid uuid;
begin
  begin
    sid := nullif(claims ->> 'session_id', '')::uuid;
  exception when others then
    sid := null;
  end;
  if to_regclass('auth.sessions') is null then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id,
      'user_agent', s.user_agent,
      'ip', host(s.ip),
      'created_at', s.created_at,
      'updated_at', coalesce(s.refreshed_at, s.updated_at, s.created_at),
      'current', s.id = sid
    ) order by coalesce(s.refreshed_at, s.updated_at, s.created_at) desc)
    from auth.sessions s
    where s.user_id = uid
      and (s.not_after is null or s.not_after > now())
  ), '[]'::jsonb);
end $$;

create function public.revoke_session(p_id uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := private.require_user();
begin
  if to_regclass('auth.sessions') is null then
    perform private.fail('not_found');
  end if;
  delete from auth.sessions where id = p_id and user_id = uid;
  if not found then
    perform private.fail('not_found');
  end if;
end $$;

grant execute on function public.my_sessions(), public.revoke_session(uuid) to authenticated;
