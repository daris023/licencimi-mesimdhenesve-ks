/* Ndihmës të përbashkët: DOM, njoftime, modale, formularë, ruter. */
(function () {
  'use strict';
  const KS = (window.KS = { cfg: window.APP_CONFIG || {}, me: null, sb: null, routes: [], actions: {}, forms: {}, state: {} });

  KS.$ = (s, r = document) => r.querySelector(s);
  KS.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  KS.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const esc = KS.esc;
  KS.fmt = (d) => (d ? new Date(d).toLocaleString('sq-AL', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
  KS.fmtDate = (d) => (d ? new Date(d).toLocaleDateString('sq-AL', { dateStyle: 'medium' }) : '—');
  KS.toLocalInput = (iso) => { if (!iso) return ''; const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  KS.fromLocalInput = (v) => (v ? new Date(v).toISOString() : null);

  KS.MUNICIPALITIES = ['Deçan', 'Dragash', 'Ferizaj', 'Fushë Kosovë', 'Gjakovë', 'Gjilan', 'Gllogoc', 'Graçanicë', 'Hani i Elezit', 'Istog', 'Junik', 'Kaçanik', 'Kamenicë', 'Klinë', 'Kllokot', 'Leposaviq', 'Lipjan', 'Malishevë', 'Mamushë', 'Mitrovicë', 'Mitrovicë e Veriut', 'Novobërdë', 'Obiliq', 'Partesh', 'Pejë', 'Podujevë', 'Prishtinë', 'Prizren', 'Rahovec', 'Ranillug', 'Shtërpcë', 'Shtime', 'Skënderaj', 'Suharekë', 'Viti', 'Vushtrri', 'Zubin Potok', 'Zveçan'];
  KS.PROFILES = ['Arsim parashkollor', 'Arsim fillor (klasat 1–5)', 'Gjuhë shqipe dhe letërsi', 'Matematikë', 'Fizikë', 'Kimi', 'Biologji', 'Histori', 'Gjeografi', 'Gjuhë angleze', 'Gjuhë gjermane', 'Informatikë', 'Arsim fizik', 'Art figurativ', 'Muzikë', 'Pedagogji / Psikologji', 'Tjetër'];

  KS.cleanErr = (e) => {
    const m = (e && (e.message || e.error_description)) || String(e || 'Gabim i panjohur');
    const map = {
      'Invalid login credentials': 'Email ose fjalëkalim i gabuar.',
      'Email not confirmed': 'Emaili nuk është konfirmuar. Kontrolloni kutinë tuaj postare.',
      'User already registered': 'Ky email është tashmë i regjistruar.',
      'Failed to fetch': 'Nuk ka lidhje me serverin. Provoni përsëri.',
      'Password should be at least': 'Fjalëkalimi është shumë i shkurtër.',
    };
    for (const k in map) if (m.includes(k)) return map[k];
    return m.replace(/^.*?exception:\s*/i, '');
  };

  KS.toast = (msg, type = '') => {
    const t = document.createElement('div');
    t.className = 'toast ' + type; t.textContent = msg;
    KS.$('#toasts').appendChild(t);
    setTimeout(() => t.remove(), type === 'bad' ? 7000 : 3800);
  };
  KS.fail = (e) => KS.toast(KS.cleanErr(e), 'bad');

  KS.rpc = async (name, args) => {
    const { data, error } = await KS.sb.rpc(name, args || {});
    if (error) throw new Error(KS.cleanErr(error));
    return data;
  };
  KS.q = async (promise) => { const { data, error } = await promise; if (error) throw new Error(KS.cleanErr(error)); return data; };

  /* URL të nënshkruara (1 orë) për skedarët privatë të mësimeve */
  KS.signedUrls = async (paths) => {
    const list = (paths || []).filter(Boolean);
    if (!list.length) return {};
    const { data, error } = await KS.sb.storage.from('lesson-files').createSignedUrls(list, 3600);
    if (error) throw error;
    return Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
  };

  /* ---------- MODAL ---------- */
  KS.modal = (html, onMount) => {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(ov);
    const close = () => ov.remove();
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
    if (onMount) onMount(ov.firstElementChild, close);
    return close;
  };

  /* Formular i përgjithshëm brenda modalit.
     fields: [{name,label,type,options,required,help,rows,min,max}] */
  KS.formModal = ({ title, fields, values = {}, submitText = 'Ruaj', onSubmit, intro = '' }) => {
    const html = `<h2>${esc(title)}</h2>${intro ? `<p class="note">${intro}</p>` : ''}<div id="fmerr"></div>
    <form id="fmform" autocomplete="off">${fields.map((f) => {
      const v = values[f.name] ?? '';
      const req = f.required ? 'required' : '';
      let ctl;
      if (f.type === 'textarea') ctl = `<textarea name="${f.name}" rows="${f.rows || 6}" ${req}>${esc(v)}</textarea>`;
      else if (f.type === 'select') ctl = `<select name="${f.name}" ${req}>${f.options.map((o) => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>`;
      else if (f.type === 'checkbox') return `<label class="chkline"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}> ${esc(f.label)}</label>`;
      else ctl = `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" ${req} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.maxlength ? `maxlength="${f.maxlength}"` : ''}>`;
      return `<label>${esc(f.label)}${f.required ? ' *' : ''}</label>${ctl}${f.help ? `<div class="note" style="margin:-8px 0 10px">${esc(f.help)}</div>` : ''}`;
    }).join('')}
    <div class="row" style="margin-top:8px"><button class="btn" type="submit">${esc(submitText)}</button><button class="btn sec" type="button" data-close>Anulo</button></div></form>`;
    KS.modal(html, (box, close) => {
      box.querySelector('[data-close]').onclick = close;
      const form = box.querySelector('#fmform');
      form.onsubmit = async (e) => {
        e.preventDefault();
        const out = {};
        fields.forEach((f) => { const el = form.elements[f.name]; out[f.name] = f.type === 'checkbox' ? el.checked : f.type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value; });
        const btn = form.querySelector('[type=submit]'); btn.disabled = true;
        try { await onSubmit(out); close(); }
        catch (err) { box.querySelector('#fmerr').innerHTML = `<div class="err">${esc(KS.cleanErr(err))}</div>`; btn.disabled = false; }
      };
      const first = form.querySelector('input,textarea,select'); if (first) first.focus();
    });
  };

  KS.confirm = (message, okText = 'Po, vazhdo') => new Promise((resolve) => {
    KS.modal(`<h2>Konfirmo</h2><p>${esc(message)}</p><div class="row"><button class="btn danger" data-ok>${esc(okText)}</button><button class="btn sec" data-no>Anulo</button></div>`, (box, close) => {
      box.querySelector('[data-ok]').onclick = () => { close(); resolve(true); };
      box.querySelector('[data-no]').onclick = () => { close(); resolve(false); };
    });
  });

  /* ---------- RUTERI ---------- */
  KS.route = (pattern, handler, opts = {}) => KS.routes.push({ pattern, handler, parts: pattern.split('/').filter(Boolean), ...opts });

  KS.parseHash = () => {
    const raw = location.hash.replace(/^#/, '') || '/';
    const [path, qs] = raw.split('?');
    const params = {}; new URLSearchParams(qs || '').forEach((v, k) => (params[k] = v));
    return { path: path || '/', segs: (path || '/').split('/').filter(Boolean), query: params };
  };

  KS.matchRoute = (segs) => {
    for (const r of KS.routes) {
      if (r.parts.length !== segs.length) continue;
      const p = {};
      let ok = true;
      for (let i = 0; i < r.parts.length; i++) {
        if (r.parts[i].startsWith(':')) p[r.parts[i].slice(1)] = decodeURIComponent(segs[i]);
        else if (r.parts[i] !== segs[i]) { ok = false; break; }
      }
      if (ok) return { route: r, params: p };
    }
    return null;
  };

  KS.go = (hash) => { if (location.hash === hash) KS.render(); else location.hash = hash; };

  KS.setView = (html) => { const v = KS.$('#view'); if (v) { v.innerHTML = html; window.scrollTo(0, 0); } };
  KS.loading = () => KS.setView('<div class="boot">Duke u ngarkuar…</div>');

  // delegim ngjarjesh
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    const fn = KS.actions[t.dataset.act];
    if (fn) { e.preventDefault(); Promise.resolve(fn(t, e)).catch(KS.fail); }
  });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-form]');
    if (!f) return;
    const fn = KS.forms[f.dataset.form];
    if (fn) { e.preventDefault(); Promise.resolve(fn(f, e)).catch(KS.fail); }
  });
  KS.pager = (page, total, per, act) => {
    const pages = Math.max(1, Math.ceil(total / per));
    return `<div class="pager"><span class="note">Faqja ${page + 1} / ${pages} · ${total} rezultate</span>
      <button class="btn sm sec" data-act="${act}" data-p="${page - 1}" ${page <= 0 ? 'disabled' : ''}>←</button>
      <button class="btn sm sec" data-act="${act}" data-p="${page + 1}" ${page + 1 >= pages ? 'disabled' : ''}>→</button></div>`;
  };
})();
