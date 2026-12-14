-- =====================================================================
-- Platforma e Licencimit të Mësimdhënësve (Kosovë) — Skema e bazës së të dhënave
-- Parimet e sigurisë:
--  * Roli (teacher/admin/super_admin) NUK vjen kurrë nga klienti.
--  * Përgjigjet e sakta nuk lexohen kurrë nga kandidati (vetëm admin / funksione në server).
--  * Nota llogaritet në server. Koha kontrollohet në server.
--  * Tabelat e ndjeshme nuk kanë DML të drejtpërdrejtë për përdoruesit; vetëm RPC.
--  * Regjistri i veprimeve (audit_log) është vetëm për shtim.
-- =====================================================================

-- ---------- PROFILET ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text,
  municipality text,
  subject_profile text,
  personal_number text,
  role text not null default 'teacher' check (role in ('teacher','admin','super_admin')),
  is_active boolean not null default true,
  must_change_password boolean not null default false,
  verification_status text not null default 'pending' check (verification_status in ('pending','verified','rejected')),
  verification_note text,
  verified_by uuid,
  verified_at timestamptz,
  diploma_path text,
  created_at timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, municipality, subject_profile)
  values (
    new.id, new.email,
    coalesce(left(new.raw_user_meta_data->>'full_name', 120), ''),
    left(new.raw_user_meta_data->>'municipality', 80),
    left(new.raw_user_meta_data->>'subject_profile', 80)
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- FUNKSIONE NDIHMËSE PËR ROLET ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select role in ('admin','super_admin') from public.profiles where id = auth.uid() and is_active), false)
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'   -- administratorët vetëm me MFA (dy hapa)
$$;
create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select role = 'super_admin' from public.profiles where id = auth.uid() and is_active), false)
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;

-- ---------- PËRMBAJTJA ----------
create table public.topics (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  sort_order int not null default 0
);
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  title text not null,
  body text not null default '',
  minutes int not null default 10 check (minutes between 1 and 240),
  sort_order int not null default 0,
  published boolean not null default true,
  updated_at timestamptz not null default now()
);
create index on public.lessons (topic_id, sort_order);
create table public.lesson_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- ---------- PYETJET (përgjigjet e sakta në tabelë të veçantë, vetëm për admin) ----------
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete restrict,
  body text not null check (length(body) between 5 and 2000),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4),
  pool text not null default 'exam' check (pool in ('exam','practice')),
  active boolean not null default true,
  exposure_count int not null default 0,   -- sa herë është shfaqur në provime zyrtare
  answered_count int not null default 0,   -- statistika e vështirësisë
  correct_count int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.questions (pool, active);
create table public.question_keys (
  question_id uuid primary key references public.questions(id) on delete cascade,
  correct_index smallint not null check (correct_index between 0 and 3),
  explanation text not null default ''
);

-- ---------- KONFIGURIMI I PROVIMIT ----------
create table public.exam_config (
  id int primary key default 1 check (id = 1),
  exam_question_count int not null default 50 check (exam_question_count between 5 and 200),
  practice_question_count int not null default 15 check (practice_question_count between 5 and 100),
  exam_minutes int not null default 60 check (exam_minutes between 5 and 240),
  practice_minutes int not null default 30 check (practice_minutes between 5 and 240),
  pass_percent numeric not null default 70 check (pass_percent between 1 and 100),
  max_official_attempts int not null default 3 check (max_official_attempts between 1 and 20),
  retake_wait_days int not null default 30 check (retake_wait_days between 0 and 365)
);
insert into public.exam_config (id) values (1);

create table public.exam_sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  location text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity int not null default 100 check (capacity > 0),
  is_open boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.exam_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'registered' check (status in ('registered','cancelled')),
  created_at timestamptz not null default now(),
  unique (session_id, user_id)
);

