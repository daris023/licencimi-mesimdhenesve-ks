-- =====================================================================
-- 07: Foto te pyetjet
--  * Fotot ruhen private. Kandidati e sheh foton vetëm kur e ka atë pyetje përpara:
--    në provimin zyrtar vetëm pyetjen aktuale, në ushtrim pyetjet e përpjekjes së vet.
-- =====================================================================

alter table public.questions add column if not exists image_path text check (length(image_path) <= 200);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('question-images', 'question-images', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create or replace function public.can_see_question_image(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.attempts a
      join public.questions q on q.image_path = p_path and q.id = any(a.question_ids)
     where a.user_id = auth.uid()
       and (a.mode = 'practice'
            or (a.status = 'in_progress' and now() <= a.deadline_at
                and q.id = a.question_ids[a.current_index + 1]
                and coalesce(a.client_session, '') = coalesce(auth.jwt() ->> 'session_id', ''))))
$$;
revoke execute on function public.can_see_question_image(text) from public, anon;
grant execute on function public.can_see_question_image(text) to authenticated;

create policy questionimages_read on storage.objects for select to authenticated
  using (bucket_id = 'question-images' and public.can_see_question_image(name));
create policy questionimages_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'question-images' and public.is_admin());
create policy questionimages_delete on storage.objects for delete to authenticated
  using (bucket_id = 'question-images' and public.is_admin());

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
        'id', q.id, 'topic', t.name, 'body', q.body, 'image', q.image_path,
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
      'id', q.id, 'body', q.body, 'image', q.image_path,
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

create or replace function public.admin_list_questions(p_topic uuid default null, p_pool text default null, p_search text default null, p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  return (select jsonb_build_object('total', (select count(*) from public.questions q2 where (p_topic is null or q2.topic_id = p_topic) and (p_pool is null or q2.pool = p_pool)
              and (p_search is null or p_search = '' or q2.body ilike '%' || p_search || '%')),
    'rows', coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb)) from (
    select q.id, q.topic_id, t.name as topic, q.body, q.image_path, q.options, q.pool, q.active, k.correct_index, k.explanation,
           q.exposure_count, q.answered_count, q.correct_count
    from public.questions q join public.topics t on t.id = q.topic_id left join public.question_keys k on k.question_id = q.id
    where (p_topic is null or q.topic_id = p_topic) and (p_pool is null or q.pool = p_pool)
      and (p_search is null or p_search = '' or q.body ilike '%' || p_search || '%')
    order by q.created_at desc, q.id limit least(p_limit, 200) offset greatest(p_offset, 0)) x);
end $$;

drop function public.admin_save_question(uuid,uuid,text,jsonb,int,text,text,boolean);
create function public.admin_save_question(p_id uuid, p_topic uuid, p_body text, p_options jsonb, p_correct int, p_explanation text, p_pool text, p_active boolean, p_image text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare qid uuid; img text := nullif(trim(coalesce(p_image, '')), '');
begin
  if not public.is_admin() then raise exception 'Nuk keni leje'; end if;
  if p_correct is null or p_correct not between 0 and 3 then raise exception 'Përgjigja e saktë duhet të jetë 0-3'; end if;
  if p_id is null then
    insert into public.questions (topic_id, body, options, pool, active, image_path) values (p_topic, trim(p_body), p_options, p_pool, coalesce(p_active, true), img) returning id into qid;
  else
    update public.questions set topic_id = p_topic, body = trim(p_body), options = p_options, pool = p_pool, active = coalesce(p_active, true), image_path = img where id = p_id returning id into qid;
    if qid is null then raise exception 'Pyetja nuk u gjet'; end if;
  end if;
  insert into public.question_keys (question_id, correct_index, explanation) values (qid, p_correct, coalesce(p_explanation, ''))
  on conflict (question_id) do update set correct_index = excluded.correct_index, explanation = excluded.explanation;
  return qid;
end $$;
revoke execute on function public.admin_save_question(uuid,uuid,text,jsonb,int,text,text,boolean,text) from public, anon;
grant execute on function public.admin_save_question(uuid,uuid,text,jsonb,int,text,text,boolean,text) to authenticated;
