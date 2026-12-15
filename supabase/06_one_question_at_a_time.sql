-- =====================================================================
-- 06: Një pyetje në herë (stil mësimi) dhe kohë për çdo pyetje
--  * Në provimin zyrtar serveri dërgon vetëm pyetjen aktuale; kthimi mbrapa s'ekziston.
--  * Çdo pyetje ka kohën e vet; kur skadon, serveri kalon te tjetra edhe nëse faqja mbyllet.
--  * Në ushtrim, përgjigjja kontrollohet menjëherë.
-- =====================================================================

alter table public.exam_config
  add column if not exists seconds_per_question int not null default 90 check (seconds_per_question = 0 or seconds_per_question between 15 and 600);

alter table public.attempts
  add column if not exists current_index int not null default 0,
  add column if not exists question_started_at timestamptz;

-- Kalon pyetjet të cilave u ka skaduar koha; nëse s'mbetet asnjë, e vlerëson provimin.
create or replace function public._advance_expired(p_attempt uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.attempts%rowtype; secs int; skip int;
begin
  select * into a from public.attempts where id = p_attempt for update;
  if not found or a.mode <> 'official' or a.status <> 'in_progress' then return; end if;
  if a.question_started_at is null then
    update public.attempts set question_started_at = clock_timestamp() where id = p_attempt;
    return;
  end if;
  select seconds_per_question into secs from public.exam_config where id = 1;
  if secs = 0 then return; end if;
  skip := floor(extract(epoch from (clock_timestamp() - a.question_started_at)) / (secs + 3))::int;
  if skip < 1 then return; end if;
  update public.attempts set current_index = current_index + skip,
         question_started_at = question_started_at + make_interval(secs => skip * (secs + 3))
   where id = p_attempt;
  if a.current_index + skip >= cardinality(a.question_ids) then perform public._grade_attempt(p_attempt); end if;
end $$;

create or replace function public._attempt_payload(p_attempt uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'attempt_id', a.id, 'mode', a.mode, 'status', a.status, 'deadline_at', a.deadline_at, 'server_now', clock_timestamp(),
    'strikes', a.strikes, 'max_violations', c.max_violations,
    'subject', (select s.subject from public.exam_sessions s where s.id = a.session_id),
    'total', cardinality(a.question_ids),
    'index', case when a.mode = 'official' then a.current_index else 0 end,
    'question_deadline', case when a.mode = 'official' and c.seconds_per_question > 0
                              then a.question_started_at + make_interval(secs => c.seconds_per_question) end,
    'answers', case when a.mode = 'official'
                    then coalesce((select jsonb_object_agg(k, v) from jsonb_each(a.answers) as e(k, v)
                                    where k = (a.question_ids[a.current_index + 1])::text), '{}'::jsonb)
                    else a.answers end,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'topic', t.name, 'body', q.body,
        'options', (select jsonb_agg(q.options -> (o.v)::int order by o.ord)
                    from jsonb_array_elements_text(a.option_orders -> (q.id::text)) with ordinality as o(v, ord))
      ) order by u.ord)
      from unnest(a.question_ids) with ordinality as u(id, ord)
      join public.questions q on q.id = u.id
      join public.topics t on t.id = q.topic_id
      where a.mode = 'practice' or u.ord = a.current_index + 1
    ), '[]'::jsonb))
  from public.attempts a cross join public.exam_config c where a.id = p_attempt and c.id = 1
$$;

create or replace function public.start_attempt(p_mode text, p_session uuid default null, p_code text default null) returns jsonb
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
      perform public._advance_expired(ex.id);
      if exists (select 1 from public.attempts where id = ex.id and status = 'in_progress') then return public._attempt_payload(ex.id); end if;
    else
      perform public._grade_attempt(ex.id);
    end if;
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

  insert into public.attempts (user_id, mode, session_id, deadline_at, question_ids, option_orders, client_session, question_started_at)
  values (uid, p_mode, case when p_mode = 'official' then p_session end, now() + make_interval(mins => mins), ids, ord,
          case when p_mode = 'official' then coalesce(auth.jwt() ->> 'session_id', '') end, clock_timestamp())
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
  perform public._advance_expired(ex.id);
  if not exists (select 1 from public.attempts where id = ex.id and status = 'in_progress') then return null; end if;
  return public._attempt_payload(ex.id);