-- ---------- PËRPJEKJET ----------
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null check (mode in ('practice','official')),
  session_id uuid references public.exam_sessions(id),
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,
  submitted_at timestamptz,
  status text not null default 'in_progress' check (status in ('in_progress','submitted','expired')),
  question_ids uuid[] not null,
  option_orders jsonb not null,
  answers jsonb not null default '{}'::jsonb,
  score int,
  total int,
  percent numeric(5,2),
  passed boolean,
  topic_breakdown jsonb,
  integrity_flags int not null default 0
);
create index on public.attempts (user_id, started_at desc);
create unique index one_open_attempt_per_user on public.attempts (user_id) where status = 'in_progress';

create table public.attempt_events (
  id bigserial primary key,
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  user_id uuid not null,
  kind text not null check (kind in ('blur','visibility_hidden','copy','paste','contextmenu','fullscreen_exit','print')),
  created_at timestamptz not null default now()
);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  attempt_id uuid not null unique references public.attempts(id) on delete cascade,
  code text not null unique,
  issued_at timestamptz not null default now(),
  revoked boolean not null default false,
  revoked_reason text
);

create table public.audit_log (
  id bigserial primary key,
  actor_id uuid,
  action text not null,
  target text,
  meta jsonb,
  created_at timestamptz not null default now()
);

-- ---------- REGJISTRI I VEPRIMEVE ----------
create or replace function public._audit(p_action text, p_target text, p_meta jsonb default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, action, target, meta) values (auth.uid(), p_action, p_target, p_meta)
$$;

create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rid text;
begin
  if tg_op = 'DELETE' then rid := (to_jsonb(old)->>'id'); else rid := (to_jsonb(new)->>'id'); end if;
  insert into public.audit_log (actor_id, action, target) values (auth.uid(), tg_op || ':' || tg_table_name, rid);
  return null;
end $$;
create trigger audit_lessons after insert or update or delete on public.lessons for each row execute function public.audit_trigger();
create trigger audit_topics after insert or update or delete on public.topics for each row execute function public.audit_trigger();
create trigger audit_questions after insert or update or delete on public.questions for each row execute function public.audit_trigger();
create trigger audit_sessions after insert or update or delete on public.exam_sessions for each row execute function public.audit_trigger();
create trigger audit_config after update on public.exam_config for each row execute function public.audit_trigger();
create trigger audit_certs after update on public.certificates for each row execute function public.audit_trigger();

-- Audit log: asnjë UPDATE/DELETE as për pronarin e aplikacionit
create or replace function public.audit_immutable() returns trigger language plpgsql as $$
begin raise exception 'audit_log është vetëm për shtim'; end $$;
create trigger audit_log_no_update before update or delete on public.audit_log for each row execute function public.audit_immutable();

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.topics enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.questions enable row level security;
alter table public.question_keys enable row level security;
alter table public.exam_config enable row level security;
alter table public.exam_sessions enable row level security;
alter table public.registrations enable row level security;
alter table public.attempts enable row level security;
alter table public.attempt_events enable row level security;
alter table public.certificates enable row level security;
alter table public.audit_log enable row level security;

create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());

create policy topics_select on public.topics for select to authenticated using (true);
create policy topics_admin on public.topics for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy lessons_select on public.lessons for select to authenticated using (published or public.is_admin());
create policy lessons_admin on public.lessons for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy progress_select on public.lesson_progress for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy progress_insert on public.lesson_progress for insert to authenticated with check (user_id = auth.uid());
create policy progress_delete on public.lesson_progress for delete to authenticated using (user_id = auth.uid());

create policy questions_admin on public.questions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy keys_admin on public.question_keys for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy config_select on public.exam_config for select to authenticated using (true);
create policy config_admin on public.exam_config for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy sessions_select on public.exam_sessions for select to authenticated using (true);
create policy sessions_admin on public.exam_sessions for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy reg_select on public.registrations for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy attempts_select on public.attempts for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy events_select on public.attempt_events for select to authenticated using (public.is_admin());
create policy certs_select on public.certificates for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy audit_select on public.audit_log for select to authenticated using (public.is_admin());

