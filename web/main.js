/* Hyrja, regjistrimi, guaska e aplikacionit, ruteri dhe nisja. */
(function () {
  'use strict';
  const KS = window.KS; const { $, esc } = KS;
  const isAdmin = () => KS.me && (KS.me.role === 'admin' || KS.me.role === 'super_admin');
  const isSuper = () => KS.me && KS.me.role === 'super_admin';
  KS.isAdmin = isAdmin; KS.isSuper = isSuper;

  const NAV_TEACHER = [['/', 'Ballina'], ['/lessons', 'Mësimet'], ['/practice', 'Ushtrim'], ['/exam', 'Provimi'], ['/certs', 'Certifikata'], ['/profile', 'Profili']];
  const NAV_ADMIN = [['/a', 'Pasqyra'], ['/a/users', 'Përdorues'], ['/a/lessons', 'Mësime'], ['/a/questions', 'Pyetje'], ['/a/sessions', 'Sesione'], ['/a/attempts', 'Përpjekje'], ['/a/certs', 'Certifikata'], ['/a/config', 'Cilësime'], ['/a/audit', 'Regjistri'], ['/profile', 'Llogaria']];

  /* ---------- AUTH ---------- */
  function renderAuth(mode, msg) {
    KS.state.authMode = mode;
    const err = msg ? `<div class="err">${esc(msg)}</div>` : '';
    let body;
    if (mode === 'signup') {
      body = `<h1>Regjistrim</h1><p class="sub">Krijoni llogarinë tuaj si kandidat (mësimdhënës i ri).</p>${err}
      <form data-form="signup"><label>Emri dhe mbiemri *</label><input name="full_name" required maxlength="120" autocomplete="name">
      <label>Email *</label><input name="email" type="email" required autocomplete="email">
      <label>Komuna *</label><select name="municipality" required><option value="">— zgjidhni —</option>${KS.MUNICIPALITIES.map((m) => `<option>${esc(m)}</option>`).join('')}</select>
      <label>Profili i diplomës *</label><select name="subject_profile" required><option value="">— zgjidhni —</option>${KS.PROFILES.map((m) => `<option>${esc(m)}</option>`).join('')}</select>
      <label>Fjalëkalimi * (min. 10 karaktere, shkronjë e madhe, e vogël dhe numër)</label><input name="password" type="password" required minlength="10" autocomplete="new-password">
      <label>Përsërit fjalëkalimin *</label><input name="password2" type="password" required autocomplete="new-password">
      <label class="chkline"><input type="checkbox" name="consent" required> Pranoj që të dhënat e mia personale përpunohen për qëllim të licencimit, sipas ligjit për mbrojtjen e të dhënave personale.</label>
      <button class="btn" style="width:100%">Krijo llogarinë</button></form>
      <p class="note" style="margin-top:14px">Keni llogari? <a href="#" data-act="auth-login">Hyni</a></p>`;
    } else if (mode === 'forgot') {
      body = `<h1>Rivendos fjalëkalimin</h1><p class="sub">Do t'ju dërgojmë një lidhje në email.</p>${err}
      <form data-form="forgot"><label>Email</label><input name="email" type="email" required><button class="btn" style="width:100%">Dërgo lidhjen</button></form>
      <p class="note" style="margin-top:14px"><a href="#" data-act="auth-login">← Kthehu te hyrja</a></p>`;
    } else {
      body = `<h1>Hyrje</h1><p class="sub">${esc(KS.cfg.SITE_NAME || '')}</p>${err}
      <form data-form="login"><label>Email</label><input name="email" type="email" required autocomplete="username">
      <label>Fjalëkalimi</label><input name="password" type="password" required autocomplete="current-password">
      <button class="btn" style="width:100%">Hyr</button></form>
      <p class="note" style="margin-top:14px"><a href="#" data-act="auth-forgot">Keni harruar fjalëkalimin?</a></p>
      <p class="note">Kandidat i ri? <a href="#" data-act="auth-signup">Regjistrohuni</a> · <a href="#/verify">Verifiko një certifikatë</a></p>`;
    }
    $('#app').innerHTML = `<div class="authbox card"><div class="authlogo ${KS.cfg.LOGO_WIDE ? 'wide' : ''}"><img src="${esc(KS.cfg.LOGO_URL || 'logo.svg')}" alt="">${KS.cfg.LOGO_WIDE ? '' : esc(KS.cfg.SITE_NAME || '')}</div><div class="note" style="margin:-6px 0 14px;font-weight:600">${esc(KS.cfg.SITE_NAME || '')}</div>${body}</div><div class="footer">${esc(KS.cfg.SITE_NAME || '')}</div>`;
  }
  KS.actions['auth-login'] = () => renderAuth('login');
  KS.actions['auth-signup'] = () => renderAuth('signup');
  KS.actions['auth-forgot'] = () => renderAuth('forgot');

  const strongPw = (p) => typeof p === 'string' && p.length >= 10 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p);

  KS.forms.login = async (f) => {
    const v = Object.fromEntries(new FormData(f)); const btn = f.querySelector('button'); btn.disabled = true;
    const { error } = await KS.sb.auth.signInWithPassword({ email: v.email.trim(), password: v.password });
    btn.disabled = false;
    if (error) return renderAuth('login', KS.cleanErr(error));
  };
  KS.forms.signup = async (f) => {
    const v = Object.fromEntries(new FormData(f));
    if (v.password !== v.password2) return renderAuth('signup', 'Fjalëkalimet nuk përputhen.');
    if (!strongPw(v.password)) return renderAuth('signup', 'Fjalëkalimi duhet të ketë min. 10 karaktere, shkronjë të madhe, të vogël dhe numër.');
    const { data, error } = await KS.sb.auth.signUp({
      email: v.email.trim(), password: v.password,
      options: { data: { full_name: v.full_name.trim(), municipality: v.municipality, subject_profile: v.subject_profile }, emailRedirectTo: location.origin + location.pathname },
    });
    if (error) return renderAuth('signup', KS.cleanErr(error));
    if (!data.session) {
      $('#app').innerHTML = `<div class="authbox card"><h1>Kontrolloni emailin</h1><div class="okmsg">Ju dërguam një lidhje konfirmimi te <b>${esc(v.email)}</b>. Klikoni lidhjen për të aktivizuar llogarinë, pastaj hyni.</div><a class="btn" href="#" data-act="auth-login">Te hyrja</a></div>`;
    }
  };
  KS.forms.forgot = async (f) => {
    const v = Object.fromEntries(new FormData(f));
    await KS.sb.auth.resetPasswordForEmail(v.email.trim(), { redirectTo: location.origin + location.pathname });
    // mesazh i njëjtë pavarësisht nëse emaili ekziston (nuk zbulohen llogaritë)
    $('#app').innerHTML = `<div class="authbox card"><h1>Kërkesa u dërgua</h1><div class="okmsg">Nëse ky email ka llogari, do të merrni një lidhje për rivendosje.</div><a class="btn" href="#" data-act="auth-login">Te hyrja</a></div>`;
  };

  function renderPwForm(kind) {
    const title = kind === 'recovery' ? 'Vendosni fjalëkalim të ri' : 'Ndryshoni fjalëkalimin e përkohshëm';
    const extra = kind === 'force' ? '<div class="warn">Llogaria juaj u krijua me fjalëkalim të përkohshëm. Për siguri, duhet ta ndryshoni tani.</div>' : '';
    $('#app').innerHTML = `<div class="authbox card"><h1>${title}</h1>${extra}<div id="pwerr"></div>
    <form data-form="setpw"><label>Fjalëkalimi i ri (min. 10 karaktere, shkronjë e madhe, e vogël, numër)</label><input name="p1" type="password" required minlength="10" autocomplete="new-password">
    <label>Përsërit</label><input name="p2" type="password" required autocomplete="new-password"><button class="btn" style="width:100%">Ruaj</button></form>
    <p class="note" style="margin-top:12px"><a href="#" data-act="logout">Dil</a></p></div>`;
  }
  KS.forms.setpw = async (f) => {
    const v = Object.fromEntries(new FormData(f));
    const show = (m) => ($('#pwerr').innerHTML = `<div class="err">${esc(m)}</div>`);
    if (v.p1 !== v.p2) return show('Fjalëkalimet nuk përputhen.');
    if (!strongPw(v.p1)) return show('Fjalëkalimi është i dobët.');
    const { error } = await KS.sb.auth.updateUser({ password: v.p1 });
    if (error) return show(KS.cleanErr(error));
    await KS.rpc('complete_password_change');
    KS.state.recovery = false; KS.me = null; await refresh(true);
    KS.toast('Fjalëkalimi u ndryshua.', 'good');
  };

  KS.actions.logout = async () => { await KS.sb.auth.signOut(); KS.me = null; location.hash = '#/'; renderAuth('login'); };

  /* ---------- GUASKA ---------- */
  function renderShell() {
    const nav = isAdmin() ? NAV_ADMIN.concat(isSuper() ? [['/a/admins', 'Administratorët']] : []) : NAV_TEACHER;
    const roleTag = KS.me.role === 'super_admin' ? 'Super-administrator' : KS.me.role === 'admin' ? 'Administrator' : 'Kandidat';
    const links = nav.map(([p, l]) => `<a href="#${p}" data-path="${p}">${l}</a>`).join('');
    const logo = esc(KS.cfg.LOGO_URL || 'logo.svg');
    const brand = KS.cfg.LOGO_WIDE ? `<img class="logo-wide" src="${logo}" alt="${esc(KS.cfg.SITE_NAME || '')}">` : `<img src="${logo}" alt="">${esc(KS.cfg.SITE_NAME || 'Platforma')}`;
    const head = (inner) => `<header class="top"><a class="brand" href="#/">${brand}</a>${inner}
      <span class="who">${esc(KS.me.full_name || KS.me.email)} · ${roleTag}</span><button class="btn sm sec" data-act="logout">Dil</button></header>`;
    $('#app').innerHTML = isAdmin()
      ? `${head('')}<div class="layout"><nav class="side" id="mainnav" aria-label="Menyja kryesore">${links}</nav><main id="view"></main></div><div class="footer">${esc(KS.cfg.SITE_NAME || '')}</div>`
      : `${head(`<nav class="main" id="mainnav" aria-label="Menyja kryesore">${links}</nav>`)}<main id="view"></main><div class="footer">${esc(KS.cfg.SITE_NAME || '')}</div>`;
  }
  function markNav(path) {
    let best = null;
    KS.$$('#mainnav a').forEach((a) => { a.classList.remove('on'); const p = a.dataset.path; if (path === p || (p !== '/' && path.startsWith(p + '/'))) { if (!best || p.length > best.dataset.path.length) best = a; } });
    if (best) best.classList.add('on');
  }

  /* ---------- RUTERI ---------- */
  let renderToken = 0;
  const renderOnce = async () => {
    const h = KS.parseHash();
    if (!KS.me) {
      if (h.segs[0] === 'verify') return KS.renderPublicVerify(h.query.code || '');
      return renderAuth(KS.state.authMode || 'login');
    }
    if (!$('#view')) renderShell();
    let m = KS.matchRoute(h.segs);
    if (h.segs.length === 0 && isAdmin()) { location.replace('#/a'); return; }
    if (!m) m = KS.matchRoute(isAdmin() ? ['a'] : []);
    const { route, params } = m;
    if (route.role === 'admin' && !isAdmin()) { location.replace('#/'); return; }
    if (route.role === 'super' && !isSuper()) { location.replace('#/a'); return; }
    if (route.role === 'teacher' && isAdmin()) { location.replace('#/a'); return; }
    markNav('/' + h.segs.join('/'));
    const tok = ++renderToken;
    KS.loading();
    try { await route.handler(params, h.query, () => tok === renderToken); }
    catch (e) { if (tok === renderToken) KS.setView(`<div class="card"><h2>Ndodhi një gabim</h2><div class="err">${esc(KS.cleanErr(e))}</div><a class="btn sec" href="#/">Kthehu</a></div>`); }
  };

  // Navigimet vihen në radhë: një faqe e vjetër nuk mund të mbishkruajë një të re kur rrjeti është i ngadaltë.
  let busy = false, again = false;
  KS.render = async () => {
    if (busy) { again = true; return; }
    busy = true;
    try { do { again = false; await renderOnce(); } while (again); }
    finally { busy = false; }
  };

  /* ---------- PROFILI I LLOGARISË (i përbashkët) ---------- */
  KS.refreshProfile = async () => {
    const { data } = await KS.sb.from('profiles').select('*').eq('id', KS.me.id).single();
    if (data) KS.me = data;
  };

  /* ---------- NISJA ---------- */
  let refreshing = false, rtimer;
  async function refresh(force) {
    if (refreshing) return; refreshing = true;
    try {
      const { data: { session } } = await KS.sb.auth.getSession();
      if (!session) { KS.me = null; await KS.render(); return; }
      if (KS.me && KS.me.id === session.user.id && !force && !KS.state.recovery) return;
      const { data: p, error } = await KS.sb.from('profiles').select('*').eq('id', session.user.id).single();
      if (error || !p) { await KS.sb.auth.signOut(); KS.me = null; return renderAuth('login', 'Profili nuk u gjet. Kontaktoni administratorin.'); }
      if (!p.is_active) { await KS.sb.auth.signOut(); KS.me = null; return renderAuth('login', 'Llogaria juaj është çaktivizuar.'); }
      KS.me = p;
      if (KS.state.recovery) return renderPwForm('recovery');
      if (p.must_change_password) return renderPwForm('force');
      renderShell(); await KS.render();
    } finally { refreshing = false; }
  }
  KS.refresh = refresh;

  // Dalje automatike pas 30 min pasivitet për administratorët (jo gjatë provimit)
  let lastActive = Date.now();
  ['click', 'keydown', 'mousemove', 'touchstart'].forEach((ev) => document.addEventListener(ev, () => (lastActive = Date.now()), { passive: true }));
  setInterval(async () => {
    if (KS.me && isAdmin() && Date.now() - lastActive > 30 * 60 * 1000) { KS.toast('U çkyçët për shkak të pasivitetit.'); await KS.actions.logout(); }
  }, 60 * 1000);

  function init() {
    if (!window.supabase || /YOUR-/.test(KS.cfg.SUPABASE_URL || '') || /YOUR-/.test(KS.cfg.SUPABASE_ANON_KEY || '')) {
      $('#app').innerHTML = `<div class="authbox card"><h1>Konfigurimi mungon</h1><p>Plotësoni <code>SUPABASE_URL</code> dhe <code>SUPABASE_ANON_KEY</code> te <code>config.js</code>. Shih README.md.</p></div>`;
      return;
    }
    KS.sb = window.supabase.createClient(KS.cfg.SUPABASE_URL, KS.cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    KS.sb.auth.onAuthStateChange((event) => {
      if (event === 'TOKEN_REFRESHED') return;
      if (event === 'PASSWORD_RECOVERY') KS.state.recovery = true;
      if (event === 'SIGNED_OUT') KS.me = null;
      clearTimeout(rtimer); rtimer = setTimeout(() => refresh(event === 'PASSWORD_RECOVERY' || event === 'SIGNED_OUT'), 60);
    });
    window.addEventListener('hashchange', () => KS.render());
    refresh();
  }
  document.addEventListener('DOMContentLoaded', init);
})();
