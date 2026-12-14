import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
const dir = new URL('../supabase/', import.meta.url).pathname;
const db = new PGlite();
const run = async (label, sql) => { try { await db.exec(sql); console.log('OK  ', label); } catch (e) { console.log('FAIL', label, '\n   ', e.message); process.exit(1); } };

await run('stubs', `
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name,'/') $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb $$;
grant usage on schema public, auth to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
`);
await run('01_schema', fs.readFileSync(dir + '01_schema.sql', 'utf8'));
await run('02_lessons', fs.readFileSync(dir + '02_seed_lessons.sql', 'utf8'));
await run('03_questions', fs.readFileSync(dir + '03_seed_questions.sql', 'utf8'));

const q = async (sql) => (await db.query(sql)).rows;
console.log('topics', (await q('select count(*)::int n from public.topics'))[0].n,
  'lessons', (await q('select count(*)::int n from public.lessons'))[0].n,
  'exam q', (await q("select count(*)::int n from public.questions where pool='exam'"))[0].n,
  'practice q', (await q("select count(*)::int n from public.questions where pool='practice'"))[0].n,
  'keys', (await q('select count(*)::int n from public.question_keys'))[0].n);
const dist = await q("select correct_index, count(*)::int n from public.question_keys group by 1 order by 1");
console.log('correct index distribution', JSON.stringify(dist));

// përdorues: kandidat + super admin
await db.exec(`insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1','teacher@x.com','{"full_name":"Arta Krasniqi","municipality":"Prishtinë","role":"super_admin"}'),
 ('00000000-0000-0000-0000-0000000000b1','admin@x.com','{"full_name":"Admin Demo"}')`);
console.log('profiles', JSON.stringify(await q('select email, role, verification_status from public.profiles order by email')));
await db.exec(`update public.profiles set role='super_admin' where email='admin@x.com'`);