end $$;

create or replace function public.save_answer(p_attempt uuid, p_question uuid, p_choice int) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.attempts%rowtype; secs int;
begin
  select * into a from public.attempts where id = p_attempt and user_id = auth.uid() for update;
  if not found then raise exception 'Përpjekja nuk u gjet'; end if;
  if a.status <> 'in_progress' or now() > a.deadline_at + interval '3 seconds' then raise exception 'Koha ka mbaruar'; end if;
  if not public._same_device(a.id) then raise exception 'Provimi është hapur në një pajisje tjetër'; end if;
  if not (p_question = any(a.question_ids)) then raise exception 'Pyetje e pavlefshme'; end if;
  if a.mode = 'official' then
    select seconds_per_question into secs from public.exam_config where id = 1;
    if p_question is distinct from a.question_ids[a.current_index + 1]
       or (secs > 0 and clock_timestamp() > a.question_started_at + make_interval(secs => secs + 3)) then
      raise exception 'Koha për këtë pyetje ka mbaruar'; end if;
  end if;
  if p_choice is not null and (p_choice < 0 or p_choice > 3) then raise exception 'Zgjedhje e pavlefshme'; end if;
  update public.attempts set answers = case when p_choice is null then answers - (p_question::text)
                                            else answers || jsonb_build_object(p_question::text, p_choice) end
   where id = p_attempt;
end $$;

-- Kalo te pyetja tjetër. p_index mbron nga klikimi i dyfishtë. Pas së fundit, provimi vlerësohet.
create or replace function public.next_question(p_attempt uuid, p_index int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.attempts%rowtype;
begin
  select * into a from public.attempts where id = p_attempt and user_id = auth.uid() and mode = 'official';
  if not found then raise exception 'Përpjekja nuk u gjet'; end if;
  if a.status = 'in_progress' then
    if now() > a.deadline_at then
      perform public._grade_attempt(a.id);
    else
      if not public._same_device(a.id) then raise exception 'Provimi është hapur në një pajisje tjetër'; end if;
      perform public._advance_expired(a.id);
      select * into a from public.attempts where id = p_attempt for update;
      if a.status = 'in_progress' and a.current_index = p_index then
        update public.attempts set current_index = current_index + 1, question_started_at = clock_timestamp() where id = a.id;
        if a.current_index + 1 >= cardinality(a.question_ids) then perform public._grade_attempt(a.id); end if;
      end if;
    end if;
  end if;
  return public._attempt_payload(p_attempt);
end $$;

-- Vetëm ushtrim: trego menjëherë a është e saktë përgjigjja e ruajtur.
create or replace function public.check_answer(p_attempt uuid, p_question uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.attempts%rowtype; k public.question_keys%rowtype;
begin
  select * into a from public.attempts where id = p_attempt and user_id = auth.uid() and mode = 'practice' and status = 'in_progress';
  if not found then raise exception 'Kontrolli lejohet vetëm në ushtrim'; end if;
  if not (p_question = any(a.question_ids)) or not (a.answers ? p_question::text) then raise exception 'Zgjidhni një përgjigje'; end if;
  select * into k from public.question_keys where question_id = p_question;
  return jsonb_build_object(
    'correct', (select (o.ord - 1)::int from jsonb_array_elements_text(a.option_orders -> (p_question::text)) with ordinality as o(v, ord) where o.v::int = k.correct_index),
    'explanation', k.explanation);
end $$;

revoke execute on function public._advance_expired(uuid), public.next_question(uuid,int), public.check_answer(uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.next_question(uuid,int), public.check_answer(uuid,uuid) to authenticated;
