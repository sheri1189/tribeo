-- App languages are en, es, fr, de, ar (Urdu removed at the user's request).
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into profiles (id, first_name, phone, language, is_demo)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data->>'first_name'), ''), ''), 30),
    new.phone,
    case when new.raw_user_meta_data->>'language' in ('en','es','fr','de','ar') then new.raw_user_meta_data->>'language' else 'en' end,
    coalesce((new.raw_user_meta_data->>'is_demo')::boolean, false)
  ) on conflict (id) do nothing;
  return new;
end $$;



update profiles set language = 'en' where language = 'ur';
