-- =====================================================================
-- 05: Tema e provimit (në certifikatë) dhe masat kundër kopjimit
--  * Sesioni ka temën e provimit, temat e pyetjeve, numrin e pyetjeve dhe kodin e sallës.
--  * Provimi zyrtar lidhet me një pajisje (hyrje). Ndërrimin e lejon vetëm administratori.
--  * Dalja nga dritarja numërohet në server; pas kufirit provimi mbyllet si i pakaluar.
-- =====================================================================

alter table public.exam_sessions
  add column if not exists subject text not null default '' check (length(subject) <= 160),
  add column if not exists topic_ids uuid[] not null default '{}',
  add column if not exists question_count int check (question_count between 5 and 200),
  add column if not exists requires_code boolean not null default false;

alter table public.exam_config
  add column if not exists max_violations int not null default 3 check (max_violations between 0 and 20);

alter table public.attempts
  add column if not exists client_session text,
  add column if not exists strikes int not null default 0,
  add column if not exists last_strike_at timestamptz,
  add column if not exists terminated boolean not null default false;

alter table public.certificates add column if not exists subject text not null default '';

-- Kodi i sallës mbahet veçmas: sesionet i lexojnë kandidatët, kodin vetëm administratorët.
create table public.session_codes (
  session_id uuid primary key references public.exam_sessions(id) on delete cascade,
  code text not null check (length(code) between 6 and 40)
);
alter table public.session_codes enable row level security;
create policy session_codes_admin on public.session_codes for select to authenticated using (public.is_admin());
revoke all on public.session_codes from anon;
revoke insert, update, delete, truncate on public.session_codes from authenticated;