const as = async (uid, fn) => { await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${uid}',false); select set_config('request.jwt.claims','{"sub":"${uid}","aal":"aal2"}',false);`); try { return await fn(); } finally { await db.exec('reset role;'); } };
const T = '00000000-0000-0000-0000-0000000000a1', A = '00000000-0000-0000-0000-0000000000b1';
const rpc = async (name, args = []) => (await db.query(`select public.${name}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as r`, args)).rows[0].r;

// 1) kandidati NUK mund të lexojë çelësat, të ndryshojë rolin, as të shohë pyetjet
await as(T, async () => {
  for (const [label, sql] of [['read keys', 'select * from public.question_keys'], ['read questions', 'select * from public.questions'], ['promote self', "update public.profiles set role='admin' where id=auth.uid()"], ['insert attempt', "insert into public.attempts(user_id,mode,deadline_at,question_ids,option_orders) values (auth.uid(),'practice',now(),'{}','{}')"], ['write audit', "insert into public.audit_log(action) values ('x')"]]) {
    try { const r = await db.query(sql); console.log(label.padEnd(16), 'rows/affected:', r.rows?.length ?? r.affectedRows, r.affectedRows === 0 || r.rows?.length === 0 ? '(blocked by RLS)' : '<<< LEAK?'); }
    catch (e) { console.log(label.padEnd(16), 'blocked:', e.message.slice(0, 60)); }
  }
});

// 2) rrjedha praktike
let att;
await as(T, async () => { att = await rpc('start_attempt', ['practice']); });
console.log('practice attempt questions:', att.questions.length, 'first keys:', Object.keys(att.questions[0]).join(','));
const hasLeak = JSON.stringify(att).includes('correct');
console.log('payload leaks "correct"?', hasLeak);
await as(T, async () => {
  const qs = att.questions;
  for (let i = 0; i < qs.length; i++) await rpc('save_answer', [att.attempt_id, qs[i].id, i % 4]);
  const res = await rpc('submit_attempt', [att.attempt_id]);
  console.log('practice result: score', res.score, '/', res.total, 'percent', res.percent, 'passed', res.passed, 'review items', res.review?.length, 'topics', res.topics.length);
});

// 3) provim zyrtar: pa verifikim s'regjistrohet
await db.exec(`insert into public.exam_sessions(title,starts_at,ends_at,capacity) values ('Test', now()-interval '1 hour', now()+interval '2 hours', 5)`);
const sid = (await q('select id from public.exam_sessions limit 1'))[0].id;
await as(T, async () => { try { await rpc('register_for_session', [sid]); console.log('register w/o verification: ALLOWED <<< BUG'); } catch (e) { console.log('register w/o verification blocked:', e.message.slice(0, 70)); } });
await db.exec(`update public.profiles set personal_number='1234567890', full_name='Arta Krasniqi', verification_status='verified' where id='${T}'`);
await as(T, async () => { await rpc('register_for_session', [sid]); console.log('register after verification: ok'); });
let off;
await as(T, async () => { off = await rpc('start_attempt', ['official', sid]); });
console.log('official attempt questions:', off.questions.length, '(bank has 100, config 50)');
// kandidat i dytë merr set tjetër
await db.exec(`update public.profiles set personal_number='9', verification_status='verified' where id='${A}'`);
// përgjigju saktë 40 nga 50 duke përdorur çelësat (vetëm për test, si superuser)
const attRow = (await q(`select question_ids, option_orders from public.attempts where id='${off.attempt_id}'`))[0];
let right = 0;
await as(T, async () => {
  for (let i = 0; i < off.questions.length; i++) {
    const qid = off.questions[i].id;
    await db.exec('reset role;');
    const key = (await q(`select correct_index from public.question_keys where question_id='${qid}'`))[0].correct_index;
    const order = attRow.option_orders[qid];
    const dispCorrect = order.indexOf(key);
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${T}',false); select set_config('request.jwt.claims','{"sub":"${T}","aal":"aal2"}',false);`);
    const choose = i < 40 ? dispCorrect : (dispCorrect + 1) % 4;
    if (i < 40) right++;
    await rpc('save_answer', [off.attempt_id, qid, choose]);
  }
  const res = await rpc('submit_attempt', [off.attempt_id]);
  console.log('official result:', res.score, '/', res.total, res.percent + '%', 'passed', res.passed, 'cert', res.certificate_code, 'review present?', !!res.review);
});
console.log('certificates', JSON.stringify(await q('select code, revoked from public.certificates')));
console.log('verify', JSON.stringify(await (async () => { await db.exec('set role anon;'); try { const code = (await db.query('select 1')).rows; return null; } finally { await db.exec('reset role;'); } })()));
const code = (await q('select code from public.certificates'))[0].code;
await db.exec('set role anon;'); console.log('verify as anon:', JSON.stringify(await rpc('verify_certificate', [code]))); await db.exec('reset role;');
// retake wait: ish i kaluar -> s'lejohet tjetër
await as(T, async () => { try { await rpc('start_attempt', ['official', sid]); console.log('2nd official after pass: ALLOWED <<< BUG'); } catch (e) { console.log('2nd official after pass blocked:', e.message); } });
// admin
await as(A, async () => {
  console.log('admin_stats', JSON.stringify(await rpc('admin_stats')));
  console.log('admin_list_attempts', (await rpc('admin_list_attempts', ['official', false, 10, 0])).length, 'rows');
  console.log('admin_list_questions total', (await rpc('admin_list_questions', [null, 'exam', null, 5, 0])).total);
});
await as(T, async () => { try { await rpc('admin_stats'); console.log('teacher admin_stats: ALLOWED <<< BUG'); } catch (e) { console.log('teacher admin_stats blocked:', e.message); } });
console.log('audit rows', (await q('select count(*)::int n from public.audit_log'))[0].n);
try { await db.exec("update public.audit_log set action='x'"); console.log('audit update: ALLOWED <<< BUG'); } catch (e) { console.log('audit immutable:', e.message); }
console.log('DONE');
