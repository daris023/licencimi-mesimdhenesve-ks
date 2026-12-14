/* Pjesa e kandidatit: ballina, mësimet, ushtrimi, provimi, rezultatet, certifikatat, profili, verifikimi publik. */
(function () {
  'use strict';
  const KS = window.KS; const { $, esc } = KS;
  const A = KS.actions;

  const JOURNEY = [
    'Regjistrimi në platformë', 'Plotësimi i profilit dhe ngarkimi i diplomës', 'Verifikimi i dosjes nga institucioni', 'Përgatitja (mësime dhe ushtrime)',
    'Regjistrimi në sesionin e provimit', 'Provimi Shtetëror', 'Licenca e përkohshme', 'Viti i praktikës me mentor', 'Licenca e karrierës', 'Rilicencimi',
  ];

  async function getAll() {
    const [cfg, sessions, regs, attempts, certs, active] = await Promise.all([
      KS.q(KS.sb.from('exam_config').select('*').eq('id', 1).single()),
      KS.q(KS.sb.from('exam_sessions').select('*').order('starts_at')),
      KS.q(KS.sb.from('registrations').select('*').eq('user_id', KS.me.id)),
      KS.q(KS.sb.from('attempts').select('id,mode,status,started_at,submitted_at,percent,passed,session_id').eq('user_id', KS.me.id).order('started_at', { ascending: false })),
      KS.q(KS.sb.from('certificates').select('*').eq('user_id', KS.me.id).order('issued_at', { ascending: false })),
      KS.rpc('get_active_attempt'),
    ]);
    return { cfg, sessions, regs, attempts, certs, active };
  }

  /* ---------- BALLINA ---------- */
  KS.route('/', async () => {
    const [d, lessons, prog] = await Promise.all([
      getAll(),
      KS.q(KS.sb.from('lessons').select('id').eq('published', true)),
      KS.q(KS.sb.from('lesson_progress').select('lesson_id').eq('user_id', KS.me.id)),
    ]);
    const me = KS.me; const pct = lessons.length ? Math.round((prog.length / lessons.length) * 100) : 0;
    const official = d.attempts.filter((a) => a.mode === 'official' && a.status !== 'in_progress');
    const passedOfficial = official.some((a) => a.passed);
    const registered = d.regs.some((r) => r.status === 'registered');
    const profileOk = me.full_name && me.personal_number && me.municipality;
    let cur = 0;
    if (me) cur = 1;
    if (profileOk && me.diploma_path) cur = 2;
    if (me.verification_status === 'verified') cur = 3;
    if (me.verification_status === 'verified' && pct >= 50) cur = 4;
    if (registered) cur = 5;
    if (passedOfficial) cur = 6;
    const bestPractice = d.attempts.filter((a) => a.mode === 'practice' && a.percent != null).reduce((b, a) => Math.max(b, Number(a.percent)), 0);
    const vs = { pending: ['y', 'Në pritje të verifikimit'], verified: ['g', 'I verifikuar'], rejected: ['r', 'I refuzuar'] }[me.verification_status];
    KS.setView(`<h1>Mirësevjen, ${esc(me.full_name || me.email)}</h1><p class="sub">Rruga juaj drejt licencës së mësimdhënësit.</p>
    ${d.active ? `<div class="warn"><b>Keni një provim në vazhdim.</b> <a class="btn sm" href="#/take" style="margin-left:10px">Vazhdo provimin</a></div>` : ''}
    ${!profileOk || !me.diploma_path ? `<div class="warn">Plotësoni profilin (emri, numri personal, komuna) dhe ngarkoni diplomën që të verifikohet dosja juaj. <a href="#/profile">Te profili →</a></div>` : ''}
    <div class="grid g3" style="margin-bottom:16px">
      <div class="card tint1"><div class="stat">${pct}%<small>Materiali i studiuar (${prog.length}/${lessons.length})</small></div></div>
      <div class="card tint2"><div class="stat">${Math.round(bestPractice)}%<small>Rezultati më i mirë në ushtrim</small></div></div>
      <div class="card tint3"><div class="stat"><span class="tag ${vs[0]}">${vs[1]}</span><small style="margin-top:8px">Statusi i dosjes</small></div></div></div>
    <div class="grid g2"><div class="card"><h2>Rruga juaj</h2><div class="steps">${JOURNEY.map((t, i) => `<div class="step ${i < cur ? 'done' : i === cur ? 'cur' : ''}"><div class="dot">${i < cur ? '✓' : i + 1}</div><div><div class="t">${t}</div></div></div>`).join('')}</div></div>
    <div class="grid" style="align-content:start">
      <div class="card"><h2>Hapi tjetër</h2>${nextStep(me, pct, registered, passedOfficial, d)}</div>
      <div class="card"><h2>Rregullat e provimit</h2><p class="note">• ${d.cfg.exam_question_count} pyetje, ${d.cfg.exam_minutes} minuta.<br>• Kalimi: ${d.cfg.pass_percent}%.<br>• Pyetjet dhe renditja e përgjigjeve janë unike për çdo kandidat.<br>• Maksimumi ${d.cfg.max_official_attempts} përpjekje, me pritje ${d.cfg.retake_wait_days} ditë mes tyre.<br>• Dalja nga dritarja, kopjimi dhe ngjitja regjistrohen.</p></div></div></div>`);
  });
  function nextStep(me, pct, registered, passed, d) {
    if (passed) return `<p>Urime! Keni kaluar provimin shtetëror.</p><a class="btn" href="#/certs">Shiko certifikatën</a>`;
    if (!me.full_name || !me.personal_number || !me.diploma_path) return `<p>Plotësoni profilin dhe ngarkoni diplomën.</p><a class="btn" href="#/profile">Te profili</a>`;
    if (me.verification_status === 'rejected') return `<p>Dosja u refuzua: ${esc(me.verification_note || 'kontaktoni institucionin')}. Ngarkoni dokumentin e saktë.</p><a class="btn" href="#/profile">Te profili</a>`;
    if (me.verification_status === 'pending') return `<p>Dosja po shqyrtohet. Ndërkohë studioni materialet.</p><a class="btn" href="#/lessons">Hap mësimet</a>`;
    if (!registered) return `<p>Dosja juaj është verifikuar. Regjistrohuni në një sesion provimi.</p><a class="btn" href="#/exam">Sesionet e provimit</a>`;
    return `<p>Jeni të regjistruar. Provimi hapet në datën e sesionit.</p><a class="btn" href="#/exam">Shiko sesionin</a>`;
  }

  /* ---------- MËSIMET ---------- */
  KS.route('/lessons', async () => {
    const [topics, lessons, prog] = await Promise.all([
      KS.q(KS.sb.from('topics').select('*').order('sort_order')),
      KS.q(KS.sb.from('lessons').select('id,topic_id,title,minutes,sort_order').eq('published', true).order('sort_order')),
      KS.q(KS.sb.from('lesson_progress').select('lesson_id').eq('user_id', KS.me.id)),
    ]);
    const done = new Set(prog.map((p) => p.lesson_id));
    let covers = {}; try { covers = await KS.signedUrls(topics.map((t) => t.image_path)); } catch (e) { /* fotot janë opsionale */ }
    KS.setView(`<h1>Biblioteka e Mësimit</h1><p class="sub">Materiali i studimit sipas temave të provimit.</p><div class="grid g2">
    ${topics.map((t) => { const ls = lessons.filter((l) => l.topic_id === t.id); if (!ls.length) return ''; const d = ls.filter((l) => done.has(l.id)).length;
      return `<div class="card">${t.image_path && covers[t.image_path] ? `<img src="${covers[t.image_path]}" alt="" style="width:100%;height:130px;object-fit:cover;border-radius:8px;margin-bottom:14px;display:block">` : ''}<div class="row"><h2 style="margin:0">${esc(t.name)}</h2><span class="sp"></span><span class="tag ${d === ls.length ? 'g' : ''}">${d}/${ls.length}</span></div>
      <div class="bar" style="margin:10px 0"><i style="width:${Math.round((d / ls.length) * 100)}%"></i></div>
      ${ls.map((l) => `<div class="lesson"><div class="chk ${done.has(l.id) ? 'on' : ''}">${done.has(l.id) ? '✓' : ''}</div><div><a href="#/lesson/${l.id}"><b>${esc(l.title)}</b></a><div class="note">${l.minutes} min</div></div></div>`).join('')}</div>`; }).join('')}</div>`);
  });
  KS.route('/lesson/:id', async ({ id }) => {
    const [l, prog, files] = await Promise.all([
      KS.q(KS.sb.from('lessons').select('*, topics(name)').eq('id', id).single()),
      KS.q(KS.sb.from('lesson_progress').select('lesson_id').eq('user_id', KS.me.id).eq('lesson_id', id)),
      KS.q(KS.sb.from('lesson_files').select('*').eq('lesson_id', id).order('created_at')),
    ]);
    const done = prog.length > 0;
    let urls = {}; try { urls = await KS.signedUrls(files.map((f) => f.path)); } catch (e) { /* skedarët janë opsionalë */ }
    const imgs = files.filter((f) => f.kind === 'image' && urls[f.path]);
    const pdfs = files.filter((f) => f.kind === 'pdf' && urls[f.path]);
    const media = (imgs.length ? `<div class="grid g2" style="margin-top:18px">${imgs.map((f) => `<a href="${urls[f.path]}" target="_blank" rel="noopener"><img src="${urls[f.path]}" alt="${esc(f.name)}" style="width:100%;border-radius:8px;border:1px solid var(--line);display:block"></a>`).join('')}</div>` : '')
      + (pdfs.length ? `<div style="margin-top:18px"><h3>Materiale për shkarkim</h3>${pdfs.map((f) => `<div class="row" style="padding:8px 0;border-top:1px solid var(--line)"><span style="font-size:22px">📄</span><b>${esc(f.name)}</b><span class="sp"></span><a class="btn sm" href="${urls[f.path]}" target="_blank" rel="noopener">Hap PDF</a></div>`).join('')}</div>` : '');
    KS.setView(`<p><a href="#/lessons">← Mësimet</a></p><h1>${esc(l.title)}</h1><p class="sub">${esc(l.topics?.name || '')} · ${l.minutes} min lexim</p>
    <div class="card"><div class="reading">${esc(l.body)}</div>${media}<div class="row" style="margin-top:16px"><button class="btn" data-act="lesson-toggle" data-id="${l.id}" data-done="${done ? 1 : 0}">${done ? '✓ E përfunduar (kliko për ta hequr)' : 'Shëno si të përfunduar'}</button></div></div>`);
  });
  A['lesson-toggle'] = async (el) => {
    const id = el.dataset.id;
    if (el.dataset.done === '1') await KS.q(KS.sb.from('lesson_progress').delete().eq('user_id', KS.me.id).eq('lesson_id', id));
    else await KS.q(KS.sb.from('lesson_progress').insert({ user_id: KS.me.id, lesson_id: id }));
    KS.render();
  };

  /* ---------- USHTRIM ---------- */
  KS.route('/practice', async () => {
    const d = await getAll();
    const hist = d.attempts.filter((a) => a.mode === 'practice' && a.status !== 'in_progress');
    KS.setView(`<h1>Provim ushtrimor</h1><p class="sub">Simulim i provimit, me shpjegim të përgjigjeve në fund. Pyetjet e ushtrimit janë të ndara nga ato të provimit zyrtar.</p>
    ${d.active ? `<div class="warn">Keni një provim në vazhdim. <a class="btn sm" href="#/take" style="margin-left:10px">Vazhdo</a></div>` : ''}
    <div class="card"><h2>Rregullat</h2><p>• ${d.cfg.practice_question_count} pyetje, ${d.cfg.practice_minutes} minuta<br>• Përgjigjet e sakta shfaqen pas dorëzimit<br>• Mund ta përsërisni sa herë të dëshironi</p><button class="btn" data-act="start-practice" ${d.active ? 'disabled' : ''}>Fillo ushtrimin</button></div>
    ${hist.length ? `<div class="card" style="margin-top:16px"><h2>Historiku</h2><div class="tablewrap"><table><tr><th>Data</th><th>Rezultati</th><th></th></tr>${hist.map((a) => `<tr><td>${KS.fmt(a.started_at)}</td><td>${Number(a.percent)}%</td><td><a href="#/result/${a.id}">Shiko</a></td></tr>`).join('')}</table></div></div>` : ''}`);
  });
  A['start-practice'] = async () => { KS.state.exam = await KS.rpc('start_attempt', { p_mode: 'practice' }); location.hash = '#/take'; };

  /* ---------- PROVIMI ZYRTAR ---------- */
  KS.route('/exam', async () => {
    const d = await getAll();
    const me = KS.me; const now = Date.now();
    const regMap = Object.fromEntries(d.regs.map((r) => [r.session_id, r.status]));
    const official = d.attempts.filter((a) => a.mode === 'official' && a.status !== 'in_progress');
    const passed = official.some((a) => a.passed);
    const left = d.cfg.max_official_attempts - official.length;
    const blocker = me.verification_status !== 'verified' ? 'Dosja juaj duhet të verifikohet nga institucioni para se të regjistroheni.' : null;
    const upcoming = d.sessions.filter((s) => s.is_open && new Date(s.ends_at).getTime() > now);
    KS.setView(`<h1>Provimi Shtetëror</h1><p class="sub">${d.cfg.exam_question_count} pyetje · ${d.cfg.exam_minutes} minuta · kalimi ${d.cfg.pass_percent}% · ${Math.max(left, 0)} përpjekje të mbetura</p>
    ${d.active ? `<div class="warn">Keni një provim në vazhdim. <a class="btn sm" href="#/take" style="margin-left:10px">Vazhdo provimin</a></div>` : ''}
    ${passed ? `<div class="okmsg">Keni kaluar provimin. <a href="#/certs">Shiko certifikatën</a></div>` : ''}
    ${blocker ? `<div class="warn">${blocker} <a href="#/profile">Te profili →</a></div>` : ''}
    <div class="grid g2">${upcoming.length ? upcoming.map((s) => {
      const st = regMap[s.id]; const reg = st === 'registered';
      const live = now >= new Date(s.starts_at).getTime() && now <= new Date(s.ends_at).getTime();
      return `<div class="card"><h2>${esc(s.title)}</h2><p>📍 ${esc(s.location || '—')}<br>🕒 ${KS.fmt(s.starts_at)} – ${KS.fmt(s.ends_at)}</p>
      <div class="row">${reg ? '<span class="tag g">Regjistruar</span>' : ''}${live && reg && !passed ? `<button class="btn" data-act="start-official" data-id="${s.id}" ${d.active ? 'disabled' : ''}>Fillo provimin</button>` : ''}
      ${!reg && !passed ? `<button class="btn" data-act="reg-session" data-id="${s.id}" ${blocker ? 'disabled' : ''}>Regjistrohu</button>` : ''}
      ${reg && !live ? `<button class="btn sec sm" data-act="cancel-session" data-id="${s.id}">Anulo</button>` : ''}</div></div>`;
    }).join('') : '<div class="card">Aktualisht nuk ka sesione të hapura. Do të njoftoheni kur të shpallen.</div>'}</div>
    ${official.length ? `<div class="card" style="margin-top:16px"><h2>Përpjekjet tuaja</h2><div class="tablewrap"><table><tr><th>Data</th><th>Rezultati</th><th>Statusi</th><th></th></tr>${official.map((a) => `<tr><td>${KS.fmt(a.started_at)}</td><td>${Number(a.percent)}%</td><td><span class="tag ${a.passed ? 'g' : 'r'}">${a.passed ? 'Kaloi' : 'Nuk kaloi'}</span></td><td><a href="#/result/${a.id}">Detaje</a></td></tr>`).join('')}</table></div></div>` : ''}`);
  });
  A['reg-session'] = async (el) => { await KS.rpc('register_for_session', { p_session: el.dataset.id }); KS.toast('U regjistruat me sukses.', 'good'); KS.render(); };
  A['cancel-session'] = async (el) => { if (!(await KS.confirm('Të anulohet regjistrimi?'))) return; await KS.rpc('cancel_registration', { p_session: el.dataset.id }); KS.render(); };
  A['start-official'] = async (el) => {
    if (!(await KS.confirm('Provimi fillon menjëherë dhe koha nuk ndalet. Dalja nga dritarja dhe kopjimi regjistrohen. Të vazhdohet?', 'Fillo provimin'))) return;
    KS.state.exam = await KS.rpc('start_attempt', { p_mode: 'official', p_session: el.dataset.id });
    try { await document.documentElement.requestFullscreen?.(); } catch (e) { /* opsionale */ }
    location.hash = '#/take';
  };

  /* ---------- ZHVILLIMI I PROVIMIT ---------- */
  let runner = null;
  function stopRunner() {
    if (!runner) return;
    clearInterval(runner.timer);
    document.removeEventListener('visibilitychange', runner.onVis); window.removeEventListener('blur', runner.onBlur);
    document.removeEventListener('copy', runner.onCopy); document.removeEventListener('cut', runner.onCopy); document.removeEventListener('paste', runner.onPaste);
    document.removeEventListener('contextmenu', runner.onCtx); document.removeEventListener('keydown', runner.onKey); document.removeEventListener('fullscreenchange', runner.onFs);
    window.removeEventListener('beforeunload', runner.onUnload); window.removeEventListener('beforeprint', runner.onPrint);
    const wm = $('#wm'); if (wm) wm.remove();
    document.body.classList.remove('inexam');
    runner = null;
  }
  KS.stopRunner = stopRunner;

  KS.route('/take', async () => {
    stopRunner();
    let ex = KS.state.exam; KS.state.exam = null;
    if (!ex) ex = await KS.rpc('get_active_attempt');
    if (!ex) { KS.setView('<div class="card"><h2>Nuk keni provim aktiv</h2><a class="btn" href="#/exam">Te provimi</a></div>'); return; }
    startRunner(ex);
  });

  function startRunner(ex) {
    const offset = new Date(ex.server_now).getTime() - Date.now();
    const deadline = new Date(ex.deadline_at).getTime();
    const R = runner = { ex, i: 0, answers: { ...(ex.answers || {}) }, flags: new Set(), pending: new Set(), submitting: false, offset, deadline, official: ex.mode === 'official' };
    const wmText = `${KS.me.full_name} · ${KS.me.email} · ${ex.attempt_id.slice(0, 8)}`;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='200'><text x='20' y='110' font-size='15' fill='rgba(45,42,92,0.10)' transform='rotate(-22 180 100)' font-family='sans-serif'>${esc(wmText)}</text></svg>`;
    document.body.classList.add('inexam');
    const wm = document.createElement('div'); wm.id = 'wm'; wm.className = 'wm'; wm.style.backgroundImage = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`; document.body.appendChild(wm);

    const log = (kind) => { if (R.official && !R.submitting) KS.sb.rpc('log_integrity_event', { p_attempt: ex.attempt_id, p_kind: kind }).then(() => {}, () => {}); };
    R.onVis = () => { if (document.hidden) log('visibility_hidden'); };
    R.onBlur = () => log('blur');
    R.onCopy = (e) => { e.preventDefault(); log('copy'); };
    R.onPaste = (e) => { e.preventDefault(); log('paste'); };
    R.onCtx = (e) => { e.preventDefault(); log('contextmenu'); };
    R.onKey = (e) => { const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'p', 's', 'u', 'a'].includes(k)) { e.preventDefault(); log(k === 'p' ? 'print' : 'copy'); } if (e.key === 'PrintScreen') { log('print'); } };
    R.onFs = () => { if (!document.fullscreenElement) log('fullscreen_exit'); };
    R.onUnload = (e) => { e.preventDefault(); e.returnValue = ''; };
    R.onPrint = () => log('print');
    document.addEventListener('visibilitychange', R.onVis); window.addEventListener('blur', R.onBlur);
    document.addEventListener('copy', R.onCopy); document.addEventListener('cut', R.onCopy); document.addEventListener('paste', R.onPaste);
    document.addEventListener('contextmenu', R.onCtx); document.addEventListener('keydown', R.onKey); document.addEventListener('fullscreenchange', R.onFs);
    window.addEventListener('beforeunload', R.onUnload); window.addEventListener('beforeprint', R.onPrint);

    R.timer = setInterval(() => { tick(); }, 1000);
    drawQuestion(); tick();
  }
  const remaining = () => Math.max(0, Math.floor((runner.deadline - (Date.now() + runner.offset)) / 1000));
  function tick() {
    if (!runner) return;
    const s = remaining(); const el = $('#tm');
    if (el) { el.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; el.classList.toggle('low', s < 300); }
    if (s <= 0 && !runner.submitting) submitRunner(true);
  }
  function drawQuestion() {
    const R = runner; if (!R) return;
    const qs = R.ex.questions; const q = qs[R.i]; const sel = R.answers[q.id];
    KS.setView(`<div class="noselect"><div class="row"><h1 style="margin:0">Pyetja ${R.i + 1} / ${qs.length}</h1><span class="tag b">${esc(q.topic)}</span><span class="sp"></span><div class="timer" id="tm">--:--</div></div>
    <div class="card" style="margin-top:14px"><h3 style="font-size:18px;line-height:1.5">${esc(q.body)}</h3>
    ${q.options.map((o, oi) => `<div class="opt ${sel === oi ? 'sel' : ''}" data-act="pick" data-i="${oi}">${'ABCD'[oi]}. ${esc(o)}</div>`).join('')}
    <div class="row" style="margin-top:14px"><button class="btn sec" data-act="q-nav" data-d="-1" ${R.i === 0 ? 'disabled' : ''}>← Mbrapa</button>
    <button class="btn sec" data-act="q-nav" data-d="1" ${R.i === qs.length - 1 ? 'disabled' : ''}>Para →</button>
    <button class="btn sec sm" data-act="q-flag">${R.flags.has(q.id) ? '⚑ Hiq shenjën' : '⚑ Shëno për rishikim'}</button>
    ${sel != null ? '<button class="btn sec sm" data-act="q-clear">Pastro përgjigjen</button>' : ''}<span class="sp"></span><button class="btn" data-act="q-submit">Dorëzo provimin</button></div></div>
    <div class="qnav">${qs.map((x, i) => `<b class="${R.answers[x.id] != null ? 'ans' : ''} ${i === R.i ? 'now' : ''} ${R.flags.has(x.id) ? 'flag' : ''}" data-act="q-go" data-i="${i}">${i + 1}</b>`).join('')}</div>
    <p class="note">Të përgjigjura: ${Object.keys(R.answers).length} / ${qs.length}. Përgjigjet ruhen automatikisht.</p></div>`);
    tick();
  }
  function saveAnswer(qid, choice) {
    const R = runner; const p = KS.sb.rpc('save_answer', { p_attempt: R.ex.attempt_id, p_question: qid, p_choice: choice }).then(({ error }) => {
      if (error) { KS.toast('Përgjigja nuk u ruajt: ' + KS.cleanErr(error), 'bad'); }
    }); R.pending.add(p); p.finally(() => R.pending.delete(p));
  }
  A.pick = (el) => { const R = runner; if (!R || R.submitting) return; const q = R.ex.questions[R.i]; const c = Number(el.dataset.i); R.answers[q.id] = c; saveAnswer(q.id, c); drawQuestion(); };
  A['q-clear'] = () => { const R = runner; const q = R.ex.questions[R.i]; delete R.answers[q.id]; saveAnswer(q.id, null); drawQuestion(); };
  A['q-nav'] = (el) => { const R = runner; R.i = Math.max(0, Math.min(R.ex.questions.length - 1, R.i + Number(el.dataset.d))); drawQuestion(); };
  A['q-go'] = (el) => { runner.i = Number(el.dataset.i); drawQuestion(); };
  A['q-flag'] = () => { const R = runner; const id = R.ex.questions[R.i].id; if (R.flags.has(id)) R.flags.delete(id); else R.flags.add(id); drawQuestion(); };
  A['q-submit'] = async () => {
    const R = runner; const un = R.ex.questions.length - Object.keys(R.answers).length;
    if (!(await KS.confirm(un > 0 ? `Keni ${un} pyetje pa përgjigje. Ta dorëzoni provimin?` : 'Ta dorëzoni provimin? Pas dorëzimit nuk mund të ndryshoni përgjigjet.', 'Dorëzo'))) return;
    submitRunner(false);
  };
  async function submitRunner(auto) {
    const R = runner; if (!R || R.submitting) return; R.submitting = true;
    KS.setView('<div class="boot">Duke dorëzuar dhe vlerësuar…</div>');
    await Promise.allSettled([...R.pending]);
    const id = R.ex.attempt_id;
    try {
      await KS.rpc('submit_attempt', { p_attempt: id });
    } catch (e) { R.submitting = false; KS.fail(e); drawQuestion(); return; }
    stopRunner();
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    if (auto) KS.toast('Koha mbaroi. Provimi u dorëzua automatikisht.');
    location.hash = '#/result/' + id;
  }

  /* ---------- REZULTATI ---------- */
  KS.route('/result/:id', async ({ id }) => {
    stopRunner();
    const r = await KS.rpc('get_my_result', { p_attempt: id });
    const official = r.mode === 'official';
    KS.setView(`<h1>Rezultati</h1><div class="card" style="margin-bottom:16px"><div class="row"><div class="stat">${Number(r.percent)}%<small>${r.score} nga ${r.total} të sakta</small></div><span class="sp"></span>
    <span class="tag ${r.passed ? 'g' : 'r'}" style="font-size:16px;padding:6px 16px">${r.passed ? 'KALOI' : 'NUK KALOI'}</span></div>
    <p class="note">Kalimi: ${r.pass_percent}%. ${official ? (r.passed ? 'Certifikata juaj është gati.' : 'Për arsye sigurie, përgjigjet e provimit zyrtar nuk shfaqen. Studioni temat e dobëta.') : ''}</p>
    ${r.certificate_code ? `<a class="btn" href="#/certs">Shiko certifikatën</a>` : ''}</div>
    <div class="card" style="margin-bottom:16px"><h2>Analiza sipas temave</h2>${(r.topics || []).map((t) => { const p = Math.round((t.ok / t.n) * 100); return `<div style="margin:12px 0"><div class="row"><b>${esc(t.name)}</b><span class="sp"></span><span class="tag ${p < 60 ? 'r' : 'g'}">${t.ok}/${t.n}</span></div><div class="bar" style="margin-top:5px"><i style="width:${p}%;background:${p < 60 ? 'var(--bad)' : 'var(--ok)'}"></i></div></div>`; }).join('')}</div>
    ${r.review ? `<div class="card"><h2>Shqyrtimi i përgjigjeve</h2>${r.review.map((q, i) => `<div style="margin:18px 0"><b>${i + 1}. ${esc(q.body)}</b>${q.options.map((o, oi) => `<div class="opt static ${oi === q.correct ? 'right' : q.chosen === oi ? 'wrong' : ''}">${'ABCD'[oi]}. ${esc(o)}${oi === q.correct ? ' ✓' : ''}${q.chosen === oi && oi !== q.correct ? ' ✗ (zgjedhja juaj)' : ''}</div>`).join('')}${q.explanation ? `<div class="note">💡 ${esc(q.explanation)}</div>` : ''}</div>`).join('')}</div>` : ''}
    <div class="row" style="margin-top:16px"><a class="btn sec" href="#/">Ballina</a></div>`);
  });

  /* ---------- CERTIFIKATAT ---------- */
  KS.route('/certs', async () => {
    const certs = await KS.q(KS.sb.from('certificates').select('*').eq('user_id', KS.me.id).order('issued_at', { ascending: false }));
    if (!certs.length) { KS.setView('<h1>Certifikatat</h1><div class="card">Nuk keni ende certifikatë. Certifikata lëshohet automatikisht pas kalimit të provimit shtetëror.</div>'); return; }
    const url = (c) => `${location.origin}${location.pathname}#/verify?code=${c}`;
    KS.setView(`<div class="noprint row"><h1 style="margin:0">Certifikata</h1><span class="sp"></span><button class="btn" data-act="print">Shtyp / Ruaj PDF</button></div>
    ${certs.map((c) => `<div class="cert" style="margin-top:28px"><div class="seal ${KS.cfg.LOGO_WIDE ? 'wide' : ''}"><img src="${esc(KS.cfg.LOGO_URL || 'logo.svg')}" alt=""></div><div class="note">Provimi Shtetëror për Mësimdhënës</div><h1>CERTIFIKATË</h1>
    ${c.revoked ? '<div class="err">Kjo certifikatë është shfuqizuar.</div>' : ''}
    <p>I jepet</p><div class="holder">${esc(KS.me.full_name)}</div><p>për kalimin e suksesshëm të provimit më <b>${KS.fmtDate(c.issued_at)}</b></p>
    <p>Kodi i verifikimit:</p><div class="code">${esc(c.code)}</div><p class="note" style="margin-top:14px">Verifikoni autenticitetin te:<br>${esc(url(c.code))}</p></div>`).join('')}`);
  });
  A.print = () => window.print();

  /* ---------- VERIFIKIMI PUBLIK ---------- */
  KS.renderPublicVerify = (code) => {
    $('#app').innerHTML = `<div class="authbox card"><h1>Verifiko certifikatën</h1><p class="sub">Komunat dhe punëdhënësit kontrollojnë autenticitetin këtu.</p><div id="vres"></div>
    <form data-form="verify"><label>Kodi i certifikatës</label><input name="code" value="${esc(code)}" placeholder="KS-XXXXXXXXXXXX" required><button class="btn" style="width:100%">Kontrollo</button></form>
    ${KS.me ? '' : '<p class="note" style="margin-top:12px"><a href="#/">← Te hyrja</a></p>'}</div>`;
    if (code) KS.forms.verify($('[data-form=verify]'));
  };
  KS.route('/verify', async (p, q) => { KS.renderPublicVerify(q.code || ''); });
  KS.forms.verify = async (f) => {
    const code = new FormData(f).get('code').trim();
    const r = await KS.rpc('verify_certificate', { p_code: code });
    $('#vres').innerHTML = r && r.valid ? `<div class="okmsg">✓ Certifikatë e vlefshme<br>Mbajtësi: <b>${esc(r.holder)}</b><br>Lëshuar: ${KS.fmtDate(r.issued_at)}</div>` : r && r.revoked ? '<div class="err">Kjo certifikatë është shfuqizuar.</div>' : '<div class="err">Kodi nuk u gjet.</div>';
  };

  /* ---------- PROFILI (i përbashkët) ---------- */
  KS.route('/profile', async () => {
    const me = KS.me; const isT = me.role === 'teacher';
    const vs = { pending: ['y', 'Në pritje'], verified: ['g', 'I verifikuar'], rejected: ['r', 'I refuzuar'] }[me.verification_status];
    KS.setView(`<h1>${isT ? 'Profili im' : 'Llogaria ime'}</h1><p class="sub">${esc(me.email)}</p><div class="grid g2">
    ${isT ? `<div class="card"><h2>Të dhënat personale</h2><form data-form="profile"><label>Emri dhe mbiemri *</label><input name="full_name" required value="${esc(me.full_name)}">
      <label>Numri personal *</label><input name="personal_number" required maxlength="20" value="${esc(me.personal_number)}">
      <label>Telefoni</label><input name="phone" value="${esc(me.phone)}">
      <label>Komuna</label><select name="municipality"><option value="">—</option>${KS.MUNICIPALITIES.map((m) => `<option ${m === me.municipality ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>
      <label>Profili i diplomës</label><select name="subject_profile"><option value="">—</option>${KS.PROFILES.map((m) => `<option ${m === me.subject_profile ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>
      <button class="btn">Ruaj</button></form></div>
    <div class="card"><h2>Diploma dhe verifikimi</h2><p>Statusi: <span class="tag ${vs[0]}">${vs[1]}</span></p>${me.verification_note ? `<p class="note">Shënim: ${esc(me.verification_note)}</p>` : ''}
      <p class="note">Ngarkoni diplomën (PDF, JPG ose PNG, maks. 5 MB). Shihet vetëm nga ju dhe administratorët.</p>
      <input type="file" id="diploma" accept="application/pdf,image/jpeg,image/png"><button class="btn" data-act="upload-diploma">Ngarko diplomën</button>
      ${me.diploma_path ? '<p class="note">✓ Dokument i ngarkuar.</p>' : ''}</div>` : ''}
    <div class="card"><h2>Ndrysho fjalëkalimin</h2><form data-form="chpw"><label>Fjalëkalimi i ri (min. 10, shkronjë e madhe, e vogël, numër)</label><input name="p1" type="password" required minlength="10" autocomplete="new-password"><label>Përsërit</label><input name="p2" type="password" required autocomplete="new-password"><button class="btn">Ndrysho</button></form></div></div>`);
  });
  KS.forms.profile = async (f) => {
    const v = Object.fromEntries(new FormData(f));
    await KS.rpc('update_my_profile', { p_full_name: v.full_name, p_phone: v.phone, p_municipality: v.municipality, p_subject: v.subject_profile, p_personal_number: v.personal_number });
    await KS.refreshProfile(); KS.toast('Profili u ruajt.', 'good');
  };
  A['upload-diploma'] = async () => {
    const file = $('#diploma').files[0]; if (!file) return KS.toast('Zgjidhni një skedar.', 'bad');
    if (file.size > 5 * 1024 * 1024) return KS.toast('Skedari është më i madh se 5 MB.', 'bad');
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) return KS.toast('Formati nuk lejohet.', 'bad');
    const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg';
    const path = `${KS.me.id}/diploma-${Date.now()}.${ext}`;
    const { error } = await KS.sb.storage.from('diplomas').upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw error;
    await KS.rpc('set_diploma_path', { p_path: path });
    await KS.refreshProfile(); KS.toast('Diploma u ngarkua. Do të verifikohet nga institucioni.', 'good'); KS.render();
  };
  KS.forms.chpw = async (f) => {
    const v = Object.fromEntries(new FormData(f));
    if (v.p1 !== v.p2) throw new Error('Fjalëkalimet nuk përputhen.');
    if (!(v.p1.length >= 10 && /[a-z]/.test(v.p1) && /[A-Z]/.test(v.p1) && /\d/.test(v.p1))) throw new Error('Fjalëkalimi është i dobët.');
    const { error } = await KS.sb.auth.updateUser({ password: v.p1 }); if (error) throw error;
    f.reset(); KS.toast('Fjalëkalimi u ndryshua.', 'good');
  };
})();
