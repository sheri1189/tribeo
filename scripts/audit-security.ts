/**
 * Read-only security audit of the live database: npm run audit:security
 * Fails on tables without RLS, SECURITY DEFINER functions without a fixed search_path, or anything new that
 * signed-out visitors can call or read.
 */
import { connect } from './_db';
import allowlist from './security-allowlist.json';

async function main() {
  const { client } = await connect();
  const rows = async (sql: string) => (await client.query(sql)).rows as Record<string, string>[];
  const report = (title: string, list: string[]) => console.log(`${title}: ${list.length ? `\n  ${list.join('\n  ')}` : 'none'}`);
  const ours = `n.nspname='public' and not exists (select 1 from pg_depend d where d.objid=p.oid and d.deptype='e')`;

  const noRls = await rows(`select c.relname as x from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and not c.relrowsecurity order by 1`);
  const looseDefiner = await rows(`select p.oid::regprocedure::text as x from pg_proc p join pg_namespace n on n.oid=p.pronamespace where ${ours} and p.prosecdef and not coalesce(array_to_string(p.proconfig, ',') like '%search_path=%', false) order by 1`);
  const anonFns = await rows(`select p.oid::regprocedure::text as x from pg_proc p join pg_namespace n on n.oid=p.pronamespace where ${ours} and p.prosecdef and p.prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute') order by 1`);
  const anonPolicies = await rows(`select tablename || ': ' || policyname || ' (' || cmd || ')' as x from pg_policies where schemaname in ('public','storage') and (roles::text like '%anon%' or roles::text like '%public%') order by 1`);
  const views = await rows(`select c.relname || ' ' || coalesce(array_to_string(c.reloptions, ','), '(owner rights)') as x from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='v' order by 1`);
  const buckets = await rows(`select id || (case when public then ' PUBLIC' else ' private' end) || ' limit=' || coalesce(file_size_limit::text, 'none') || ' types=' || coalesce(array_to_string(allowed_mime_types, ','), 'any') as x from storage.buckets order by 1`);
  const blocksErasure = await rows(`select conrelid::regclass::text || ': ' || conname as x from pg_constraint where contype='f' and connamespace='public'::regnamespace and confrelid in ('public.profiles'::regclass, 'auth.users'::regclass) and confdeltype not in ('c','n') order by 1`);
  const callable = await rows(`select distinct p.proname as x from pg_proc p join pg_namespace n on n.oid=p.pronamespace where ${ours} and p.prosecdef and p.prorettype not in ('trigger'::regtype,'event_trigger'::regtype) and has_function_privilege('authenticated', p.oid, 'execute') order by 1`);
  await client.end();

  report('tables without RLS', noRls.map((r) => r.x!));
  report('SECURITY DEFINER functions without search_path', looseDefiner.map((r) => r.x!));
  report('SECURITY DEFINER functions callable while signed out', anonFns.map((r) => r.x!));
  report('policies that apply to signed-out visitors', anonPolicies.map((r) => r.x!));
  report('views', views.map((r) => r.x!));
  report('storage buckets', buckets.map((r) => r.x!));
  report('foreign keys that would block account deletion', blocksErasure.map((r) => r.x!));
  const unexpected = callable.map((r) => r.x!).filter((n) => !allowlist.includes(n));
  report('functions signed-in users can call that are not on the allowlist', unexpected);
  if (unexpected.length || noRls.length || looseDefiner.length || anonFns.length || anonPolicies.length || blocksErasure.length) process.exit(1);
}

void main();
