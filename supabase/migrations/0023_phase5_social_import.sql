create function public.record_social_consent(p_source text, p_allow boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if coalesce(p_source, '') not in ('contacts', 'facebook', 'instagram') then
    perform private.fail('invalid', 'source');
  end if;
  if p_allow then
    insert into consents (user_id, document, version, accepted_at, revoked_at)
    values (uid, p_source, to_char(now(), 'YYYY-MM'), now(), null)
    on conflict (user_id, document, version) do update set accepted_at = now(), revoked_at = null;
  else
    update consents set revoked_at = now()
    where user_id = uid and document = p_source and revoked_at is null;
  end if;
end $$;

create or replace function public.match_contacts(p_hashes text[]) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  imported_n int := 0;
  matches jsonb;
  matched_n int := 0;
begin
  if coalesce(array_length(p_hashes, 1), 0) > 2000 or exists (select 1 from unnest(coalesce(p_hashes, '{}')) h where h !~ '^[0-9a-f]{64}$') then
    perform private.fail('invalid', 'contacts');
  end if;
  perform public.record_social_consent('contacts', true);
  delete from imported_contacts where user_id = uid and source = 'phone';
  insert into imported_contacts (user_id, contact_hash, source)
  select uid, h, 'phone' from (select distinct unnest(coalesce(p_hashes, '{}')) h) x;
  get diagnostics imported_n = row_count;

  select coalesce(jsonb_agg(private.person(u.id) order by u.id), '[]'::jsonb), count(*)::int
  into matches, matched_n
  from auth.users u
  join user_preferences pr on pr.user_id = u.id
  where u.id <> uid and pr.contact_discovery and private.token_hash(lower(u.email)) = any (coalesce(p_hashes, '{}'))
    and private.can_view_profile(uid, u.id) and not private.are_friends(uid, u.id);

  insert into social_import_logs (user_id, source, imported, matched)
  values (uid, 'phone', imported_n, coalesce(matched_n, 0));

  return coalesce(matches, '[]'::jsonb);
end $$;

create or replace function public.delete_contacts() returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  delete from imported_contacts where user_id = uid;
  update consents set revoked_at = now() where user_id = uid and document = 'contacts' and revoked_at is null;
end $$;

create function public.social_connections() returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  return jsonb_build_object(
    'accounts', coalesce((
      select jsonb_agg(jsonb_build_object('provider', provider, 'connected_at', connected_at, 'token_expires_at', token_expires_at) order by provider)
      from social_accounts where user_id = uid
    ), '[]'::jsonb),
    'contacts_count', (select count(*)::int from imported_contacts where user_id = uid and source = 'phone'),
    'consents', jsonb_build_object(
      'contacts', exists (select 1 from consents where user_id = uid and document = 'contacts' and revoked_at is null),
      'facebook', exists (select 1 from consents where user_id = uid and document = 'facebook' and revoked_at is null),
      'instagram', exists (select 1 from consents where user_id = uid and document = 'instagram' and revoked_at is null)
    ),
    'logs', coalesce((
      select jsonb_agg(jsonb_build_object('source', source, 'imported', imported, 'matched', matched, 'error', error, 'created_at', created_at) order by created_at desc)
      from (select * from social_import_logs where user_id = uid order by created_at desc limit 10) l
    ), '[]'::jsonb)
  );
end $$;

create function public.disconnect_social_account(p_provider text) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if coalesce(p_provider, '') not in ('facebook', 'instagram') then
    perform private.fail('invalid', 'provider');
  end if;
  delete from social_accounts where user_id = uid and provider = p_provider;
  delete from imported_contacts where user_id = uid and source = p_provider;
  update consents set revoked_at = now() where user_id = uid and document = p_provider and revoked_at is null;
end $$;

create function public.save_social_connection(
  p_user uuid,
  p_provider text,
  p_provider_user_id text,
  p_token text,
  p_expires_at timestamptz default null,
  p_friend_provider_ids text[] default '{}'
) returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare
  matched_people jsonb;
  imported_n int := coalesce(array_length(p_friend_provider_ids, 1), 0);
  matched_n int := 0;
begin
  if p_provider not in ('facebook', 'instagram') then
    perform private.fail('invalid', 'provider');
  end if;
  insert into consents (user_id, document, version, accepted_at, revoked_at)
  values (p_user, p_provider, to_char(now(), 'YYYY-MM'), now(), null)
  on conflict (user_id, document, version) do update set accepted_at = now(), revoked_at = null;

  insert into social_accounts (user_id, provider, provider_user_id, token_encrypted, token_expires_at, connected_at)
  values (p_user, p_provider, p_provider_user_id, convert_to(p_token, 'utf8'), p_expires_at, now())
  on conflict (user_id, provider) do update set
    provider_user_id = excluded.provider_user_id,
    token_encrypted = excluded.token_encrypted,
    token_expires_at = excluded.token_expires_at,
    connected_at = now();

  delete from imported_contacts where user_id = p_user and source = p_provider;
  if imported_n > 0 then
    insert into imported_contacts (user_id, contact_hash, source)
    select p_user, private.token_hash(p_provider || ':' || x), p_provider
    from (select distinct unnest(p_friend_provider_ids) x) t
    on conflict do nothing;
  end if;

  select coalesce(jsonb_agg(private.person(sa.user_id) order by sa.user_id), '[]'::jsonb), count(*)::int
  into matched_people, matched_n
  from social_accounts sa
  join user_preferences pr on pr.user_id = sa.user_id
  where sa.provider = p_provider
    and sa.provider_user_id = any (coalesce(p_friend_provider_ids, '{}'))
    and sa.user_id <> p_user
    and pr.contact_discovery
    and private.can_view_profile(p_user, sa.user_id)
    and not private.are_friends(p_user, sa.user_id);

  insert into social_import_logs (user_id, source, imported, matched)
  values (p_user, p_provider, imported_n, coalesce(matched_n, 0));

  return jsonb_build_object('imported', imported_n, 'matched', coalesce(matched_n, 0), 'people', coalesce(matched_people, '[]'::jsonb));
end $$;

create function public.mark_invitation_registered(p_token text) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); i invitations;
begin
  select * into i from invitations where token_hash = private.token_hash(p_token) for update;
  if i.id is null or i.sender_id = uid or private.is_blocked(uid, i.sender_id) then return; end if;
  if private.invitation_state(i) <> 'open' then return; end if;
  if i.status in ('created', 'opened') then
    update invitations set status = 'registered' where id = i.id;
    insert into invitation_events (invitation_id, event) values (i.id, 'registered');
  end if;
end $$;

grant execute on function
  public.record_social_consent(text, boolean),
  public.social_connections(),
  public.disconnect_social_account(text),
  public.mark_invitation_registered(text)
to authenticated;

grant execute on function
  public.save_social_connection(uuid, text, text, text, timestamptz, text[])
to service_role;

do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['friend_requests', 'friendships', 'user_follows'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