-- ---------- TË DREJTAT NË NIVEL TABELE ----------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
-- tabelat që ndryshohen vetëm nga funksionet RPC
revoke insert, update, delete, truncate on public.profiles, public.registrations, public.attempts, public.attempt_events, public.certificates, public.audit_log from authenticated;
revoke truncate on all tables in schema public from authenticated;
-- kandidati nuk ka as SELECT në pyetje/çelësa (RLS i bllokon, kjo është shtresë e dytë)
revoke all on public.questions, public.question_keys from anon;

-- =====================================================================
-- FUNKSIONET INTERNE
-- =====================================================================
create or replace function public._attempt_payload(p_attempt uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'attempt_id', a.id, 'mode', a.mode, 'deadline_at', a.deadline_at, 'server_now', now(), 'answers', a.answers,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'topic', t.name, 'body', q.body,
        'options', (select jsonb_agg(q.options -> (o.v)::int order by o.ord)
                    from jsonb_array_elements_text(a.option_orders -> (q.id::text)) with ordinality as o(v, ord))
      ) order by u.ord)
      from unnest(a.question_ids) with ordinality as u(id, ord)
      join public.questions q on q.id = u.id
      join public.topics t on t.id = q.topic_id
    ), '[]'::jsonb))
  from public.attempts a where a.id = p_attempt
$$;

create or replace function public._grade_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.attempts%rowtype; cfg public.exam_config%rowtype;
  rec record; disp int; orig int; ok int; sc int := 0; tot int := 0;
  bd jsonb := '{}'::jsonb; tkey text; pct numeric; pass boolean; new_status text; code text;
begin
  select * into a from public.attempts where id = p_attempt for update;
  if not found or a.status <> 'in_progress' then return; end if;
  select * into cfg from public.exam_config where id = 1;

  for rec in
    select q.id as qid, q.topic_id, k.correct_index
    from unnest(a.question_ids) with ordinality as u(id, ord)
    join public.questions q on q.id = u.id
    join public.question_keys k on k.question_id = q.id
    order by u.ord
  loop
    tot := tot + 1;
    disp := (a.answers ->> (rec.qid::text))::int;
    orig := case when disp is null then null else (a.option_orders -> (rec.qid::text) ->> disp)::int end;
    ok := case when orig is not null and orig = rec.correct_index then 1 else 0 end;
    sc := sc + ok;
    if a.mode = 'official' then
      update public.questions set answered_count = answered_count + 1, correct_count = correct_count + ok where id = rec.qid;
    end if;
    tkey := rec.topic_id::text;
    bd := jsonb_set(bd, array[tkey], jsonb_build_object(
      'ok', coalesce((bd -> tkey ->> 'ok')::int, 0) + ok,
      'n',  coalesce((bd -> tkey ->> 'n')::int, 0) + 1));
  end loop;

  pct := round(100.0 * sc / greatest(tot, 1), 2);
  pass := pct >= cfg.pass_percent;
  new_status := case when now() > a.deadline_at + interval '5 seconds' then 'expired' else 'submitted' end;

  update public.attempts
     set status = new_status, submitted_at = now(), score = sc, total = tot, percent = pct, passed = pass, topic_breakdown = bd
   where id = p_attempt;

  if a.mode = 'official' then
    if pass then
      code := 'KS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
      insert into public.certificates (user_id, attempt_id, code) values (a.user_id, a.id, code) on conflict (attempt_id) do nothing;
    end if;
    insert into public.audit_log (actor_id, action, target, meta)
    values (a.user_id, 'OFFICIAL_EXAM_GRADED', a.id::text, jsonb_build_object('percent', pct, 'passed', pass, 'status', new_status, 'integrity_flags', a.integrity_flags));
  end if;
end $$;

