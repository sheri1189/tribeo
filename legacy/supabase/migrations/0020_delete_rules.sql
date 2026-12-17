-- The live database was missing the delete rules that 0002 declares, so deleting an account failed for anyone who had
-- posted, been appreciated, reported, etc. Re-creates those foreign keys. Changes constraints only, no rows.
do $$
declare r record;
begin
  for r in select * from (values
    ('daily_prompts','host_id','profiles','set null'),
    ('appreciation_notes','from_user','profiles','cascade'),
    ('appreciation_notes','to_user','profiles','cascade'),
    ('circle_messages','user_id','profiles','set null'),
    ('meetup_rsvps','user_id','profiles','cascade'),
    ('reports','reporter','profiles','set null'),
    ('reports','target_user','profiles','set null'),
    ('feedback','user_id','profiles','cascade'),
    ('feedback','circle_id','circles','cascade'),
    ('season_passes','user_id','profiles','set null')
  ) as v(tbl, col, ref, rule) loop
    execute format('alter table public.%I drop constraint if exists %I', r.tbl, r.tbl || '_' || r.col || '_fkey');
    execute format('alter table public.%I add constraint %I foreign key (%I) references public.%I(id) on delete %s',
                   r.tbl, r.tbl || '_' || r.col || '_fkey', r.col, r.ref, r.rule);
  end loop;
end $$;
