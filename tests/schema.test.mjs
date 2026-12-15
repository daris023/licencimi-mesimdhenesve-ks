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
grant usage on schema storage to authenticated; grant select, insert on storage.objects to authenticated;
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
await run('04_lesson_files', fs.readFileSync(dir + '04_lesson_files.sql', 'utf8'));
await run('05_theme_anticheat', fs.readFileSync(dir + '05_exam_theme_and_anticheat.sql', 'utf8'));
await run('06_one_question', fs.readFileSync(dir + '06_one_question_at_a_time.sql', 'utf8'));
await run('07_question_images', fs.readFileSync(dir + '07_question_images.sql', 'utf8'));
await run('08_no_instant_answers', fs.readFileSync(dir + '08_no_instant_answers.sql', 'utf8'));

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
console.log('official attempt questions:', off.total, '(bank has 100, config 50), dërguar:', off.questions.length);
// kandidat i dytë merr set tjetër
await db.exec(`update public.profiles set personal_number='9', verification_status='verified' where id='${A}'`);
// përgjigju saktë 40 nga 50 duke përdorur çelësat (vetëm për test, si superuser)
const attRow = (await q(`select question_ids, option_orders from public.attempts where id='${off.attempt_id}'`))[0];
let right = 0;
await as(T, async () => {
  let cur = off;
  for (let i = 0; i < off.total; i++) {
    const qid = cur.questions[0].id;
    await db.exec('reset role;');
    const key = (await q(`select correct_index from public.question_keys where question_id='${qid}'`))[0].correct_index;
    const order = attRow.option_orders[qid];
    const dispCorrect = order.indexOf(key);
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${T}',false); select set_config('request.jwt.claims','{"sub":"${T}","aal":"aal2"}',false);`);
    const choose = i < 40 ? dispCorrect : (dispCorrect + 1) % 4;
    if (i < 40) right++;
    await rpc('save_answer', [off.attempt_id, qid, choose]);
    if (i < off.total - 1) cur = await rpc('next_question', [off.attempt_id, i]);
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
// ---------- tema e provimit dhe masat kundër kopjimit ----------
let failed = 0;
const check = (label, ok) => { console.log(ok ? 'OK  ' : 'FAIL', label); if (!ok) failed++; };
const rejects = async (fn) => { try { await fn(); return ''; } catch (e) { return e.message; } };
const login = async (uid, sess, fn) => { await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${uid}',false); select set_config('request.jwt.claims','{"sub":"${uid}","aal":"aal2","session_id":"${sess}"}',false);`); try { return await fn(); } finally { await db.exec('reset role;'); } };
const C = '00000000-0000-0000-0000-0000000000c1';
await db.exec(`insert into auth.users(id,email,raw_user_meta_data) values ('${C}','c@x.com','{"full_name":"Blerim Gashi"}')`);
await db.exec(`update public.profiles set personal_number='7', verification_status='verified' where id='${C}'`);
const topics = (await q("select topic_id from public.questions where pool='exam' group by 1 order by count(*) desc limit 2")).map((r) => r.topic_id);

let msg;
await login(A, 'adm', async () => { msg = await rejects(() => db.query(`insert into public.exam_sessions(title,starts_at,ends_at,topic_ids) values ('x', now(), now()+interval '1 hour', array['${topics[0]}']::uuid[])`)); });
check('sesioni me pak pyetje në temë refuzohet', msg.includes('vetëm'));
let sid2;
await login(A, 'adm', async () => {
  sid2 = (await db.query(`insert into public.exam_sessions(title,subject,topic_ids,question_count,starts_at,ends_at) values ('Mat','Matematikë',array['${topics[0]}','${topics[1]}']::uuid[],10, now()-interval '1 hour', now()+interval '2 hours') returning id`)).rows[0].id;
  await rpc('admin_set_session_code', [sid2, 'salla42']);
});
await login(C, 's1', async () => {
  await rpc('register_for_session', [sid2]);
  check('kandidati nuk e lexon kodin e sallës', (await db.query('select * from public.session_codes')).rows.length === 0);
  check('kandidati nuk e vendos kodin', (await rejects(() => rpc('admin_set_session_code', [sid2, 'abcdefg']))).includes('leje'));
  check('funksioni i brendshëm i pajisjes s\'thirret', (await rejects(() => rpc('_same_device', [sid2]))).includes('permission'));
  check('pa kod refuzohet', (await rejects(() => rpc('start_attempt', ['official', sid2]))).includes('Kodi'));
  check('kod i gabuar refuzohet', (await rejects(() => rpc('start_attempt', ['official', sid2, 'gabim1']))).includes('Kodi'));
});
let at;
await login(C, 's1', async () => { at = await rpc('start_attempt', ['official', sid2, ' SALLA42 ']); });
check('10 pyetje sipas sesionit', at.total === 10);
check('dërgohet vetëm pyetja aktuale', at.questions.length === 1 && at.index === 0);
const used = await q(`select distinct topic_id from public.questions where id in (select unnest(question_ids) from public.attempts where id='${at.attempt_id}')`);
check('pyetjet vetëm nga temat e zgjedhura', used.every((r) => topics.includes(r.topic_id)));
await login(C, 's2', async () => {
  check('pajisja tjetër s\'e sheh provimin', (await rpc('get_active_attempt')) === null);
  check('pajisja tjetër s\'e vazhdon', (await rejects(() => rpc('start_attempt', ['official', sid2, 'salla42']))).includes('pajisje'));
  check('pajisja tjetër s\'ruan përgjigje', (await rejects(() => rpc('save_answer', [at.attempt_id, at.questions[0].id, 1]))).includes('pajisje'));
  check('pajisja tjetër s\'dorëzon', (await rejects(() => rpc('submit_attempt', [at.attempt_id]))).includes('pajisje'));
});
await login(A, 'adm', async () => { await rpc('admin_release_attempt', [at.attempt_id]); });
await login(C, 's2', async () => { check('pas lejimit vazhdon në pajisjen e re', (await rpc('get_active_attempt'))?.attempt_id === at.attempt_id); });
const strike = async (kind) => { let r; await login(C, 's2', async () => { r = await rpc('log_integrity_event', [at.attempt_id, kind]); }); return r; };
const age = () => db.exec(`update public.attempts set last_strike_at = now() - interval '10 seconds' where id='${at.attempt_id}'`);
check('shkelja 1', (await strike('blur')).strikes === 1);
check('ngjarja e dyfishtë numërohet një herë', (await strike('visibility_hidden')).strikes === 1);
check('kopjimi shënohet por s\'mbyll', (await strike('copy')).strikes === 1);
await age(); check('shkelja 2', (await strike('fullscreen_exit')).strikes === 2);
await age(); check('shkelja 3 e mbyll provimin', (await strike('blur')).terminated === true);
const t = (await q(`select status, passed, terminated from public.attempts where id='${at.attempt_id}'`))[0];
check('mbyllur, i pakaluar', t.status !== 'in_progress' && t.passed === false && t.terminated);

// certifikata merr temën
const D = '00000000-0000-0000-0000-0000000000d1';
await db.exec(`insert into auth.users(id,email,raw_user_meta_data) values ('${D}','d@x.com','{"full_name":"Dea Hoxha"}')`);
await db.exec(`update public.profiles set personal_number='8', verification_status='verified' where id='${D}'`);
let at2;
await login(D, 'd1', async () => { await rpc('register_for_session', [sid2]); at2 = await rpc('start_attempt', ['official', sid2, 'salla42']); });
await db.exec(`update public.attempts a set answers = (select jsonb_object_agg(k.question_id::text, (select o.ord-1 from jsonb_array_elements_text(a.option_orders -> (k.question_id::text)) with ordinality o(v,ord) where o.v::int = k.correct_index)) from public.question_keys k where k.question_id = any(a.question_ids)) where a.id='${at2.attempt_id}'`);
let res2;
await login(D, 'd1', async () => { res2 = await rpc('submit_attempt', [at2.attempt_id]); });
check('kalon me 100%', res2.passed === true);
await db.exec('set role anon;'); const v = await rpc('verify_certificate', [res2.certificate_code]); await db.exec('reset role;');
check('verifikimi publik tregon temën', v.subject === 'Matematikë');
if (failed) { console.log(failed, 'DËSHTIME'); process.exit(1); }

// ---------- një pyetje në herë ----------
const E = '00000000-0000-0000-0000-0000000000e1';
await db.exec(`insert into auth.users(id,email,raw_user_meta_data) values ('${E}','e@x.com','{"full_name":"Era Berisha"}')`);
await db.exec(`update public.profiles set personal_number='11', verification_status='verified' where id='${E}'`);
const as_e = (fn) => login(E, 'e1', fn);
let x, y;
await as_e(async () => { await rpc('register_for_session', [sid2]); x = await rpc('start_attempt', ['official', sid2, 'salla42']); });
const ids = (await q(`select question_ids from public.attempts where id='${x.attempt_id}'`))[0].question_ids;
await as_e(async () => {
  check('s\'mund të përgjigjet për pyetjen e ardhshme', (await rejects(() => rpc('save_answer', [x.attempt_id, ids[1], 0]))).includes('Koha'));
  check('funksioni i brendshëm s\'thirret', (await rejects(() => rpc('_advance_expired', [x.attempt_id]))).includes('permission'));
  await rpc('save_answer', [x.attempt_id, ids[0], 1]);
  y = await rpc('next_question', [x.attempt_id, 0]);
  check('kalon te pyetja 2', y.index === 1 && y.questions[0].id === ids[1] && JSON.stringify(y.answers) === '{}');
  check('klikimi i dyfishtë s\'kalon dy pyetje', (await rpc('next_question', [x.attempt_id, 0])).index === 1);
  check('s\'kthehet te pyetja 1', (await rejects(() => rpc('save_answer', [x.attempt_id, ids[0], 2]))).includes('Koha'));
});
await db.exec(`update public.attempts set question_started_at = clock_timestamp() - interval '95 seconds' where id='${x.attempt_id}'`);
await as_e(async () => {
  check('përgjigjja pas kohës refuzohet', (await rejects(() => rpc('save_answer', [x.attempt_id, ids[1], 0]))).includes('Koha'));
  check('pyetja e skaduar kalohet vetë', (await rpc('get_active_attempt')).index === 2);
});
await db.exec(`update public.attempts set question_started_at = clock_timestamp() - interval '1 hour' where id='${x.attempt_id}'`);
await as_e(async () => { check('faqja e lënë gjatë: provimi mbyllet', (await rpc('get_active_attempt')) === null); });
check('u vlerësua', (await q(`select status from public.attempts where id='${x.attempt_id}'`))[0].status !== 'in_progress');
let pr;
await as_e(async () => {
  pr = await rpc('start_attempt', ['practice']);
  check('ushtrimi i ka të gjitha pyetjet', pr.questions.length === pr.total);
  const id = pr.questions[0].id;
  await rpc('save_answer', [pr.attempt_id, id, 0]);
  check('asnjë përgjigje e saktë para dorëzimit', !JSON.stringify(await rpc('get_active_attempt')).includes('correct'));
  check('funksioni i kontrollit s\'ekziston', (await rejects(() => rpc('check_answer', [pr.attempt_id, id]))).includes('does not exist'));
});

// ---------- fotot e pyetjeve ----------
await db.exec(`update public.questions set image_path = 'q/' || id::text || '.jpg' where pool='exam'`);
await db.exec(`insert into storage.objects(bucket_id,name) select 'question-images', image_path from public.questions where image_path is not null`);
const F = '00000000-0000-0000-0000-0000000000f1';
await db.exec(`insert into auth.users(id,email,raw_user_meta_data) values ('${F}','f@x.com','{"full_name":"Fatos Rama"}')`);
await db.exec(`update public.profiles set personal_number='12', verification_status='verified' where id='${F}'`);
const seen = async (uid, sess) => { let r; await login(uid, sess, async () => { r = (await db.query("select name from storage.objects where bucket_id='question-images'")).rows.map((x) => x.name); }); return r; };
check('pa provim s\'sheh asnjë foto', (await seen(F, 'f1')).length === 0);
let z;
await login(F, 'f1', async () => { await rpc('register_for_session', [sid2]); z = await rpc('start_attempt', ['official', sid2, 'salla42']); });
check('pyetja e ka foton', z.questions[0].image === 'q/' + z.questions[0].id + '.jpg');
let s1 = await seen(F, 'f1');
check('sheh vetëm foton e pyetjes aktuale', s1.length === 1 && s1[0] === z.questions[0].image);
check('pajisja tjetër s\'e sheh foton', (await seen(F, 'f2')).length === 0);
await login(F, 'f1', async () => { z = await rpc('next_question', [z.attempt_id, 0]); });
s1 = await seen(F, 'f1');
check('pas kalimit s\'e sheh foton e vjetër', s1.length === 1 && s1[0] === z.questions[0].image);
check('kandidati s\'ngarkon foto', (await rejects(() => login(F, 'f1', () => db.query("insert into storage.objects(bucket_id,name) values ('question-images','x.jpg')")))).includes('row-level'));
await login(A, 'adm', async () => {
  const t = (await db.query('select id from public.topics limit 1')).rows[0].id;
  await rpc('admin_save_question', [null, t, 'Pyetje me foto?', JSON.stringify(['a', 'b', 'c', 'd']), 0, '', 'practice', true, 'q/test.png']);
  check('admini e ruan foton te pyetja', (await rpc('admin_list_questions', [null, null, 'me foto', 5, 0])).rows[0].image_path === 'q/test.png');
});
if (failed) { console.log(failed, 'DËSHTIME'); process.exit(1); }
console.log('DONE');