create or replace function public._attempt_result(p_attempt uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.attempts%rowtype; cfg public.exam_config%rowtype; res jsonb; bd jsonb; rev jsonb; ccode text;
begin
  select * into a from public.attempts where id = p_attempt;
  select * into cfg from public.exam_config where id = 1;
  select coalesce(jsonb_agg(jsonb_build_object('topic_id', t.id, 'name', t.name, 'ok', (e.value ->> 'ok')::int, 'n', (e.value ->> 'n')::int) order by t.sort_order), '[]'::jsonb)
    into bd
    from jsonb_each(coalesce(a.topic_breakdown, '{}'::jsonb)) e join public.topics t on t.id = e.key::uuid;
  select c.code into ccode from public.certificates c where c.attempt_id = a.id and not c.revoked;
  res := jsonb_build_object('attempt_id', a.id, 'mode', a.mode, 'status', a.status, 'score', a.score, 'total', a.total,
                            'percent', a.percent, 'passed', a.passed, 'pass_percent', cfg.pass_percent,
                            'topics', bd, 'certificate_code', ccode, 'submitted_at', a.submitted_at);
  if a.mode = 'practice' and a.status <> 'in_progress' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'body', q.body,
      'options', (select jsonb_agg(q.options -> (o.v)::int order by o.ord) from jsonb_array_elements_text(a.option_orders -> (q.id::text)) with ordinality as o(v, ord)),
      'chosen', (a.answers ->> (q.id::text))::int,
      'correct', (select (o.ord - 1)::int from jsonb_array_elements_text(a.option_orders -> (q.id::text)) with ordinality as o(v, ord) where o.v::int = k.correct_index),
      'explanation', k.explanation) order by u.ord), '[]'::jsonb)
    into rev
    from unnest(a.question_ids) with ordinality as u(id, ord)
    join public.questions q on q.id = u.id join public.question_keys k on k.question_id = q.id;
    res := res || jsonb_build_object('review', rev);
  end if;
  return res;
end $$;

