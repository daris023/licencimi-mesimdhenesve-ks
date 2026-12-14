/* Paneli i Ministrisë / administratorëve. Çdo veprim kontrollohet përsëri në server (RLS + RPC). */
(function () {
  'use strict';
  const KS = window.KS; const { esc } = KS; const A = KS.actions;
  const ST = { users: { page: 0, search: '', role: '' }, questions: { page: 0, topic: '', pool: '', search: '' }, attempts: { flagged: false, mode: 'official' } };
  const PER = 25;
  const ROLE = { teacher: 'Kandidat', admin: 'Administrator', super_admin: 'Super-administrator' };
  const VER = { pending: ['y', 'Në pritje'], verified: ['g', 'I verifikuar'], rejected: ['r', 'I refuzuar'] };

  async function callFn(body) {
    const { data, error } = await KS.sb.functions.invoke('admin-users', { body });
    if (error) {
      let msg = error.message;
      try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (e) { /* ignore */ }
      throw new Error(msg);
    }
    if (data && data.error) throw new Error(data.error);
    return data;
  }
  const genPw = () => { const a = 'abcdefghjkmnpqrstuvwxyz', b = 'ABCDEFGHJKLMNPQRSTUVWXYZ', n = '23456789', all = a + b + n; const r = (s) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length]; let p = r(a) + r(b) + r(n); while (p.length < 14) p += r(all); return p.split('').sort(() => crypto.getRandomValues(new Uint8Array(1))[0] - 128).join(''); };

  /* ---------- PASQYRA ---------- */
  KS.route('/a', async () => {
    const s = await KS.rpc('admin_stats');
    const rate = s.official_attempts ? Math.round((s.official_passed / s.official_attempts) * 100) : 0;
    const tiles = [['Kandidatë', s.teachers, 'tint1'], ['Administratorë', s.admins, 'tint2'], ['Mësime', s.lessons, 'tint3'], ['Pyetje provimi', s.questions_exam, 'tint1'], ['Pyetje ushtrimi', s.questions_practice, 'tint2'], ['Provime zyrtare', s.official_attempts, 'tint3'], ['Përqindja e kalimit', rate + '%', 'tint1'], ['Certifikata aktive', s.certificates, 'tint2'], ['Sesione të hapura', s.open_sessions, 'tint3']];
    KS.setView(`<h1>Paneli i institucionit</h1><p class="sub">Pasqyra e sistemit në kohë reale.</p>
    ${s.pending_verifications ? `<div class="warn"><b>${s.pending_verifications}</b> dosje presin verifikim. <a href="#/a/users">Hap përdoruesit →</a></div>` : ''}
    ${s.flagged_attempts ? `<div class="warn"><b>${s.flagged_attempts}</b> provime zyrtare kanë sinjalizime sigurie (3+ ngjarje). <a href="#/a/attempts">Shqyrto →</a></div>` : ''}
    ${s.questions_exam < 100 ? `<div class="warn">Banka e provimit ka ${s.questions_exam} pyetje. Për siguri më të lartë rekomandohen 300+ (më shumë pyetje = më pak përsëritje mes kandidatëve). <a href="#/a/questions">Shto pyetje →</a></div>` : ''}
    <div class="grid g3">${tiles.map(([l, v, c]) => `<div class="card ${c}"><div class="stat">${v}<small>${l}</small></div></div>`).join('')}</div>`);
  }, { role: 'admin' });

  /* ---------- PËRDORUESIT ---------- */
  KS.route('/a/users', async () => {
    const S = ST.users;
    const rows = await KS.rpc('admin_list_users', { p_search: S.search || null, p_role: S.role || null, p_limit: PER, p_offset: S.page * PER });
    KS.setView(`<h1>Përdoruesit</h1><p class="sub">Kandidatët dhe administratorët.</p>
    <div class="filters"><input id="u-search" placeholder="Kërko emër ose email" value="${esc(S.search)}"><select id="u-role"><option value="">Të gjithë rolet</option>${Object.entries(ROLE).map(([k, v]) => `<option value="${k}" ${S.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn sm" data-act="u-filter">Kërko</button></div>
    <div class="card"><div class="tablewrap"><table><tr><th>Emri</th><th>Komuna / profili</th><th>Roli</th><th>Dosja</th><th>Statusi</th><th>Veprime</th></tr>
    ${rows.map((u) => `<tr><td><b>${esc(u.full_name || '—')}</b><div class="note">${esc(u.email)}<br>${esc(u.personal_number || '')}</div></td><td>${esc(u.municipality || '—')}<div class="note">${esc(u.subject_profile || '')}</div></td>
      <td><span class="tag b">${ROLE[u.role]}</span></td>
      <td>${u.role === 'teacher' ? `<span class="tag ${VER[u.verification_status][0]}">${VER[u.verification_status][1]}</span>${u.diploma_path ? `<div><a href="#" data-act="u-diploma" data-path="${esc(u.diploma_path)}">Shiko diplomën</a></div>` : '<div class="note">pa dokument</div>'}` : '—'}</td>
      <td><span class="tag ${u.is_active ? 'g' : 'r'}">${u.is_active ? 'Aktiv' : 'Çaktivizuar'}</span></td>
      <td><div class="row" style="gap:6px">${u.role === 'teacher' ? `<button class="btn sm" data-act="u-verify" data-id="${u.id}" data-name="${esc(u.full_name)}">Verifiko</button>` : ''}
      ${u.id !== KS.me.id ? `<button class="btn sm sec" data-act="u-active" data-id="${u.id}" data-v="${u.is_active ? 0 : 1}">${u.is_active ? 'Çaktivizo' : 'Aktivizo'}</button>` : ''}
      ${KS.isSuper() && u.id !== KS.me.id ? `<button class="btn sm sec" data-act="u-role" data-id="${u.id}" data-role="${u.role}" data-name="${esc(u.full_name)}">Roli</button><button class="btn sm sec" data-act="u-pw" data-id="${u.id}" data-name="${esc(u.full_name)}">Fjalëkalimi</button>` : ''}</div></td></tr>`).join('') || '<tr><td colspan="6">Asnjë rezultat.</td></tr>'}</table></div>
    <div class="pager"><button class="btn sm sec" data-act="u-page" data-p="${S.page - 1}" ${S.page <= 0 ? 'disabled' : ''}>←</button><span class="note">Faqja ${S.page + 1}</span><button class="btn sm sec" data-act="u-page" data-p="${S.page + 1}" ${rows.length < PER ? 'disabled' : ''}>→</button></div></div>`);
  }, { role: 'admin' });
  A['u-filter'] = () => { ST.users.search = document.getElementById('u-search').value.trim(); ST.users.role = document.getElementById('u-role').value; ST.users.page = 0; KS.render(); };
  A['u-page'] = (el) => { ST.users.page = Math.max(0, Number(el.dataset.p)); KS.render(); };
  A['u-active'] = async (el) => { const on = el.dataset.v === '1'; if (!(await KS.confirm(on ? 'Të aktivizohet llogaria?' : 'Të çaktivizohet llogaria? Përdoruesi nuk do të mund të hyjë.'))) return; await KS.rpc('admin_set_user_active', { p_user: el.dataset.id, p_active: on }); KS.render(); };
  A['u-diploma'] = async (el) => {
    const { data, error } = await KS.sb.storage.from('diplomas').createSignedUrl(el.dataset.path, 120);
    if (error) throw error; window.open(data.signedUrl, '_blank', 'noopener');
  };
  A['u-verify'] = (el) => KS.formModal({ title: 'Verifiko dosjen: ' + el.dataset.name, fields: [{ name: 'status', label: 'Vendimi', type: 'select', options: [['verified', 'Verifikuar'], ['rejected', 'Refuzuar'], ['pending', 'Në pritje']] }, { name: 'note', label: 'Shënim (i dukshëm për kandidatin)', type: 'textarea', rows: 3 }], values: { status: 'verified' }, onSubmit: async (v) => { await KS.rpc('admin_verify_user', { p_user: el.dataset.id, p_status: v.status, p_note: v.note || null }); KS.toast('U ruajt.', 'good'); KS.render(); } });
  A['u-role'] = (el) => KS.formModal({ title: 'Roli: ' + el.dataset.name, fields: [{ name: 'role', label: 'Roli', type: 'select', options: Object.entries(ROLE) }], values: { role: el.dataset.role }, onSubmit: async (v) => { await KS.rpc('admin_set_role', { p_user: el.dataset.id, p_role: v.role }); KS.toast('Roli u ndryshua.', 'good'); KS.render(); } });
  A['u-pw'] = (el) => { const pw = genPw(); KS.formModal({ title: 'Rivendos fjalëkalimin: ' + el.dataset.name, intro: 'Jepni këtë fjalëkalim të përkohshëm personit. Do t\'i kërkohet ta ndryshojë në hyrjen e parë.', fields: [{ name: 'password', label: 'Fjalëkalimi i përkohshëm', type: 'text', required: true }], values: { password: pw }, submitText: 'Rivendos', onSubmit: async (v) => { await callFn({ action: 'reset_password', user_id: el.dataset.id, password: v.password }); KS.toast('Fjalëkalimi u rivendos.', 'good'); } }); };

  /* ---------- ADMINISTRATORËT (vetëm super-admin) ---------- */
  KS.route('/a/admins', async () => {
    const [a, s] = await Promise.all([KS.rpc('admin_list_users', { p_role: 'admin', p_limit: 100, p_offset: 0 }), KS.rpc('admin_list_users', { p_role: 'super_admin', p_limit: 100, p_offset: 0 })]);
    const all = s.concat(a);
    KS.setView(`<div class="row"><h1 style="margin:0">Administratorët e Ministrisë</h1><span class="sp"></span><button class="btn" data-act="adm-create">+ Krijo administrator</button></div>
    <p class="sub">Vetëm super-administratori krijon llogari administratorësh. Fjalëkalimi i përkohshëm detyron ndryshim në hyrjen e parë.</p>
    <div class="card"><div class="tablewrap"><table><tr><th>Emri</th><th>Email</th><th>Roli</th><th>Statusi</th><th>Krijuar</th></tr>${all.map((u) => `<tr><td><b>${esc(u.full_name)}</b></td><td>${esc(u.email)}</td><td><span class="tag b">${ROLE[u.role]}</span></td><td><span class="tag ${u.is_active ? 'g' : 'r'}">${u.is_active ? 'Aktiv' : 'Çaktivizuar'}</span>${u.must_change_password ? ' <span class="tag y">pret ndryshim fjalëkalimi</span>' : ''}</td><td>${KS.fmtDate(u.created_at)}</td></tr>`).join('')}</table></div></div>`);
  }, { role: 'super' });
  A['adm-create'] = () => KS.formModal({
    title: 'Krijo administrator', intro: 'Personi do të hyjë me emailin dhe fjalëkalimin e përkohshëm dhe do t\'i kërkohet ta ndryshojë menjëherë.',
    fields: [{ name: 'full_name', label: 'Emri dhe mbiemri', required: true }, { name: 'email', label: 'Email institucional', type: 'email', required: true }, { name: 'password', label: 'Fjalëkalimi i përkohshëm (min. 12, shkronjë e madhe, e vogël, numër)', required: true }, { name: 'role', label: 'Roli', type: 'select', options: [['admin', 'Administrator'], ['super_admin', 'Super-administrator']] }],
    values: { password: genPw(), role: 'admin' }, submitText: 'Krijo',
    onSubmit: async (v) => { await callFn({ action: 'create', email: v.email, full_name: v.full_name, password: v.password, role: v.role }); KS.toast('Administratori u krijua. Jepini fjalëkalimin e përkohshëm.', 'good'); KS.render(); },
  });

  /* ---------- MËSIMET ---------- */
  KS.route('/a/lessons', async () => {
    const [topics, lessons] = await Promise.all([KS.q(KS.sb.from('topics').select('*').order('sort_order')), KS.q(KS.sb.from('lessons').select('id,topic_id,title,minutes,sort_order,published').order('sort_order'))]);
    KS.setView(`<div class="row"><h1 style="margin:0">Mësimet dhe temat</h1><span class="sp"></span><button class="btn sec" data-act="topic-new">+ Temë</button><button class="btn" data-act="lesson-new">+ Mësim</button></div><p class="sub">Shtoni, ndryshoni ose fshihni materialet e studimit.</p>
    ${topics.map((t) => `<div class="card" style="margin-bottom:14px"><div class="row"><h2 style="margin:0">${esc(t.name)}</h2><span class="sp"></span><button class="btn sm sec" data-act="topic-image" data-id="${t.id}" data-name="${esc(t.name)}">${t.image_path ? 'Ndrysho foton' : 'Shto foto'}</button> <button class="btn sm sec" data-act="topic-edit" data-id="${t.id}" data-name="${esc(t.name)}" data-order="${t.sort_order}">Ndrysho temën</button></div>
    <table>${lessons.filter((l) => l.topic_id === t.id).map((l) => `<tr><td><b>${esc(l.title)}</b> ${l.published ? '' : '<span class="tag y">draft</span>'}<div class="note">${l.minutes} min · renditja ${l.sort_order}</div></td><td style="text-align:right"><button class="btn sm sec" data-act="lesson-files" data-id="${l.id}" data-title="${esc(l.title)}">Foto / PDF</button> <button class="btn sm sec" data-act="lesson-edit" data-id="${l.id}">Ndrysho</button> <button class="btn sm danger" data-act="lesson-del" data-id="${l.id}">Fshi</button></td></tr>`).join('') || '<tr><td>Asnjë mësim.</td></tr>'}</table></div>`).join('')}`);
    KS.state.topics = topics;
  }, { role: 'admin' });
  A['topic-new'] = () => KS.formModal({ title: 'Temë e re', fields: [{ name: 'name', label: 'Emri', required: true }, { name: 'sort_order', label: 'Renditja', type: 'number', min: 0 }], values: { sort_order: 99 }, onSubmit: async (v) => { await KS.q(KS.sb.from('topics').insert({ slug: 't' + Date.now().toString(36), name: v.name, sort_order: v.sort_order ?? 99 })); KS.render(); } });
  A['topic-edit'] = (el) => KS.formModal({ title: 'Ndrysho temën', fields: [{ name: 'name', label: 'Emri', required: true }, { name: 'sort_order', label: 'Renditja', type: 'number', min: 0 }], values: { name: el.dataset.name, sort_order: el.dataset.order }, onSubmit: async (v) => { await KS.q(KS.sb.from('topics').update({ name: v.name, sort_order: v.sort_order ?? 99 }).eq('id', el.dataset.id)); KS.render(); } });
  async function lessonForm(l) {
    const topics = KS.state.topics || await KS.q(KS.sb.from('topics').select('*').order('sort_order'));
    KS.formModal({ title: l.id ? 'Ndrysho mësimin' : 'Mësim i ri', fields: [{ name: 'topic_id', label: 'Tema', type: 'select', options: topics.map((t) => [t.id, t.name]), required: true }, { name: 'title', label: 'Titulli', required: true }, { name: 'minutes', label: 'Minuta lexim', type: 'number', min: 1, max: 240 }, { name: 'sort_order', label: 'Renditja', type: 'number', min: 0 }, { name: 'body', label: 'Teksti i mësimit', type: 'textarea', rows: 14, required: true }, { name: 'published', label: 'I publikuar (i dukshëm për kandidatët)', type: 'checkbox' }],
      values: { published: true, minutes: 10, sort_order: 99, ...l },
      onSubmit: async (v) => { const row = { topic_id: v.topic_id, title: v.title, body: v.body, minutes: v.minutes || 10, sort_order: v.sort_order ?? 99, published: v.published, updated_at: new Date().toISOString() }; if (l.id) await KS.q(KS.sb.from('lessons').update(row).eq('id', l.id)); else await KS.q(KS.sb.from('lessons').insert(row)); KS.render(); } });
  }
  A['lesson-new'] = () => lessonForm({});
  A['lesson-edit'] = async (el) => lessonForm(await KS.q(KS.sb.from('lessons').select('*').eq('id', el.dataset.id).single()));
  A['lesson-del'] = async (el) => { if (!(await KS.confirm('Të fshihet ky mësim? Veprimi nuk kthehet.', 'Fshi'))) return; await KS.q(KS.sb.from('lessons').delete().eq('id', el.dataset.id)); KS.render(); };

  /* ---------- FOTO DHE PDF TE MËSIMET / TEMAT ---------- */
  const OK_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  const MAX_BYTES = 10 * 1024 * 1024;
  const SAFE = (n) => String(n).normalize('NFKD').replace(/[^\w.\-]+/g, '_').slice(-80);
  const BUCKET = () => KS.sb.storage.from('lesson-files');

  async function openFiles(lessonId, title) {
    const files = await KS.q(KS.sb.from('lesson_files').select('*').eq('lesson_id', lessonId).order('created_at'));
    const urls = await KS.signedUrls(files.map((f) => f.path));
    if (KS.state.closeFiles) KS.state.closeFiles();
    KS.state.closeFiles = KS.modal(`<h2>Foto dhe PDF: ${esc(title)}</h2><p class="note">JPG, PNG, WebP ose PDF, deri 10 MB secila. Kandidatët i shohin pas tekstit të mësimit.</p>
      <div class="grid g2" style="margin-bottom:14px">${files.map((f) => `<div class="card" style="padding:12px">${f.kind === 'image' && urls[f.path] ? `<img src="${urls[f.path]}" alt="" style="max-width:100%;max-height:150px;border-radius:6px;display:block;margin-bottom:8px">` : '<div style="font-size:38px">📄</div>'}
        <div class="note" style="word-break:break-all;margin-bottom:8px">${esc(f.name)} · ${Math.max(1, Math.round(f.size / 1024))} KB</div>
        <button class="btn sm danger" data-act="lf-del" data-id="${f.id}" data-path="${esc(f.path)}" data-lesson="${lessonId}" data-title="${esc(title)}">Fshi</button></div>`).join('') || '<p class="note">Asnjë skedar ende.</p>'}</div>
      <input type="file" id="lf-input" multiple accept="image/jpeg,image/png,image/webp,application/pdf">
      <div class="row"><button class="btn" data-act="lf-upload" data-lesson="${lessonId}" data-title="${esc(title)}">Ngarko</button><button class="btn sec" data-close>Mbyll</button></div>`,
    (box, close) => { box.querySelector('[data-close]').onclick = () => { KS.state.closeFiles = null; close(); }; });
  }
  A['lesson-files'] = (el) => openFiles(el.dataset.id, el.dataset.title);
  A['lf-upload'] = async (el) => {
    const input = document.getElementById('lf-input'); const files = Array.from(input.files || []);
    if (!files.length) return KS.toast('Zgjidhni të paktën një skedar.', 'bad');
    const lessonId = el.dataset.lesson; let n = 0;
    el.disabled = true;
    try {
      for (const f of files) {
        if (!OK_TYPES.includes(f.type)) { KS.toast(`${f.name}: formati nuk lejohet.`, 'bad'); continue; }
        if (f.size > MAX_BYTES) { KS.toast(`${f.name}: më i madh se 10 MB.`, 'bad'); continue; }
        const path = `lessons/${lessonId}/${Date.now()}-${SAFE(f.name)}`;
        const { error } = await BUCKET().upload(path, f, { contentType: f.type, upsert: false });
        if (error) throw error;
        await KS.q(KS.sb.from('lesson_files').insert({ lesson_id: lessonId, path, name: f.name.slice(0, 120), kind: f.type === 'application/pdf' ? 'pdf' : 'image', size: f.size }));
        n++;
      }
    } finally { el.disabled = false; }
    if (n) KS.toast(`${n} skedar u ngarkua.`, 'good');
    openFiles(lessonId, el.dataset.title);
  };
  A['lf-del'] = async (el) => {
    if (!(await KS.confirm('Të fshihet ky skedar?', 'Fshi'))) return;
    await KS.q(KS.sb.from('lesson_files').delete().eq('id', el.dataset.id));
    await BUCKET().remove([el.dataset.path]);
    openFiles(el.dataset.lesson, el.dataset.title);
  };

  A['topic-image'] = async (el) => {
    const t = await KS.q(KS.sb.from('topics').select('id,name,image_path').eq('id', el.dataset.id).single());
    const urls = await KS.signedUrls([t.image_path]);
    KS.modal(`<h2>Foto e temës: ${esc(t.name)}</h2><p class="note">Shfaqet si kopertinë e temës te biblioteka e kandidatëve. JPG, PNG ose WebP, deri 10 MB.</p>
      ${t.image_path && urls[t.image_path] ? `<img src="${urls[t.image_path]}" alt="" style="max-width:100%;max-height:200px;border-radius:8px;margin-bottom:12px;display:block">` : ''}
      <input type="file" id="ti-input" accept="image/jpeg,image/png,image/webp">
      <div class="row"><button class="btn" data-act="ti-save">Ngarko</button>${t.image_path ? '<button class="btn danger" data-act="ti-remove">Hiq foton</button>' : ''}<button class="btn sec" data-close>Mbyll</button></div>`,
    (box, close) => {
      box.querySelector('[data-close]').onclick = close;
      A['ti-save'] = async () => {
        const f = (document.getElementById('ti-input').files || [])[0];
        if (!f) return KS.toast('Zgjidhni një foto.', 'bad');
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) return KS.toast('Lejohen vetëm JPG, PNG, WebP.', 'bad');
        if (f.size > MAX_BYTES) return KS.toast('Foto është më e madhe se 10 MB.', 'bad');
        const ext = f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg';
        const path = `topics/${t.id}/cover-${Date.now()}.${ext}`;
        const up = await BUCKET().upload(path, f, { contentType: f.type, upsert: false }); if (up.error) throw up.error;
        await KS.q(KS.sb.from('topics').update({ image_path: path }).eq('id', t.id));
        if (t.image_path) await BUCKET().remove([t.image_path]);
        close(); KS.toast('Foto u ruajt.', 'good'); KS.render();
      };
      A['ti-remove'] = async () => {
        await KS.q(KS.sb.from('topics').update({ image_path: null }).eq('id', t.id));
        await BUCKET().remove([t.image_path]);
        close(); KS.render();
      };
    });
  };

  /* ---------- PYETJET ---------- */
  KS.route('/a/questions', async () => {
    const S = ST.questions;
    const [topics, res] = await Promise.all([KS.q(KS.sb.from('topics').select('*').order('sort_order')), KS.rpc('admin_list_questions', { p_topic: S.topic || null, p_pool: S.pool || null, p_search: S.search || null, p_limit: PER, p_offset: S.page * PER })]);
    KS.state.topics = topics;
    KS.setView(`<div class="row"><h1 style="margin:0">Banka e pyetjeve</h1><span class="sp"></span><button class="btn" data-act="q-new">+ Pyetje e re</button></div>
    <p class="sub">Pyetjet e provimit zyrtar nuk shihen kurrë nga kandidatët. Statistikat tregojnë sa herë është shfaqur pyetja dhe sa e vështirë është.</p>
    <div class="filters"><select id="f-topic"><option value="">Të gjitha temat</option>${topics.map((t) => `<option value="${t.id}" ${S.topic === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
    <select id="f-pool"><option value="">Provim + ushtrim</option><option value="exam" ${S.pool === 'exam' ? 'selected' : ''}>Vetëm provim</option><option value="practice" ${S.pool === 'practice' ? 'selected' : ''}>Vetëm ushtrim</option></select>
    <input id="f-search" placeholder="Kërko tekst" value="${esc(S.search)}"><button class="btn sm" data-act="q-filter">Filtro</button></div>
    <div class="card"><div class="tablewrap"><table><tr><th>Pyetja</th><th>Tema</th><th>Banka</th><th>Statistika</th><th></th></tr>
    ${res.rows.map((q) => { const pc = q.answered_count ? Math.round((q.correct_count / q.answered_count) * 100) : null;
      return `<tr><td style="max-width:420px"><b>${esc(q.body)}</b><div class="note">${q.options.map((o, i) => `${'ABCD'[i]}${i === q.correct_index ? '✓' : ''}. ${esc(o)}`).join(' · ')}</div></td><td>${esc(q.topic)}</td>
      <td><span class="tag ${q.pool === 'exam' ? 'b' : ''}">${q.pool === 'exam' ? 'Provim' : 'Ushtrim'}</span> ${q.active ? '' : '<span class="tag r">joaktive</span>'}</td>
      <td class="note">Shfaqur: ${q.exposure_count}<br>Saktë: ${pc == null ? '—' : pc + '%'}${pc != null && q.answered_count >= 20 && (pc < 20 || pc > 95) ? ' ⚠️' : ''}</td>
      <td style="white-space:nowrap"><button class="btn sm sec" data-act="q-edit" data-id="${q.id}">Ndrysho</button> <button class="btn sm danger" data-act="q-del" data-id="${q.id}">Fshi</button></td></tr>`; }).join('') || '<tr><td colspan="5">Asnjë pyetje.</td></tr>'}</table></div>
    ${KS.pager(S.page, res.total, PER, 'q-page')}</div>`);
    KS.state.qrows = res.rows;
  }, { role: 'admin' });
  A['q-filter'] = () => { const S = ST.questions; S.topic = document.getElementById('f-topic').value; S.pool = document.getElementById('f-pool').value; S.search = document.getElementById('f-search').value.trim(); S.page = 0; KS.render(); };
  A['q-page'] = (el) => { ST.questions.page = Math.max(0, Number(el.dataset.p)); KS.render(); };
  function questionForm(q) {
    const topics = KS.state.topics || [];
    const opts = q.options || ['', '', '', ''];
    KS.formModal({ title: q.id ? 'Ndrysho pyetjen' : 'Pyetje e re',
      intro: 'Çdo pyetje ka saktësisht 4 alternativa. Renditja përzihet automatikisht për çdo kandidat.',
      fields: [{ name: 'topic_id', label: 'Tema', type: 'select', options: topics.map((t) => [t.id, t.name]), required: true }, { name: 'pool', label: 'Banka', type: 'select', options: [['exam', 'Provim zyrtar'], ['practice', 'Ushtrim']] }, { name: 'body', label: 'Pyetja', type: 'textarea', rows: 3, required: true },
        { name: 'o0', label: 'Alternativa A', required: true }, { name: 'o1', label: 'Alternativa B', required: true }, { name: 'o2', label: 'Alternativa C', required: true }, { name: 'o3', label: 'Alternativa D', required: true },
        { name: 'correct', label: 'Përgjigjja e saktë', type: 'select', options: [[0, 'A'], [1, 'B'], [2, 'C'], [3, 'D']] }, { name: 'explanation', label: 'Shpjegimi (shfaqet vetëm në ushtrim)', type: 'textarea', rows: 2 }, { name: 'active', label: 'Aktive', type: 'checkbox' }],
      values: { topic_id: q.topic_id, pool: q.pool || 'exam', body: q.body || '', o0: opts[0], o1: opts[1], o2: opts[2], o3: opts[3], correct: q.correct_index ?? 0, explanation: q.explanation || '', active: q.active ?? true },
      onSubmit: async (v) => {
        const options = [v.o0, v.o1, v.o2, v.o3].map((s) => s.trim());
        if (new Set(options.map((s) => s.toLowerCase())).size < 4) throw new Error('Alternativat duhet të jenë të ndryshme.');
        await KS.rpc('admin_save_question', { p_id: q.id || null, p_topic: v.topic_id, p_body: v.body, p_options: options, p_correct: Number(v.correct), p_explanation: v.explanation, p_pool: v.pool, p_active: v.active });
        KS.toast('Pyetja u ruajt.', 'good'); KS.render();
      } });
  }
  A['q-new'] = () => questionForm({});
  A['q-edit'] = (el) => questionForm((KS.state.qrows || []).find((x) => x.id === el.dataset.id) || {});
  A['q-del'] = async (el) => { if (!(await KS.confirm('Të fshihet pyetja? Nëse është përdorur në provime, vetëm çaktivizohet.', 'Fshi'))) return; await KS.rpc('admin_delete_question', { p_id: el.dataset.id }); KS.render(); };

  /* ---------- SESIONET ---------- */
  KS.route('/a/sessions', async () => {
    const [sessions, regs] = await Promise.all([KS.q(KS.sb.from('exam_sessions').select('*').order('starts_at', { ascending: false })), KS.q(KS.sb.from('registrations').select('session_id,status'))]);
    const cnt = {}; regs.filter((r) => r.status === 'registered').forEach((r) => (cnt[r.session_id] = (cnt[r.session_id] || 0) + 1));
    KS.setView(`<div class="row"><h1 style="margin:0">Sesionet e provimit</h1><span class="sp"></span><button class="btn" data-act="s-new">+ Sesion i ri</button></div><p class="sub">Kandidatët e verifikuar regjistrohen në sesione. Provimi hapet vetëm brenda dritares kohore.</p>
    <div class="card"><div class="tablewrap"><table><tr><th>Sesioni</th><th>Koha</th><th>Regjistruar</th><th>Statusi</th><th></th></tr>${sessions.map((s) => `<tr><td><b>${esc(s.title)}</b><div class="note">${esc(s.location)}</div></td><td>${KS.fmt(s.starts_at)}<br>${KS.fmt(s.ends_at)}</td><td>${cnt[s.id] || 0} / ${s.capacity}</td><td><span class="tag ${s.is_open ? 'g' : 'r'}">${s.is_open ? 'Hapur' : 'Mbyllur'}</span></td>
    <td style="white-space:nowrap"><button class="btn sm sec" data-act="s-regs" data-id="${s.id}" data-title="${esc(s.title)}">Lista</button> <button class="btn sm sec" data-act="s-edit" data-id="${s.id}">Ndrysho</button></td></tr>`).join('') || '<tr><td colspan="5">Asnjë sesion.</td></tr>'}</table></div></div>`);
    KS.state.sessions = sessions;
  }, { role: 'admin' });
  function sessionForm(s) {
    KS.formModal({ title: s.id ? 'Ndrysho sesionin' : 'Sesion i ri', fields: [{ name: 'title', label: 'Titulli', required: true }, { name: 'location', label: 'Vendi (qendra e provimit)' }, { name: 'starts_at', label: 'Fillon', type: 'datetime-local', required: true }, { name: 'ends_at', label: 'Mbaron (dritarja kur lejohet fillimi)', type: 'datetime-local', required: true }, { name: 'capacity', label: 'Kapaciteti', type: 'number', min: 1, required: true }, { name: 'is_open', label: 'I hapur për regjistrim', type: 'checkbox' }],
      values: { title: s.title, location: s.location, starts_at: KS.toLocalInput(s.starts_at), ends_at: KS.toLocalInput(s.ends_at), capacity: s.capacity ?? 100, is_open: s.is_open ?? true },
      onSubmit: async (v) => { const row = { title: v.title, location: v.location, starts_at: KS.fromLocalInput(v.starts_at), ends_at: KS.fromLocalInput(v.ends_at), capacity: v.capacity, is_open: v.is_open }; if (s.id) await KS.q(KS.sb.from('exam_sessions').update(row).eq('id', s.id)); else await KS.q(KS.sb.from('exam_sessions').insert({ ...row, created_by: KS.me.id })); KS.render(); } });
  }
  A['s-new'] = () => sessionForm({});
  A['s-edit'] = (el) => sessionForm((KS.state.sessions || []).find((x) => x.id === el.dataset.id) || {});
  A['s-regs'] = async (el) => {
    const rows = await KS.rpc('admin_session_registrations', { p_session: el.dataset.id });
    KS.modal(`<h2>${esc(el.dataset.title)}</h2><p class="note">${rows.filter((r) => r.status === 'registered').length} të regjistruar</p><div class="tablewrap"><table><tr><th>Emri</th><th>Nr. personal</th><th>Komuna</th><th>Statusi</th></tr>${rows.map((r) => `<tr><td>${esc(r.full_name)}<div class="note">${esc(r.email)}</div></td><td>${esc(r.personal_number || '')}</td><td>${esc(r.municipality || '')}</td><td>${r.status === 'registered' ? 'Regjistruar' : 'Anuluar'}</td></tr>`).join('')}</table></div><div class="row" style="margin-top:12px"><button class="btn sec" data-act="print">Shtyp listën</button><button class="btn" data-close>Mbyll</button></div>`, (box, close) => { box.querySelector('[data-close]').onclick = close; });
  };

  /* ---------- PËRPJEKJET ---------- */
  KS.route('/a/attempts', async () => {
    const S = ST.attempts;
    const rows = await KS.rpc('admin_list_attempts', { p_mode: S.mode || null, p_flagged_only: S.flagged, p_limit: 100, p_offset: 0 });
    KS.setView(`<h1>Përpjekjet dhe siguria</h1><p class="sub">Sinjalizimet regjistrohen kur kandidati del nga dritarja, kopjon ose ngjit. 3+ ngjarje shënohen për shqyrtim. Kohëzgjatja shumë e shkurtër mund të tregojë anomali.</p>
    <div class="filters"><select id="a-mode"><option value="official" ${S.mode === 'official' ? 'selected' : ''}>Provime zyrtare</option><option value="practice" ${S.mode === 'practice' ? 'selected' : ''}>Ushtrime</option><option value="" ${!S.mode ? 'selected' : ''}>Të gjitha</option></select>
    <label class="chkline" style="margin:0;align-self:center"><input type="checkbox" id="a-flag" ${S.flagged ? 'checked' : ''}> Vetëm të sinjalizuara</label><button class="btn sm" data-act="a-filter">Filtro</button></div>
    <div class="card"><div class="tablewrap"><table><tr><th>Kandidati</th><th>Lloji</th><th>Fillimi</th><th>Kohëzgjatja</th><th>Rezultati</th><th>Sinjalizime</th></tr>${rows.map((a) => `<tr><td><b>${esc(a.full_name)}</b><div class="note">${esc(a.email)}</div></td><td>${a.mode === 'official' ? 'Zyrtar' : 'Ushtrim'}${a.session_title ? `<div class="note">${esc(a.session_title)}</div>` : ''}</td><td>${KS.fmt(a.started_at)}</td>
    <td>${a.duration_seconds != null ? Math.floor(a.duration_seconds / 60) + ' min' + (a.duration_seconds < 600 && a.mode === 'official' ? ' ⚠️' : '') : '—'}</td><td>${a.percent == null ? '—' : Number(a.percent) + '%'} ${a.passed == null ? '' : `<span class="tag ${a.passed ? 'g' : 'r'}">${a.passed ? 'Kaloi' : 'Jo'}</span>`}</td><td>${a.integrity_flags ? `<span class="tag ${a.integrity_flags >= 3 ? 'r' : 'y'}">${a.integrity_flags}</span>` : '0'}</td></tr>`).join('') || '<tr><td colspan="6">Asnjë rezultat.</td></tr>'}</table></div></div>`);
  }, { role: 'admin' });
  A['a-filter'] = () => { ST.attempts.mode = document.getElementById('a-mode').value; ST.attempts.flagged = document.getElementById('a-flag').checked; KS.render(); };

  /* ---------- CERTIFIKATAT ---------- */
  KS.route('/a/certs', async () => {
    const rows = await KS.rpc('admin_list_certificates', { p_limit: 200 });
    KS.setView(`<h1>Certifikatat e lëshuara</h1><div class="card"><div class="tablewrap"><table><tr><th>Mbajtësi</th><th>Kodi</th><th>Data</th><th>Statusi</th><th></th></tr>${rows.map((c) => `<tr><td><b>${esc(c.full_name)}</b><div class="note">${esc(c.email)}</div></td><td><span class="code" style="font-size:12px">${esc(c.code)}</span></td><td>${KS.fmtDate(c.issued_at)}</td><td><span class="tag ${c.revoked ? 'r' : 'g'}">${c.revoked ? 'Shfuqizuar' : 'E vlefshme'}</span>${c.revoked_reason ? `<div class="note">${esc(c.revoked_reason)}</div>` : ''}</td><td>${c.revoked ? '' : `<button class="btn sm danger" data-act="c-revoke" data-id="${c.id}">Shfuqizo</button>`}</td></tr>`).join('') || '<tr><td colspan="5">Asnjë certifikatë.</td></tr>'}</table></div></div>`);
  }, { role: 'admin' });
  A['c-revoke'] = (el) => KS.formModal({ title: 'Shfuqizo certifikatën', fields: [{ name: 'reason', label: 'Arsyeja', type: 'textarea', rows: 3, required: true }], submitText: 'Shfuqizo', onSubmit: async (v) => { await KS.rpc('admin_revoke_certificate', { p_cert: el.dataset.id, p_reason: v.reason }); KS.render(); } });

  /* ---------- CILËSIMET ---------- */
  KS.route('/a/config', async () => {
    const c = await KS.q(KS.sb.from('exam_config').select('*').eq('id', 1).single());
    const f = (n, l, min, max, step = 1) => `<label>${l}</label><input name="${n}" type="number" min="${min}" max="${max}" step="${step}" value="${c[n]}" required>`;
    KS.setView(`<h1>Cilësimet e provimit</h1><p class="sub">Ndryshimet vlejnë për përpjekjet e reja. Çdo ndryshim regjistrohet.</p><div class="card" style="max-width:560px"><form data-form="config">
    ${f('exam_question_count', 'Pyetje në provimin zyrtar', 5, 200)}${f('exam_minutes', 'Kohëzgjatja e provimit (minuta)', 5, 240)}${f('practice_question_count', 'Pyetje në ushtrim', 5, 100)}${f('practice_minutes', 'Kohëzgjatja e ushtrimit (minuta)', 5, 240)}
    ${f('pass_percent', 'Pragu i kalimit (%)', 1, 100, 0.5)}${f('max_official_attempts', 'Numri maksimal i përpjekjeve zyrtare', 1, 20)}${f('retake_wait_days', 'Ditë pritjeje mes përpjekjeve', 0, 365)}
    <button class="btn">Ruaj</button></form></div>`);
  }, { role: 'admin' });
  KS.forms.config = async (f) => {
    const v = Object.fromEntries(new FormData(f)); const row = {}; Object.keys(v).forEach((k) => (row[k] = Number(v[k])));
    await KS.q(KS.sb.from('exam_config').update(row).eq('id', 1)); KS.toast('Cilësimet u ruajtën.', 'good');
  };

  /* ---------- REGJISTRI ---------- */
  KS.route('/a/audit', async () => {
    const rows = await KS.q(KS.sb.from('audit_log').select('*').order('created_at', { ascending: false }).limit(300));
    const ids = [...new Set(rows.map((r) => r.actor_id).filter(Boolean))];
    const profs = ids.length ? await KS.q(KS.sb.from('profiles').select('id,full_name,email').in('id', ids)) : [];
    const pm = Object.fromEntries(profs.map((p) => [p.id, p]));
    KS.setView(`<h1>Regjistri i veprimeve</h1><p class="sub">Çdo veprim administrativ dhe çdo provim zyrtar regjistrohen. Regjistri nuk mund të ndryshohet ose fshihet.</p><div class="card"><div class="tablewrap"><table><tr><th>Koha</th><th>Kush</th><th>Veprimi</th><th>Objekti</th></tr>${rows.map((r) => `<tr><td style="white-space:nowrap">${KS.fmt(r.created_at)}</td><td>${r.actor_id ? esc((pm[r.actor_id] || {}).full_name || (pm[r.actor_id] || {}).email || r.actor_id.slice(0, 8)) : 'sistemi'}</td><td><span class="tag b">${esc(r.action)}</span></td><td class="note">${esc(String(r.target || '').slice(0, 40))}${r.meta ? ' · ' + esc(JSON.stringify(r.meta)).slice(0, 120) : ''}</td></tr>`).join('')}</table></div></div>`);
  }, { role: 'admin' });
})();