create or replace function public.admin_set_session_code(p_session uuid, p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare c text := upper(trim(coalesce(p_code, '')));
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  if c = '' then
    delete from public.session_codes where session_id = p_session;
  else
    if length(c) < 6 then raise exception 'Kodi i sallës duhet të ketë së paku 6 karaktere'; end if;
    insert into public.session_codes (session_id, code) values (p_session, c)
    on conflict (session_id) do update set code = excluded.code;
  end if;
  update public.exam_sessions set requires_code = (c <> '') where id = p_session;
end $$;

-- Sesioni s'ruhet nëse temat e zgjedhura nuk kanë mjaft pyetje.
create or replace function public.check_session_bank() returns trigger
language plpgsql security definer set search_path = '' as $$
declare need int; have int;
begin
  if new.topic_ids = '{}' and new.question_count is null then return new; end if;
  select coalesce(new.question_count, exam_question_count) into need from public.exam_config where id = 1;
  select count(*) into have from public.questions q join public.question_keys k on k.question_id = q.id
   where q.active and q.pool = 'exam' and (new.topic_ids = '{}' or q.topic_id = any(new.topic_ids));
  if have < need then
    raise exception 'Temat e zgjedhura kanë vetëm % pyetje provimi, ndërsa duhen %. Shtoni pyetje ose zvogëloni numrin.', have, need;
  end if;
  return new;
end $$;
create trigger check_session_bank before insert or update of topic_ids, question_count on public.exam_sessions
  for each row execute function public.check_session_bank();

-- A është kjo pajisja (hyrja) ku nisi provimi zyrtar? Nëse s'është lidhur ende, lidhet tani.
create or replace function public._same_device(p_attempt uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare a public.attempts%rowtype; sid text := coalesce(auth.jwt() ->> 'session_id', '');
begin
  select * into a from public.attempts where id = p_attempt;
  if a.mode <> 'official' then return true; end if;
  if a.client_session is null then
    update public.attempts set client_session = sid where id = p_attempt and client_session is null;
    return true;
  end if;
  return a.client_session = sid;
end $$;

create or replace function public._attempt_payload(p_attempt uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'attempt_id', a.id, 'mode', a.mode, 'deadline_at', a.deadline_at, 'server_now', now(), 'answers', a.answers,
    'strikes', a.strikes, 'max_violations', (select max_violations from public.exam_config where id = 1),
    'subject', (select s.subject from public.exam_sessions s where s.id = a.session_id),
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
  pass := pct >= cfg.pass_percent and not a.terminated;
  new_status := case when now() > a.deadline_at + interval '5 seconds' then 'expired' else 'submitted' end;

  update public.attempts
     set status = new_status, submitted_at = now(), score = sc, total = tot, percent = pct, passed = pass, topic_breakdown = bd
   where id = p_attempt;

  if a.mode = 'official' then
    if pass then
      code := 'KS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
      insert into public.certificates (user_id, attempt_id, code, subject)
      values (a.user_id, a.id, code, coalesce((select s.subject from public.exam_sessions s where s.id = a.session_id), ''))
      on conflict (attempt_id) do nothing;
    end if;
    insert into public.audit_log (actor_id, action, target, meta)
    values (a.user_id, 'OFFICIAL_EXAM_GRADED', a.id::text, jsonb_build_object('percent', pct, 'passed', pass, 'status', new_status, 'integrity_flags', a.integrity_flags, 'terminated', a.terminated));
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
                            'topics', bd, 'certificate_code', ccode, 'submitted_at', a.submitted_at, 'terminated', a.terminated,
                            'subject', (select s.subject from public.exam_sessions s where s.id = a.session_id));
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

drop function public.start_attempt(text, uuid);
create function public.start_attempt(p_mode text, p_session uuid default null, p_code text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); me public.profiles%rowtype; cfg public.exam_config%rowtype; s public.exam_sessions%rowtype;
  ex public.attempts%rowtype; n int; mins int; ids uuid[]; ord jsonb; new_id uuid; last_at timestamptz; topics uuid[] := '{}';
begin
  if uid is null then raise exception 'Nuk jeni i kyçur'; end if;
  select * into me from public.profiles where id = uid and is_active;
  if not found then raise exception 'Llogaria nuk është aktive'; end if;
  if p_mode not in ('practice','official') then raise exception 'Mënyrë e pavlefshme'; end if;
  select * into cfg from public.exam_config where id = 1;

  -- vazhdo përpjekjen ekzistuese nëse ka kohë
  select * into ex from public.attempts where user_id = uid and status = 'in_progress';
  if found then
    if now() <= ex.deadline_at then
      if not public._same_device(ex.id) then
        raise exception 'Provimi është hapur në një pajisje tjetër. Kërkoni nga mbikëqyrësi ta lejojë këtë pajisje.'; end if;
      return public._attempt_payload(ex.id);
    end if;
    perform public._grade_attempt(ex.id);
  end if;

  if p_mode = 'official' then
    if me.role <> 'teacher' then raise exception 'Vetëm kandidatët mund të japin provimin zyrtar'; end if;
    select * into s from public.exam_sessions where id = p_session;
    if not found or not s.is_open then raise exception 'Sesioni nuk është i hapur'; end if;
    if now() < s.starts_at or now() > s.ends_at then raise exception 'Sesioni nuk është aktiv tani'; end if;
    if not exists (select 1 from public.registrations where session_id = s.id and user_id = uid and status = 'registered') then
      raise exception 'Nuk jeni i regjistruar në këtë sesion'; end if;
    if s.requires_code and not exists (select 1 from public.session_codes where session_id = s.id and code = upper(trim(coalesce(p_code, '')))) then
      raise exception 'Kodi i sallës nuk është i saktë'; end if;
    if exists (select 1 from public.attempts where user_id = uid and mode = 'official' and passed) then
      raise exception 'E keni kaluar tashmë provimin'; end if;
    select count(*), max(submitted_at) into n, last_at from public.attempts where user_id = uid and mode = 'official' and status <> 'in_progress';
    if n >= cfg.max_official_attempts then raise exception 'Keni arritur numrin maksimal të përpjekjeve'; end if;
    if last_at is not null and last_at + make_interval(days => cfg.retake_wait_days) > now() then
      raise exception 'Duhet të prisni deri më % para përpjekjes së radhës', to_char(last_at + make_interval(days => cfg.retake_wait_days), 'DD.MM.YYYY'); end if;
    n := coalesce(s.question_count, cfg.exam_question_count); mins := cfg.exam_minutes; topics := s.topic_ids;
  else
    n := cfg.practice_question_count; mins := cfg.practice_minutes;
  end if;

  select array_agg(id) into ids from (
    select q.id from public.questions q join public.question_keys k on k.question_id = q.id
    where q.active and q.pool = case when p_mode = 'official' then 'exam' else 'practice' end
      and (topics = '{}' or q.topic_id = any(topics))
    -- kontroll i shfaqjes: pyetjet më pak të përdorura kanë përparësi, me rastësi të fortë
    order by (q.exposure_count + random() * 25) limit n) x;
  if ids is null or array_length(ids, 1) = 0 then raise exception 'Nuk ka pyetje të disponueshme'; end if;
  -- renditja e pyetjeve përzihet përsëri (jo sipas ekspozimit)
  select array_agg(i order by random()) into ids from unnest(ids) as i;
  if p_mode = 'official' then update public.questions set exposure_count = exposure_count + 1 where id = any(ids); end if;

  select jsonb_object_agg(q.id::text, (select jsonb_agg(i order by random()) from generate_series(0, 3) as i))
    into ord from public.questions q where q.id = any(ids);

  insert into public.attempts (user_id, mode, session_id, deadline_at, question_ids, option_orders, client_session)
  values (uid, p_mode, case when p_mode = 'official' then p_session end, now() + make_interval(mins => mins), ids, ord,
          case when p_mode = 'official' then coalesce(auth.jwt() ->> 'session_id', '') end)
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
  if not public._same_device(ex.id) then return null; end if;
  return public._attempt_payload(ex.id);
end $$;

create or replace function public.save_answer(p_attempt uuid, p_question uuid, p_choice int) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.attempts%rowtype;
begin
  select * into a from public.attempts where id = p_attempt and user_id = auth.uid() for update;
  if not found then raise exception 'Përpjekja nuk u gjet'; end if;
  if a.status <> 'in_progress' or now() > a.deadline_at + interval '3 seconds' then raise exception 'Koha ka mbaruar'; end if;
  if not public._same_device(a.id) then raise exception 'Provimi është hapur në një pajisje tjetër'; end if;
  if not (p_question = any(a.question_ids)) then raise exception 'Pyetje e pavlefshme'; end if;
  if p_choice is not null and (p_choice < 0 or p_choice > 3) then raise exception 'Zgjedhje e pavlefshme'; end if;
  update public.attempts set answers = case when p_choice is null then answers - (p_question::text)
                                            else answers || jsonb_build_object(p_question::text, p_choice) end
   where id = p_attempt;
end $$;

create or replace function public.submit_attempt(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.attempts%rowtype;
begin
  select * into a from public.attempts where id = p_attempt and user_id = auth.uid();
  if not found then raise exception 'Përpjekja nuk u gjet'; end if;
  if a.status = 'in_progress' and now() <= a.deadline_at and not public._same_device(a.id) then
    raise exception 'Provimi është hapur në një pajisje tjetër'; end if;
  perform public._grade_attempt(p_attempt);
  return public._attempt_result(p_attempt);
end $$;

drop function public.log_integrity_event(uuid, text);
create function public.log_integrity_event(p_attempt uuid, p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.attempts%rowtype; lim int; counts boolean; stop boolean;
begin
  select * into a from public.attempts where id = p_attempt and user_id = auth.uid() and status = 'in_progress' for update;
  if not found then return null; end if;
  if p_kind not in ('blur','visibility_hidden','copy','paste','contextmenu','fullscreen_exit','print') then return null; end if;
  select max_violations into lim from public.exam_config where id = 1;
  -- një veprim i kandidatit (p.sh. ndërrimi i dritares) jep disa ngjarje njëherësh: numërohet një herë
  counts := a.mode = 'official' and p_kind in ('blur','visibility_hidden','fullscreen_exit')
            and (a.last_strike_at is null or clock_timestamp() - a.last_strike_at > interval '3 seconds');
  if counts then a.strikes := a.strikes + 1; end if;
  stop := counts and lim > 0 and a.strikes >= lim;

  insert into public.attempt_events (attempt_id, user_id, kind) values (p_attempt, auth.uid(), p_kind);
  update public.attempts set integrity_flags = integrity_flags + 1, strikes = a.strikes,
         last_strike_at = case when counts then clock_timestamp() else last_strike_at end,
         terminated = terminated or stop
   where id = p_attempt;
  if stop then
    perform public._grade_attempt(p_attempt);
    perform public._audit('OFFICIAL_EXAM_TERMINATED', p_attempt::text, jsonb_build_object('strikes', a.strikes));
  end if;
  return jsonb_build_object('strikes', a.strikes, 'max', lim, 'terminated', stop);
end $$;

-- Administratori (mbikëqyrësi) lejon vazhdimin në pajisje tjetër, p.sh. kur prishet kompjuteri.
create or replace function public.admin_release_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  update public.attempts set client_session = null where id = p_attempt and status = 'in_progress';
  if not found then raise exception 'Provimi nuk është në vazhdim'; end if;
  perform public._audit('EXAM_DEVICE_RELEASED', p_attempt::text);
end $$;

create or replace function public.admin_list_attempts(p_mode text default 'official', p_flagged_only boolean default false, p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select a.id, p.full_name, p.email, a.mode, a.started_at, a.submitted_at, a.status, a.percent, a.passed, a.integrity_flags, a.terminated, s.title as session_title,
           extract(epoch from (a.submitted_at - a.started_at))::int as duration_seconds
    from public.attempts a join public.profiles p on p.id = a.user_id left join public.exam_sessions s on s.id = a.session_id
    where (p_mode is null or a.mode = p_mode) and (not p_flagged_only or a.integrity_flags >= 3 or a.terminated)
    order by a.started_at desc limit least(p_limit, 200) offset greatest(p_offset, 0)) x);
end $$;

create or replace function public.verify_certificate(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.certificates%rowtype; p public.profiles%rowtype; nm text; parts text[];
begin
  select * into c from public.certificates where code = upper(trim(p_code));
  if not found then return jsonb_build_object('valid', false); end if;
  select * into p from public.profiles where id = c.user_id;
  parts := regexp_split_to_array(trim(p.full_name), '\s+');
  nm := parts[1] || case when array_length(parts, 1) > 1 then ' ' || left(parts[array_length(parts, 1)], 1) || '.' else '' end;
  return jsonb_build_object('valid', not c.revoked, 'revoked', c.revoked, 'holder', nm, 'issued_at', c.issued_at, 'subject', c.subject);
end $$;

-- ---------- TË DREJTAT E EKZEKUTIMIT ----------
revoke execute on function
  public.admin_set_session_code(uuid,text), public.check_session_bank(), public._same_device(uuid),
  public.start_attempt(text,uuid,text), public.log_integrity_event(uuid,text), public.admin_release_attempt(uuid)
  from public, anon, authenticated;
grant execute on function
  public.admin_set_session_code(uuid,text), public.start_attempt(text,uuid,text),
  public.log_integrity_event(uuid,text), public.admin_release_attempt(uuid)
  to authenticated;