-- =====================================================================
-- RPC PËR KANDIDATËT
-- =====================================================================
create or replace function public.update_my_profile(p_full_name text, p_phone text, p_municipality text, p_subject text, p_personal_number text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Nuk jeni i kyçur'; end if;
  update public.profiles set
    full_name = left(trim(coalesce(p_full_name, '')), 120), phone = left(trim(p_phone), 40),
    municipality = left(trim(p_municipality), 80), subject_profile = left(trim(p_subject), 80),
    personal_number = left(trim(p_personal_number), 20)
  where id = auth.uid();
end $$;

create or replace function public.complete_password_change() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set must_change_password = false where id = auth.uid()
$$;

create or replace function public.start_attempt(p_mode text, p_session uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); me public.profiles%rowtype; cfg public.exam_config%rowtype; s public.exam_sessions%rowtype;
  ex public.attempts%rowtype; n int; mins int; ids uuid[]; ord jsonb; new_id uuid; last_at timestamptz;
begin
  if uid is null then raise exception 'Nuk jeni i kyçur'; end if;
  select * into me from public.profiles where id = uid and is_active;
  if not found then raise exception 'Llogaria nuk është aktive'; end if;
  if p_mode not in ('practice','official') then raise exception 'Mënyrë e pavlefshme'; end if;
  select * into cfg from public.exam_config where id = 1;

  -- vazhdo përpjekjen ekzistuese nëse ka kohë
  select * into ex from public.attempts where user_id = uid and status = 'in_progress';
  if found then
    if now() <= ex.deadline_at then return public._attempt_payload(ex.id); end if;
    perform public._grade_attempt(ex.id);
  end if;

  if p_mode = 'official' then
    if me.role <> 'teacher' then raise exception 'Vetëm kandidatët mund të japin provimin zyrtar'; end if;
    select * into s from public.exam_sessions where id = p_session;
    if not found or not s.is_open then raise exception 'Sesioni nuk është i hapur'; end if;
    if now() < s.starts_at or now() > s.ends_at then raise exception 'Sesioni nuk është aktiv tani'; end if;
    if not exists (select 1 from public.registrations where session_id = s.id and user_id = uid and status = 'registered') then
      raise exception 'Nuk jeni i regjistruar në këtë sesion'; end if;
    if exists (select 1 from public.attempts where user_id = uid and mode = 'official' and passed) then
      raise exception 'E keni kaluar tashmë provimin'; end if;
    select count(*), max(submitted_at) into n, last_at from public.attempts where user_id = uid and mode = 'official' and status <> 'in_progress';
    if n >= cfg.max_official_attempts then raise exception 'Keni arritur numrin maksimal të përpjekjeve'; end if;
    if last_at is not null and last_at + make_interval(days => cfg.retake_wait_days) > now() then
      raise exception 'Duhet të prisni deri më % para përpjekjes së radhës', to_char(last_at + make_interval(days => cfg.retake_wait_days), 'DD.MM.YYYY'); end if;
    n := cfg.exam_question_count; mins := cfg.exam_minutes;
  else
    n := cfg.practice_question_count; mins := cfg.practice_minutes;
  end if;

  select array_agg(id) into ids from (
    select q.id from public.questions q join public.question_keys k on k.question_id = q.id
    where q.active and q.pool = case when p_mode = 'official' then 'exam' else 'practice' end
    -- kontroll i shfaqjes: pyetjet më pak të përdorura kanë përparësi, me rastësi të fortë
    order by (q.exposure_count + random() * 25) limit n) x;
  if ids is null or array_length(ids, 1) = 0 then raise exception 'Nuk ka pyetje të disponueshme'; end if;
  -- renditja e pyetjeve përzihet përsëri (jo sipas ekspozimit)
  select array_agg(i order by random()) into ids from unnest(ids) as i;
  if p_mode = 'official' then update public.questions set exposure_count = exposure_count + 1 where id = any(ids); end if;

  select jsonb_object_agg(q.id::text, (select jsonb_agg(i order by random()) from generate_series(0, 3) as i))
    into ord from public.questions q where q.id = any(ids);

  insert into public.attempts (user_id, mode, session_id, deadline_at, question_ids, option_orders)
  values (uid, p_mode, case when p_mode = 'official' then p_session end, now() + make_interval(mins => mins), ids, ord)
  returning id into new_id;
  if p_mode = 'official' then perform public._audit('OFFICIAL_EXAM_STARTED', new_id::text, jsonb_build_object('session', p_session)); end if;
  return public._attempt_payload(new_id);
end $$;

create or replace function public.get_active_attempt() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ex public.attempts%rowtype;
begin
  select * into ex from public.attempts where user_id = auth.uid() and status = 'in_progress';
  if not found then return null; end if;
  if now() > ex.deadline_at then perform public._grade_attempt(ex.id); return null; end if;
  return public._attempt_payload(ex.id);
end $$;

create or replace function public.save_answer(p_attempt uuid, p_question uuid, p_choice int) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.attempts%rowtype;
begin
  select * into a from public.attempts where id = p_attempt and user_id = auth.uid() for update;
  if not found then raise exception 'Përpjekja nuk u gjet'; end if;
  if a.status <> 'in_progress' or now() > a.deadline_at + interval '3 seconds' then raise exception 'Koha ka mbaruar'; end if;
  if not (p_question = any(a.question_ids)) then raise exception 'Pyetje e pavlefshme'; end if;
  if p_choice is not null and (p_choice < 0 or p_choice > 3) then raise exception 'Zgjedhje e pavlefshme'; end if;
  update public.attempts set answers = case when p_choice is null then answers - (p_question::text)
                                            else answers || jsonb_build_object(p_question::text, p_choice) end
   where id = p_attempt;
end $$;

create or replace function public.log_integrity_event(p_attempt uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.attempts where id = p_attempt and user_id = auth.uid() and status = 'in_progress') then return; end if;
  if p_kind not in ('blur','visibility_hidden','copy','paste','contextmenu','fullscreen_exit','print') then return; end if;
  insert into public.attempt_events (attempt_id, user_id, kind) values (p_attempt, auth.uid(), p_kind);
  update public.attempts set integrity_flags = integrity_flags + 1 where id = p_attempt;
end $$;

create or replace function public.submit_attempt(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.attempts where id = p_attempt and user_id = auth.uid()) then raise exception 'Përpjekja nuk u gjet'; end if;
  perform public._grade_attempt(p_attempt);
  return public._attempt_result(p_attempt);
end $$;

create or replace function public.get_my_result(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.attempts where id = p_attempt and user_id = auth.uid() and status <> 'in_progress') then raise exception 'Rezultati nuk u gjet'; end if;
  return public._attempt_result(p_attempt);
end $$;

create or replace function public.register_for_session(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.exam_sessions%rowtype; n int; me public.profiles%rowtype;
begin
  select * into me from public.profiles where id = auth.uid() and is_active;
  if not found or me.role <> 'teacher' then raise exception 'Vetëm kandidatët mund të regjistrohen'; end if;
  if coalesce(trim(me.full_name), '') = '' or coalesce(trim(me.personal_number), '') = '' then
    raise exception 'Plotësoni emrin dhe numrin personal te profili para regjistrimit'; end if;
  if me.verification_status <> 'verified' then
    raise exception 'Dosja juaj (diploma) duhet të verifikohet nga institucioni para regjistrimit në provim'; end if;
  select * into s from public.exam_sessions where id = p_session for update;
  if not found or not s.is_open or s.ends_at < now() then raise exception 'Sesioni nuk pranon regjistrime'; end if;
  select count(*) into n from public.registrations where session_id = s.id and status = 'registered' and user_id <> auth.uid();
  if n >= s.capacity then raise exception 'Sesioni është plot'; end if;
  insert into public.registrations (session_id, user_id, status) values (s.id, auth.uid(), 'registered')
  on conflict (session_id, user_id) do update set status = 'registered';
end $$;

create or replace function public.cancel_registration(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.exam_sessions where id = p_session and starts_at > now() + interval '24 hours') then
    raise exception 'Anulimi është i mundur deri 24 orë para fillimit'; end if;
  update public.registrations set status = 'cancelled' where session_id = p_session and user_id = auth.uid();
end $$;

-- Verifikimi publik i certifikatës (hapur edhe për të pakyçurit; kthen vetëm të dhëna minimale)
create or replace function public.verify_certificate(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.certificates%rowtype; p public.profiles%rowtype; nm text; parts text[];
begin
  select * into c from public.certificates where code = upper(trim(p_code));
  if not found then return jsonb_build_object('valid', false); end if;
  select * into p from public.profiles where id = c.user_id;
  parts := regexp_split_to_array(trim(p.full_name), '\s+');
  nm := parts[1] || case when array_length(parts, 1) > 1 then ' ' || left(parts[array_length(parts, 1)], 1) || '.' else '' end;
  return jsonb_build_object('valid', not c.revoked, 'revoked', c.revoked, 'holder', nm, 'issued_at', c.issued_at);
end $$;

-- =====================================================================
-- RPC PËR ADMINISTRATORËT
-- =====================================================================
create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  return jsonb_build_object(
    'teachers', (select count(*) from public.profiles where role = 'teacher'),
    'admins', (select count(*) from public.profiles where role <> 'teacher'),
    'lessons', (select count(*) from public.lessons),
    'questions_exam', (select count(*) from public.questions where pool = 'exam' and active),
    'questions_practice', (select count(*) from public.questions where pool = 'practice' and active),
    'official_attempts', (select count(*) from public.attempts where mode = 'official' and status <> 'in_progress'),
    'official_passed', (select count(*) from public.attempts where mode = 'official' and passed),
    'certificates', (select count(*) from public.certificates where not revoked),
    'flagged_attempts', (select count(*) from public.attempts where mode = 'official' and integrity_flags >= 3),
    'open_sessions', (select count(*) from public.exam_sessions where is_open and ends_at > now()),
    'pending_verifications', (select count(*) from public.profiles where role = 'teacher' and verification_status = 'pending' and diploma_path is not null));
end $$;

-- ---------- VERIFIKIMI I DOSJES (diploma) ----------
create or replace function public.admin_verify_user(p_user uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  if p_status not in ('pending','verified','rejected') then raise exception 'Status i pavlefshëm'; end if;
  update public.profiles set verification_status = p_status, verification_note = left(p_note, 300),
         verified_by = auth.uid(), verified_at = now() where id = p_user and role = 'teacher';
  perform public._audit('USER_VERIFICATION_' || upper(p_status), p_user::text, jsonb_build_object('note', p_note));
end $$;

create or replace function public.set_diploma_path(p_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_path is null or position((auth.uid()::text || '/') in p_path) <> 1 or length(p_path) > 200 then raise exception 'Shteg i pavlefshëm'; end if;
  update public.profiles set diploma_path = p_path, verification_status = 'pending', verification_note = null where id = auth.uid() and role = 'teacher';
end $$;

-- Ruajtja e diplomave (privat; vetëm pronari dhe administratorët)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('diplomas', 'diplomas', false, 5242880, array['application/pdf','image/jpeg','image/png'])
on conflict (id) do nothing;
create policy diplomas_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'diplomas' and (storage.foldername(name))[1] = auth.uid()::text);
create policy diplomas_update on storage.objects for update to authenticated
  using (bucket_id = 'diplomas' and (storage.foldername(name))[1] = auth.uid()::text);
create policy diplomas_select on storage.objects for select to authenticated
  using (bucket_id = 'diplomas' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy diplomas_delete on storage.objects for delete to authenticated
  using (bucket_id = 'diplomas' and (storage.foldername(name))[1] = auth.uid()::text);

create or replace function public.admin_list_users(p_search text default null, p_role text default null, p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select id, email, full_name, phone, municipality, subject_profile, personal_number, role, is_active, must_change_password, created_at,
           verification_status, verification_note, diploma_path
    from public.profiles
    where (p_role is null or role = p_role)
      and (p_search is null or p_search = '' or full_name ilike '%' || p_search || '%' or email ilike '%' || p_search || '%')
    order by created_at desc limit least(p_limit, 200) offset greatest(p_offset, 0)) x);
end $$;

create or replace function public.admin_set_user_active(p_user uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.profiles%rowtype;
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  select * into t from public.profiles where id = p_user;
  if not found then raise exception 'Përdoruesi nuk u gjet'; end if;
  if p_user = auth.uid() then raise exception 'Nuk mund ta ndryshoni llogarinë tuaj'; end if;
  if t.role <> 'teacher' and not public.is_super_admin() then raise exception 'Vetëm super-administratori menaxhon administratorët'; end if;
  update public.profiles set is_active = p_active where id = p_user;
  perform public._audit(case when p_active then 'USER_ACTIVATED' else 'USER_DEACTIVATED' end, p_user::text);
end $$;

create or replace function public.admin_set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Vetëm super-administratori mund të ndryshojë role'; end if;
  if p_role not in ('teacher','admin','super_admin') then raise exception 'Rol i pavlefshëm'; end if;
  if p_user = auth.uid() then raise exception 'Nuk mund ta ndryshoni rolin tuaj'; end if;
  update public.profiles set role = p_role where id = p_user;
  perform public._audit('ROLE_CHANGED', p_user::text, jsonb_build_object('role', p_role));
end $$;

create or replace function public.admin_list_questions(p_topic uuid default null, p_pool text default null, p_search text default null, p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  return (select jsonb_build_object('total', (select count(*) from public.questions q2 where (p_topic is null or q2.topic_id = p_topic) and (p_pool is null or q2.pool = p_pool)
              and (p_search is null or p_search = '' or q2.body ilike '%' || p_search || '%')),
    'rows', coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb)) from (
    select q.id, q.topic_id, t.name as topic, q.body, q.options, q.pool, q.active, k.correct_index, k.explanation,
           q.exposure_count, q.answered_count, q.correct_count
    from public.questions q join public.topics t on t.id = q.topic_id left join public.question_keys k on k.question_id = q.id
    where (p_topic is null or q.topic_id = p_topic) and (p_pool is null or q.pool = p_pool)
      and (p_search is null or p_search = '' or q.body ilike '%' || p_search || '%')
    order by q.created_at desc, q.id limit least(p_limit, 200) offset greatest(p_offset, 0)) x);
end $$;

create or replace function public.admin_save_question(p_id uuid, p_topic uuid, p_body text, p_options jsonb, p_correct int, p_explanation text, p_pool text, p_active boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare qid uuid;
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  if p_correct is null or p_correct not between 0 and 3 then raise exception 'Përgjigja e saktë duhet të jetë 0-3'; end if;
  if p_id is null then
    insert into public.questions (topic_id, body, options, pool, active) values (p_topic, trim(p_body), p_options, p_pool, coalesce(p_active, true)) returning id into qid;
  else
    update public.questions set topic_id = p_topic, body = trim(p_body), options = p_options, pool = p_pool, active = coalesce(p_active, true) where id = p_id returning id into qid;
    if qid is null then raise exception 'Pyetja nuk u gjet'; end if;
  end if;
  insert into public.question_keys (question_id, correct_index, explanation) values (qid, p_correct, coalesce(p_explanation, ''))
  on conflict (question_id) do update set correct_index = excluded.correct_index, explanation = excluded.explanation;
  return qid;
end $$;

create or replace function public.admin_delete_question(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  if exists (select 1 from public.attempts where p_id = any(question_ids)) then
    update public.questions set active = false where id = p_id;   -- ruaj historikun
  else
    delete from public.questions where id = p_id;
  end if;
end $$;

create or replace function public.admin_list_attempts(p_mode text default 'official', p_flagged_only boolean default false, p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select a.id, p.full_name, p.email, a.mode, a.started_at, a.submitted_at, a.status, a.percent, a.passed, a.integrity_flags, s.title as session_title,
           extract(epoch from (a.submitted_at - a.started_at))::int as duration_seconds
    from public.attempts a join public.profiles p on p.id = a.user_id left join public.exam_sessions s on s.id = a.session_id
    where (p_mode is null or a.mode = p_mode) and (not p_flagged_only or a.integrity_flags >= 3)
    order by a.started_at desc limit least(p_limit, 200) offset greatest(p_offset, 0)) x);
end $$;

create or replace function public.admin_session_registrations(p_session uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select p.full_name, p.email, p.personal_number, p.municipality, r.status, r.created_at
    from public.registrations r join public.profiles p on p.id = r.user_id where r.session_id = p_session order by p.full_name) x);
end $$;

create or replace function public.admin_list_certificates(p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select c.id, c.code, c.issued_at, c.revoked, c.revoked_reason, p.full_name, p.email
    from public.certificates c join public.profiles p on p.id = c.user_id order by c.issued_at desc limit least(p_limit, 500)) x);
end $$;

create or replace function public.admin_revoke_certificate(p_cert uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  update public.certificates set revoked = true, revoked_reason = left(coalesce(p_reason, ''), 300) where id = p_cert;
end $$;

-- ---------- TË DREJTAT E EKZEKUTIMIT ----------
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.is_admin(), public.is_super_admin(),
  public.update_my_profile(text,text,text,text,text), public.complete_password_change(),
  public.start_attempt(text,uuid), public.get_active_attempt(), public.save_answer(uuid,uuid,int),
  public.log_integrity_event(uuid,text), public.submit_attempt(uuid), public.get_my_result(uuid),
  public.register_for_session(uuid), public.cancel_registration(uuid),
  public.admin_stats(), public.admin_list_users(text,text,int,int), public.admin_set_user_active(uuid,boolean),
  public.admin_set_role(uuid,text), public.admin_list_questions(uuid,text,text,int,int),
  public.admin_save_question(uuid,uuid,text,jsonb,int,text,text,boolean), public.admin_delete_question(uuid),
  public.admin_list_attempts(text,boolean,int,int), public.admin_session_registrations(uuid),
  public.admin_list_certificates(int), public.admin_revoke_certificate(uuid,text),
  public.admin_verify_user(uuid,text,text), public.set_diploma_path(text)
  to authenticated;
-- verifikimi publik
grant execute on function public.verify_certificate(text) to anon, authenticated;
-- funksionet interne (_audit, _grade_attempt, _attempt_payload, _attempt_result, audit_trigger, handle_new_user) nuk i ekzekuton asnjë klient
