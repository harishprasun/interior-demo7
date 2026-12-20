/* Website editor (admin dashboard). Runs entirely in the browser.
   - Drafts are kept on this device (localStorage + IndexedDB for media) until published.
   - Publish commits data/overrides/<slug>.json and media/<slug>/* to the GitHub repository.
   - Login is checked against SHA-256 hashes. On a static website this is a deterrent, not real security:
     the GitHub publishing key is what actually protects the live site. */
(function () {
  'use strict';
  var S = window.SITE, T = window.TENANTS || {}, PAGES = window.SITE_PAGES || [];
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var SLUG_RE = /^[a-z0-9-]{2,40}$/, HEX = /^#[0-9a-f]{6}$/i;
  var HIST_MAX = 3;

  /* ---------------- utils ---------------- */
  function sha256(s) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    });
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function toast(msg, ms) { var t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, ms || 3200); }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k]; else if (k === 'on') Object.keys(attrs.on).forEach(function (ev) { n.addEventListener(ev, attrs.on[ev]); });
      else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function fmtBytes(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB'; }
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  var RATIOS = [[1, 1], [4, 3], [3, 4], [3, 2], [2, 3], [16, 9], [9, 16], [4, 5], [5, 4], [12, 5], [21, 9], [16, 10]];
  function ratioTxt(w, h) {
    var r = w / h, m = RATIOS.filter(function (x) { return Math.abs(x[0] / x[1] - r) / r < 0.012; })[0];
    if (m) return m[0] + ':' + m[1];
    var g = gcd(w, h); return (w / g) <= 32 ? (w / g) + ':' + (h / g) : r.toFixed(2) + ':1';
  }

  /* ---------------- IndexedDB for pending media ---------------- */
  var dbp = new Promise(function (res, rej) {
    var r = indexedDB.open('site-editor', 1);
    r.onupgradeneeded = function () { r.result.createObjectStore('files'); };
    r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
  });
  function idb(mode, fn) { return dbp.then(function (db) { return new Promise(function (res, rej) { var tx = db.transaction('files', mode), st = tx.objectStore('files'), out = fn(st); tx.oncomplete = function () { res(out && out.result); }; tx.onerror = function () { rej(tx.error); }; }); }); }
  function putFile(path, blob) { return idb('readwrite', function (s) { s.put(blob, path); }); }
  function getFile(path) { return idb('readonly', function (s) { return s.get(path); }); }
  function delFile(path) { return idb('readwrite', function (s) { s.delete(path); }); }

  /* ---------------- state ---------------- */
  var session = null;           // {slug, role}
  var draft = null;             // overrides being edited
  var published = {};           // last published overrides
  var hist = {};                // sectionId -> {past:[], future:[]}
  var blobUrls = {};            // media path -> blob: URL (pending uploads)
  var frameWin = null, selected = null, curPage = 'home', width = 390;

  function emptyDraft() { return { business: {}, theme: {}, content: {}, images: {}, videos: {}, youtube: {}, hiddenSections: [], media: {} }; }
  function key(k) { return 'draft:' + session.slug + ':' + k; }
  function saveDraft() {
    try { localStorage.setItem(key('data'), JSON.stringify(draft)); localStorage.setItem(key('hist'), JSON.stringify(hist)); $('#save-state').textContent = 'Draft saved on this device'; }
    catch (e) { $('#save-state').textContent = 'Could not save draft (storage full)'; }
    updatePublishSummary();
  }
  function cfgFor(slug) { var c = clone(S.defaults); var t = T[slug] || {}; Object.keys(t).forEach(function (k) { c[k] = t[k]; }); return c; }
  function tenantConfig() { return cfgFor(session.slug); }

  /* ---------------- login ---------------- */
  $('#login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var slug = $('#l-slug').value.trim().toLowerCase(), pass = $('#l-pass').value, owner = $('#l-owner').checked, err = $('#login-error');
    err.hidden = true;
    if (!SLUG_RE.test(slug) || !T[slug]) { err.textContent = 'Unknown website ID.'; err.hidden = false; return; }
    if (!window.crypto || !crypto.subtle) { err.textContent = 'Please open the editor over https.'; err.hidden = false; return; }
    var attempts = +(sessionStorage.getItem('att') || 0);
    if (attempts >= 5) { err.textContent = 'Too many attempts. Close this tab and try again later.'; err.hidden = false; return; }
    sha256((owner ? 'owner' : slug) + ':' + pass).then(function (h) {
      var ok = owner ? h === S.ownerHash : (T[slug].adminHash && h === T[slug].adminHash);
      if (!ok) { sessionStorage.setItem('att', attempts + 1); err.textContent = 'Wrong password.'; err.hidden = false; return; }
      sessionStorage.removeItem('att');
      session = { slug: slug, role: owner ? 'owner' : 'customer' };
      sessionStorage.setItem('ed-session', JSON.stringify(session));
      start();
    });
  });
  $('#logout').addEventListener('click', function () { sessionStorage.removeItem('ed-session'); sessionStorage.removeItem('gh-token'); location.reload(); });

  /* ---------------- start ---------------- */
  function start() {
    $('#login').hidden = true; $('#app').hidden = false; requestAnimationFrame(fitCanvas);
    var cfg = tenantConfig();
    $('#tb-site').textContent = (cfg.business && cfg.business.name) || session.slug;
    $('#tb-role').textContent = session.role === 'owner' ? 'Owner' : 'Editor';
    $$('.owner-only').forEach(function (n) { n.hidden = session.role !== 'owner'; });
    $('#view-live').href = '../index.html?c=' + session.slug;
    try { hist = JSON.parse(localStorage.getItem(key('hist')) || '{}') || {}; } catch (e) { hist = {}; }
    var local = null; try { local = JSON.parse(localStorage.getItem(key('data')) || 'null'); } catch (e) {}
    var load = /^https?:$/.test(location.protocol)
      ? fetch('../data/overrides/' + session.slug + '.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })
      : Promise.resolve({});
    load.then(function (pub) {
      published = Object.assign(emptyDraft(), pub || {});
      draft = Object.assign(emptyDraft(), local || clone(published));
      return restoreBlobs();
    }).then(function () {
      buildPageSelect(); buildBusiness(); buildTheme(); buildPages(); renderQuota(); loadGh(); updatePublishSummary();
      openPage(new URLSearchParams(location.search).get('page') || 'home');
    });
  }
  function restoreBlobs() {
    var pend = Object.keys(draft.media || {}).filter(function (p) { return draft.media[p].pending; });
    return Promise.all(pend.map(function (p) { return getFile(p).then(function (b) { if (b) blobUrls[p] = URL.createObjectURL(b); else delete draft.media[p]; }); }));
  }

  /* ---------------- bridge used by the page inside the iframe ---------------- */
  function previewDraft() {
    var d = clone(draft);
    ['images', 'videos'].forEach(function (kind) {
      Object.keys(d[kind] || {}).forEach(function (k) { ['d', 't', 'm'].forEach(function (t) { var p = d[kind][k][t]; if (p && blobUrls[p]) d[kind][k][t] = blobUrls[p]; }); });
    });
    // owner menu settings preview
    return d;
  }
  window.AdminBridge = {
    getDraft: previewDraft,
    attach: function (win) {
      frameWin = win; var doc = win.document;
      doc.addEventListener('click', function (e) {
        var t = e.target.closest('[data-e],[data-e-img],[data-e-video],[data-e-yt]');
        if (e.target.closest('a,button,summary,form') || t) e.preventDefault();
        if (t) select(t);
        else if (e.target.closest('a[href]')) toast('Links are paused while editing. Use the page list at the top to switch pages.');
      }, true);
      doc.addEventListener('submit', function (e) { e.preventDefault(); }, true);
      buildSections();
      var keep = selected && selected.key, kind = selected && selected.kind; selected = null; showInspector(null);
      if (keep && kind !== 'text') { var n = doc.querySelector('[data-e-img="' + keep + '"],[data-e-video="' + keep + '"],[data-e-yt="' + keep + '"]'); if (n) select(n, true); }
      var y = +sessionStorage.getItem('ed-scroll') || 0; if (y) { win.scrollTo(0, y); sessionStorage.removeItem('ed-scroll'); }
    }
  };

  /* ---------------- pages / iframe ---------------- */
  function pageUrl(id) { var p = PAGES.filter(function (x) { return x.id === id; })[0]; return '../' + (p && p.path ? p.path + '/' : '') + 'index.html?c=' + session.slug + '&edit=1'; }
  function openPage(id) {
    if (!PAGES.some(function (p) { return p.id === id; })) id = 'home';
    curPage = id; $('#page-select').value = id;
    $('#frame').src = pageUrl(id);
  }
  function reloadFrame() { if (frameWin) sessionStorage.setItem('ed-scroll', frameWin.scrollY); $('#frame').src = pageUrl(curPage); }
  function buildPageSelect() {
    var sel = $('#page-select'), groups = {};
    PAGES.forEach(function (p) { (groups[p.group] = groups[p.group] || []).push(p); });
    sel.textContent = '';
    Object.keys(groups).forEach(function (g) {
      var og = el('optgroup', { label: g });
      groups[g].forEach(function (p) { og.appendChild(el('option', { value: p.id, text: p.title })); });
      sel.appendChild(og);
    });
    sel.addEventListener('change', function () { openPage(sel.value); });
  }
  $$('.dev').forEach(function (b) {
    b.addEventListener('click', function () {
      $$('.dev').forEach(function (x) { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      width = +b.getAttribute('data-w'); fitCanvas();
    });
  });
  function fitCanvas() {
    var stage = $('.stage'), c = $('#canvas'), avail = stage.clientWidth - 36, scale = Math.min(1, avail / width);
    c.style.width = width + 'px'; c.style.height = ((stage.clientHeight - 36) / scale) + 'px'; c.style.transform = 'scale(' + scale + ')';
  }
  window.addEventListener('resize', fitCanvas); setTimeout(fitCanvas, 0);

  /* ---------------- history (per section, 3 steps) ---------------- */
  function secOf(k) {
    if (!frameWin) return null;
    var n = frameWin.document.querySelector('[data-e="' + k + '"],[data-e-img="' + k + '"],[data-e-video="' + k + '"],[data-e-yt="' + k + '"]');
    var s = n && n.closest('[data-s]'); return s ? s.getAttribute('data-s') : null;
  }
  function snapshot(sec) {
    if (sec === 'business') return clone(draft.business);
    if (sec === 'theme') return clone(draft.theme);
    if (sec === 'pages') return { hiddenPages: clone(draft.hiddenPages || null), visiblePages: clone(draft.visiblePages || null) };
    var snap = { hidden: (draft.hiddenSections || []).indexOf(sec) > -1, content: {}, images: {}, videos: {}, youtube: {} };
    ['content', 'images', 'videos', 'youtube'].forEach(function (kind) {
      Object.keys(draft[kind] || {}).forEach(function (k) { if (k.indexOf(sec + '.') === 0) snap[kind][k] = clone(draft[kind][k]); });
    });
    return snap;
  }
  function restore(sec, snap) {
    if (sec === 'business') { draft.business = snap; buildBusiness(); return; }
    if (sec === 'theme') { draft.theme = snap; buildTheme(); return; }
    if (sec === 'pages') { if (snap.hiddenPages) draft.hiddenPages = snap.hiddenPages; else delete draft.hiddenPages; if (snap.visiblePages) draft.visiblePages = snap.visiblePages; else delete draft.visiblePages; buildPages(); return; }
    ['content', 'images', 'videos', 'youtube'].forEach(function (kind) {
      Object.keys(draft[kind] || {}).forEach(function (k) { if (k.indexOf(sec + '.') === 0) delete draft[kind][k]; });
      Object.keys(snap[kind]).forEach(function (k) { draft[kind][k] = snap[kind][k]; });
    });
    setHidden(sec, snap.hidden, true);
  }
  function record(sec) {
    var h = hist[sec] = hist[sec] || { past: [], future: [] };
    h.past.push(snapshot(sec)); if (h.past.length > HIST_MAX) h.past.shift(); h.future = [];
    updateUndoButtons();
  }
  function undo(sec) {
    var h = hist[sec]; if (!h || !h.past.length) return toast('Nothing to undo in this section.');
    h.future.push(snapshot(sec)); if (h.future.length > HIST_MAX) h.future.shift();
    restore(sec, h.past.pop()); afterHistory(sec);
  }
  function redo(sec) {
    var h = hist[sec]; if (!h || !h.future.length) return toast('Nothing to redo in this section.');
    h.past.push(snapshot(sec)); if (h.past.length > HIST_MAX) h.past.shift();
    restore(sec, h.future.pop()); afterHistory(sec);
  }
  function afterHistory(sec) { saveDraft(); updateUndoButtons(); if (sec === 'business' || sec === 'theme') applyLive(); else reloadFrame(); }
  function updateUndoButtons() {
    function upd(btnU, btnR, sec) { var h = hist[sec] || { past: [], future: [] }; if (btnU) btnU.disabled = !h.past.length; if (btnR) btnR.disabled = !h.future.length; }
    $$('[data-undo]').forEach(function (b) { upd(b, null, b.getAttribute('data-undo')); });
    $$('[data-redo]').forEach(function (b) { upd(null, b, b.getAttribute('data-redo')); });
    if (selected) {
      var s = selected.sec, h = hist[s] || { past: [], future: [] };
      $('#insp-undo').disabled = !h.past.length; $('#insp-redo').disabled = !h.future.length;
      $('#insp-hist').textContent = h.past.length + ' undo · ' + h.future.length + ' redo available';
    }
  }
  document.addEventListener('click', function (e) {
    var u = e.target.closest('[data-undo]'), r = e.target.closest('[data-redo]');
    if (u) undo(u.getAttribute('data-undo')); if (r) redo(r.getAttribute('data-redo'));
  });
  $('#insp-undo').addEventListener('click', function () { if (selected) undo(selected.sec); });
  $('#insp-redo').addEventListener('click', function () { if (selected) redo(selected.sec); });

  function applyLive() { if (frameWin && frameWin.TenantRuntime) frameWin.TenantRuntime.apply(previewDraft()); }

  /* ---------------- inspector ---------------- */
  function select(node, quiet) {
    var doc = frameWin.document;
    $$('.is-selected', doc).forEach(function (n) { n.classList.remove('is-selected'); if (n.hasAttribute('contenteditable')) n.removeAttribute('contenteditable'); });
    node.classList.add('is-selected');
    var secEl = node.closest('[data-s]');
    var kind = node.hasAttribute('data-e') ? 'text' : node.hasAttribute('data-e-img') ? 'image' : node.hasAttribute('data-e-video') ? 'video' : 'youtube';
    var k = node.getAttribute('data-e') || node.getAttribute('data-e-img') || node.getAttribute('data-e-video') || node.getAttribute('data-e-yt');
    selected = { node: node, key: k, kind: kind, sec: secEl ? secEl.getAttribute('data-s') : k.split('.').slice(0, 2).join('.'), dims: safeDims(node.getAttribute('data-dims')) };
    if (kind === 'text') inlineEdit(node);
    if (!quiet) switchTab('edit'); showInspector(selected);
  }
  function safeDims(s) { try { var d = JSON.parse(s || '{}'); return d; } catch (e) { return {}; } }
  function inlineEdit(node) {
    node.setAttribute('contenteditable', 'plaintext-only');
    if (node.contentEditable !== 'plaintext-only') node.setAttribute('contenteditable', 'true');
    node.focus();
    var started = false;
    node.oninput = function () {
      if (!started) { record(selected.sec); started = true; }
      draft.content[selected.key] = node.textContent.replace(/\s+/g, ' ').trim();
      $('#insp-textarea').value = draft.content[selected.key]; queueSave();
    };
    node.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); node.blur(); } };
    node.onpaste = function (e) { e.preventDefault(); var t = (e.clipboardData || frameWin.clipboardData).getData('text/plain'); frameWin.document.execCommand('insertText', false, t.replace(/\s+/g, ' ')); };
  }
  var saveT; function queueSave() { $('#save-state').textContent = 'Saving…'; clearTimeout(saveT); saveT = setTimeout(saveDraft, 400); }
  function showInspector(sel) {
    $('#insp-empty').hidden = !!sel; $('#insp').hidden = !sel; if (!sel) return;
    $('#insp-kind').textContent = { text: 'Text', image: 'Image', video: 'Video', youtube: 'Video testimonial' }[sel.kind];
    $('#insp-sec').textContent = sel.sec;
    $('#insp-text').hidden = sel.kind !== 'text'; $('#insp-img').hidden = !(sel.kind === 'image' || sel.kind === 'video'); $('#insp-yt').hidden = sel.kind !== 'youtube';
    $('#insp-sec-visible').checked = (draft.hiddenSections || []).indexOf(sel.sec) === -1;
    if (sel.kind === 'text') $('#insp-textarea').value = sel.node.textContent.trim();
    if (sel.kind === 'youtube') $('#insp-yt-url').value = draft.youtube[sel.key] || '';
    if (sel.kind === 'image' || sel.kind === 'video') renderSlots(sel);
    updateUndoButtons();
  }
  var taStarted = false;
  $('#insp-textarea').addEventListener('focus', function () { taStarted = false; });
  $('#insp-textarea').addEventListener('input', function () {
    if (!selected) return; if (!taStarted) { record(selected.sec); taStarted = true; }
    var v = this.value.replace(/\s+/g, ' ').trim(); draft.content[selected.key] = v; selected.node.textContent = v; queueSave();
  });
  $('#insp-yt-url').addEventListener('change', function () {
    if (!selected) return; var v = this.value.trim();
    if (v && !/^https:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)[A-Za-z0-9_-]{11}/.test(v)) { toast('Please paste a full YouTube video link.'); return; }
    record(selected.sec); if (v) draft.youtube[selected.key] = v; else delete draft.youtube[selected.key]; saveDraft(); reloadFrame();
  });
  $('#insp-sec-visible').addEventListener('change', function () { if (selected) { record(selected.sec); setHidden(selected.sec, !this.checked); saveDraft(); applyLive(); buildSections(); } });

  /* ---------------- sections panel ---------------- */
  function setHidden(sec, hide, silent) {
    var arr = draft.hiddenSections = (draft.hiddenSections || []).filter(function (s) { return s !== sec; });
    if (hide) arr.push(sec);
  }
  function buildSections() {
    var ul = $('#sec-list'); ul.textContent = '';
    if (!frameWin) return;
    var seen = {};
    $$('[data-s]', frameWin.document).forEach(function (n) {
      var id = n.getAttribute('data-s'); if (seen[id]) return; seen[id] = 1;
      var h = n.querySelector('h1,h2,.eyebrow'); var label = id.split('.').pop().replace(/-/g, ' ');
      var nice = (h && h.textContent.trim().slice(0, 40)) || label;
      var cb = el('input', { type: 'checkbox', 'aria-label': 'Show section ' + nice });
      cb.checked = (draft.hiddenSections || []).indexOf(id) === -1;
      cb.addEventListener('change', function () { record(id); setHidden(id, !cb.checked); saveDraft(); applyLive(); });
      var name = el('span', { class: 'nm', title: id, text: nice, on: { click: function () { n.scrollIntoView({ behavior: 'smooth', block: 'start' }); } } });
      var u = el('button', { class: 'a-btn sm', 'data-undo': id, title: 'Undo in this section', text: '↶' });
      var r = el('button', { class: 'a-btn sm', 'data-redo': id, title: 'Redo in this section', text: '↷' });
      ul.appendChild(el('li', {}, [name, u, r, el('label', { class: 'switch' }, [cb, el('span')])]));
    });
    updateUndoButtons();
  }

  /* ---------------- business panel ---------------- */
  var BIZ_FIELDS = [
    ['name', 'Business name', 80], ['initials', 'Logo initials (2-3 letters)', 3], ['tagline', 'Tagline', 160], ['designer', 'Principal designer', 80],
    ['phone', 'Phone (with country code)', 16, 'tel'], ['phoneDisplay', 'Phone as shown on site', 30], ['whatsapp', 'WhatsApp number (digits, with 91)', 16, 'wa'],
    ['email', 'Email', 120, 'email'], ['street', 'Street address', 200], ['address', 'Full address (shown on site)', 240], ['city', 'City', 60], ['state', 'State', 60],
    ['pincode', 'PIN code', 6, 'pin'], ['hours', 'Opening hours', 80], ['areas', 'Areas served (comma separated)', 600, 'list'],
    ['mapQuery', 'Map search text (for the embedded map)', 200], ['mapsUrl', 'Google Maps link', 500, 'url'],
    ['facebook', 'Facebook page', 300, 'url'], ['instagram', 'Instagram profile', 300, 'url'], ['youtube', 'YouTube channel', 300, 'url'], ['pinterest', 'Pinterest', 300, 'url'], ['linkedin', 'LinkedIn', 300, 'url']
  ];
  function validField(type, v) {
    if (!v) return true;
    if (type === 'tel' || type === 'wa') return /^\+?[0-9 ]{10,16}$/.test(v);
    if (type === 'email') return /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(v);
    if (type === 'url') return /^https:\/\/[^\s<>"]+$/.test(v);
    if (type === 'pin') return /^[0-9]{6}$/.test(v);
    return true;
  }
  function buildBusiness() {
    var f = $('#biz-form'); f.textContent = '';
    var base = tenantConfig().business || {}, cur = Object.assign({}, base, draft.business);
    BIZ_FIELDS.forEach(function (d) {
      var id = 'b-' + d[0], v = cur[d[0]]; if (Array.isArray(v)) v = v.join(', ');
      var inp = el(d[1].length > 40 || d[3] === 'list' ? 'textarea' : 'input', { id: id, maxlength: d[2], rows: 2 });
      inp.value = v || '';
      var started = false;
      inp.addEventListener('focus', function () { started = false; });
      inp.addEventListener('input', function () {
        var val = inp.value.trim(), ok = validField(d[3], val);
        inp.classList.toggle('bad', !ok); if (!ok) return;
        if (!started) { record('business'); started = true; }
        draft.business[d[0]] = d[3] === 'list' ? val.split(',').map(function (s) { return s.trim(); }).filter(Boolean) : (d[3] === 'tel' || d[3] === 'wa' ? val.replace(/\s/g, '') : val);
        queueSave(); applyLive();
      });
      f.appendChild(el('label', { for: id, text: d[1] })); f.appendChild(inp);
      if (d[3] === 'url') f.appendChild(el('p', { class: 'hint', text: 'Must start with https://' }));
    });
    updateUndoButtons();
  }

  /* ---------------- theme panel ---------------- */
  var COLORS = [['bg', 'Background'], ['surface', 'Cards'], ['ink', 'Text'], ['muted', 'Soft text'], ['accent', 'Accent'], ['accent2', 'Second accent'], ['dark', 'Dark bands']];
  function themeNow() { var t = Object.assign({}, S.defaults.theme, tenantConfig().theme || {}, draft.theme); return Object.assign({}, S.themes[t.preset] || S.themes['ivory-brass'], t); }
  function buildTheme() {
    var t = themeNow(), sel = $('#th-preset'); sel.textContent = '';
    Object.keys(S.themes).forEach(function (k) { sel.appendChild(el('option', { value: k, text: k.replace(/-/g, ' ') })); }); sel.value = t.preset;
    sel.onchange = function () { record('theme'); draft.theme = { preset: sel.value, fontHead: draft.theme.fontHead, fontBody: draft.theme.fontBody }; Object.keys(draft.theme).forEach(function (k) { if (!draft.theme[k]) delete draft.theme[k]; }); saveDraft(); buildTheme(); applyLive(); };
    var box = $('#th-colors'); box.textContent = '';
    COLORS.forEach(function (c) {
      var inp = el('input', { type: 'color', value: t[c[0]] });
      inp.addEventListener('focus', function () { inp._s = false; });
      inp.addEventListener('input', function () { if (!inp._s) { record('theme'); inp._s = true; } if (HEX.test(inp.value)) { draft.theme[c[0]] = inp.value; queueSave(); applyLive(); contrast(); } });
      box.appendChild(el('label', {}, [inp, c[1]]));
    });
    [['#th-head', 'fontHead'], ['#th-body', 'fontBody']].forEach(function (p) {
      var s = $(p[0]); s.textContent = '';
      S.fonts.forEach(function (f) { s.appendChild(el('option', { value: f, text: f })); }); s.value = t[p[1]];
      s.onchange = function () { record('theme'); draft.theme[p[1]] = s.value; saveDraft(); applyLive(); sample(); };
    });
    sample(); contrast(); updateUndoButtons();
  }
  function sample() { var t = themeNow(); $('.s-h').style.fontFamily = "'" + t.fontHead + "'"; $('.s-b').style.fontFamily = "'" + t.fontBody + "'"; }
  function lum(hex) { var c = [1, 3, 5].map(function (i) { var v = parseInt(hex.substr(i, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
  function cr(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
  function contrast() {
    var t = themeNow(), r = cr(t.ink, t.bg), r2 = cr(t.muted, t.bg), msg = $('#th-contrast');
    var ok = r >= 4.5 && r2 >= 4.5;
    msg.textContent = 'Readability: text ' + r.toFixed(1) + ':1, soft text ' + r2.toFixed(1) + ':1 ' + (ok ? '✓ good' : '⚠ below 4.5:1, text may be hard to read');
    msg.className = 'tiny ' + (ok ? 'okmsg' : 'error');
  }
  $('#th-reset').addEventListener('click', function () { record('theme'); draft.theme = {}; saveDraft(); buildTheme(); applyLive(); });

  /* ---------------- pages panel ---------------- */
  function pageVisible(id) {
    if (id === 'home') return true;
    var c = tenantConfig(), vp = draft.visiblePages || c.visiblePages, hp = draft.hiddenPages || c.hiddenPages || [];
    var top = id.split('/')[0], child = id.indexOf('/') > -1;
    if (Array.isArray(vp) && vp.length) return vp.indexOf(id) > -1 || (child && vp.indexOf(top + '/*') > -1);
    return hp.indexOf(id) === -1 && !(child && hp.indexOf(top + '/*') > -1);
  }
  function setPageVisible(id, on) {
    // store as explicit visible list so it overrides tenants.xlsx
    var list = PAGES.map(function (p) { return p.id; }).filter(function (p) { return p === id ? on : pageVisible(p); });
    draft.visiblePages = list; delete draft.hiddenPages;
  }
  function buildPages() {
    var box = $('#page-list'); box.textContent = ''; var groups = {};
    PAGES.forEach(function (p) { (groups[p.group] = groups[p.group] || []).push(p); });
    Object.keys(groups).forEach(function (g) {
      box.appendChild(el('p', { class: 'pg-group', text: g + ' (' + groups[g].length + ')' }));
      var ul = el('ul', { class: 'list small' });
      groups[g].forEach(function (p) {
        var kids = [el('span', { class: 'nm', text: p.title, title: p.id, on: { click: function () { openPage(p.id); } } }),
          el('button', { class: 'a-btn sm', text: 'Edit', on: { click: function () { openPage(p.id); } } })];
        if (session.role === 'owner' && p.id !== 'home') {
          var cb = el('input', { type: 'checkbox', 'aria-label': 'Show ' + p.title }); cb.checked = pageVisible(p.id);
          cb.addEventListener('change', function () { record('pages'); setPageVisible(p.id, cb.checked); saveDraft(); applyLive(); });
          kids.push(el('label', { class: 'switch' }, [cb, el('span')]));
        } else if (!pageVisible(p.id)) kids.push(el('span', { class: 'tiny muted', text: 'hidden' }));
        ul.appendChild(el('li', {}, kids));
      });
      box.appendChild(ul);
    });
    var shown = PAGES.filter(function (p) { return pageVisible(p.id); }).length;
    box.insertBefore(el('p', { class: 'tiny muted', text: shown + ' of ' + PAGES.length + ' pages visible.' }), box.firstChild);
    updateUndoButtons();
  }
  $('#pg-all').addEventListener('click', function () { record('pages'); delete draft.visiblePages; draft.hiddenPages = []; saveDraft(); buildPages(); applyLive(); });
  $('#pg-none').addEventListener('click', function () { record('pages'); draft.visiblePages = ['contact']; delete draft.hiddenPages; saveDraft(); buildPages(); applyLive(); });

  /* ---------------- media: quota ---------------- */
  function quota() {
    var q = Object.assign({}, S.quota), extra = tenantConfig().quota || {};
    return { images: q.images + (extra.images || 0), videos: q.videos + (extra.videos || 0), bytes: q.bytes + (extra.bytes || 0) };
  }
  function usage() {
    var u = { images: 0, videos: 0, bytes: 0 };
    Object.keys(draft.media || {}).forEach(function (p) { var m = draft.media[p]; u[m.type === 'video' ? 'videos' : 'images']++; u.bytes += m.bytes || 0; });
    return u;
  }
  function renderQuota() {
    var q = quota(), u = usage(), box = $('#quota'); box.textContent = '';
    [['images', 'Images', u.images, q.images, String], ['videos', 'Videos', u.videos, q.videos, String], ['bytes', 'Storage', u.bytes, q.bytes, fmtBytes]].forEach(function (r) {
      var pct = Math.min(100, r[2] / r[3] * 100), bar = el('div', { class: 'bar' + (pct >= 100 ? ' full' : pct > 80 ? ' warn' : '') }, [el('i')]);
      bar.firstChild.style.width = pct + '%';
      box.appendChild(el('p', { class: 'tiny', text: r[1] + ': ' + r[4](r[2]) + ' of ' + r[4](r[3]) }));
      box.appendChild(bar);
    });
    var list = $('#media-list'); list.textContent = '';
    Object.keys(draft.media || {}).forEach(function (p) {
      var m = draft.media[p];
      list.appendChild(el('li', {}, [el('span', { class: 'nm', text: p.split('/').pop(), title: p }), el('span', { class: 'tiny muted', text: fmtBytes(m.bytes) + (m.pending ? ' · not published' : '') })]));
    });
    if (!list.children.length) list.appendChild(el('li', { class: 'muted', text: 'No uploads yet.' }));
  }
  function canAdd(type, bytes) {
    var q = quota(), u = usage();
    if (type === 'video' ? u.videos + 1 > q.videos : u.images + 1 > q.images) return 'Your plan includes ' + (type === 'video' ? q.videos + ' videos' : q.images + ' images') + '. Extra media is billed; please contact your website provider to add more.';
    if (u.bytes + bytes > q.bytes) return 'This upload would go over your ' + fmtBytes(q.bytes) + ' storage. Extra storage is billed; please contact your website provider.';
    return '';
  }

  /* ---------------- media: slots, checks, auto-fix ---------------- */
  var TAG_NAME = { d: 'Laptop / desktop', t: 'Tablet', m: 'Mobile' };
  function renderSlots(sel) {
    var box = $('#insp-img'); box.textContent = '';
    var dims = sel.dims, tags = Object.keys(dims);
    if (!tags.length) tags = ['d'];
    var store = sel.kind === 'video' ? draft.videos : draft.images, cur = store[sel.key] || {};
    if (sel.kind === 'image') {
      var alt = el('input', { id: 'slot-alt', maxlength: 200 }); alt.value = cur.alt || (sel.node.tagName === 'IMG' ? sel.node.alt : (sel.node.querySelector('img') || {}).alt || '');
      alt.addEventListener('change', function () { record(sel.sec); (store[sel.key] = store[sel.key] || {}).alt = alt.value.trim(); if (!store[sel.key].d) { toast('Upload a new image to change its description.'); } saveDraft(); });
      box.appendChild(el('label', { for: 'slot-alt', text: 'Image description (for accessibility and Google)' })); box.appendChild(alt);
    }
    tags.forEach(function (t) {
      var need = dims[t] || dims.d, path = cur[t], src = path ? (blobUrls[path] || '../' + path) : currentSrc(sel, t);
      var prev = sel.kind === 'video' ? el('video', { src: src || false, muted: true, playsinline: true, controls: true, preload: 'metadata' }) : el('img', { src: src || false, alt: '' });
      var input = el('input', { type: 'file', accept: sel.kind === 'video' ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp', class: 'sr', id: 'up-' + t });
      var msg = el('div');
      input.addEventListener('change', function () { if (input.files[0]) handleUpload(sel, t, need, input.files[0], msg); input.value = ''; });
      box.appendChild(el('div', { class: 'slot' }, [
        el('div', { class: 'slot-h' }, [el('span', { text: TAG_NAME[t] }), el('label', { class: 'a-btn sm', for: 'up-' + t, text: 'Replace' })]),
        el('p', { class: 'need', text: 'Required: ' + need[0] + ' × ' + need[1] + ' px (' + ratioTxt(need[0], need[1]) + ')' }), prev, input, msg]));
    });
  }
  function currentSrc(sel, t) {
    var n = sel.node;
    if (sel.kind === 'video') { var v = n.querySelector('video'); return v && v.getAttribute('data-src-' + t); }
    if (n.tagName === 'IMG') return n.currentSrc || n.src;
    var s = t === 'm' ? n.querySelector('source[media*="600"]') : t === 't' ? n.querySelector('source[media*="1100"]') : null;
    return s ? s.srcset : (n.querySelector('img') || {}).src;
  }
  function handleUpload(sel, tag, need, file, msg) {
    msg.textContent = '';
    var isVid = sel.kind === 'video';
    var okType = isVid ? /^video\/(mp4|webm)$/.test(file.type) : /^image\/(jpeg|png|webp)$/.test(file.type);
    if (!okType) return showFix(msg, 'This file type is not supported.', [isVid ? 'Use an MP4 (H.264) or WebM video.' : 'Use a JPG, PNG or WebP image. iPhone HEIC photos: export as JPG first (Photos app > Share > Save as JPEG, or set Camera > Formats > Most Compatible).']);
    var max = isVid ? S.quota.maxVideoBytes : S.quota.maxImageBytes;
    if (file.size > max) return showFix(msg, 'File is ' + fmtBytes(file.size) + '. The limit is ' + fmtBytes(max) + '.', isVid ? videoAdvice(need) : imageAdvice(need));
    var url = URL.createObjectURL(file);
    if (isVid) {
      var v = document.createElement('video'); v.preload = 'metadata'; v.muted = true;
      v.onloadedmetadata = function () {
        var w = v.videoWidth, h = v.videoHeight;
        URL.revokeObjectURL(url);
        if (!w || !h) return showFix(msg, 'This video could not be read.', videoAdvice(need));
        if (Math.abs(w / h - need[0] / need[1]) > 0.02 || w < need[0] * 0.75) {
          return showFix(msg, 'Wrong video size: yours is ' + w + ' × ' + h + ' (' + ratioTxt(w, h) + '). This slot needs ' + need[0] + ' × ' + need[1] + ' (' + ratioTxt(need[0], need[1]) + ').', videoAdvice(need));
        }
        if (v.duration > 30) return showFix(msg, 'Video is ' + Math.round(v.duration) + ' seconds. Keep background videos under 30 seconds.', videoAdvice(need));
        commit(sel, tag, file, 'video', file.name.split('.').pop().toLowerCase() === 'webm' ? 'webm' : 'mp4', msg);
      };
      v.onerror = function () { showFix(msg, 'This video could not be read by the browser.', videoAdvice(need)); };
      v.src = url; return;
    }
    var img = new Image();
    img.onload = function () {
      var w = img.naturalWidth, h = img.naturalHeight, ratioOk = Math.abs(w / h - need[0] / need[1]) <= 0.02, bigEnough = w >= need[0] * 0.9 && h >= need[1] * 0.9;
      if (ratioOk && bigEnough) { resizeTo(img, need[0], need[1]).then(function (b) { URL.revokeObjectURL(url); commit(sel, tag, b, 'image', 'webp', msg); }); return; }
      var problem = !ratioOk ? 'Wrong shape: your image is ' + w + ' × ' + h + ' (' + ratioTxt(w, h) + '), this slot needs ' + need[0] + ' × ' + need[1] + ' (' + ratioTxt(need[0], need[1]) + ').'
        : 'Too small: your image is ' + w + ' × ' + h + '. This slot needs at least ' + need[0] + ' × ' + need[1] + ' to stay sharp.';
      var fixBtn = !ratioOk && bigEnoughForCrop(w, h, need) ? el('button', { class: 'a-btn sm', text: 'Auto-fix: crop to ' + ratioTxt(need[0], need[1]) + ' and resize', on: { click: function () {
        resizeTo(img, need[0], need[1]).then(function (b) { URL.revokeObjectURL(url); commit(sel, tag, b, 'image', 'webp', msg); });
      } } }) : null;
      showFix(msg, problem, imageAdvice(need), fixBtn);
    };
    img.onerror = function () { showFix(msg, 'This image could not be read.', imageAdvice(need)); };
    img.src = url;
  }
  function bigEnoughForCrop(w, h, need) { var r = need[0] / need[1], cw = Math.min(w, h * r); return cw >= need[0] * 0.9; }
  function resizeTo(img, W, H) {
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var r = W / H, sw = img.naturalWidth, sh = img.naturalHeight, cw = Math.min(sw, sh * r), ch = cw / r;
    var g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.drawImage(img, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
    return new Promise(function (res) { c.toBlob(function (b) { res(b); }, 'image/webp', 0.82); });
  }
  function imageAdvice(n) {
    return ['Use the Auto-fix button when it appears: it centre-crops and resizes for you, right here.',
      'Or resize on your phone or computer: free tools like squoosh.app, Canva (Resize) or Windows Photos (Crop > Aspect ratio ' + ratioTxt(n[0], n[1]) + ').',
      'Target exactly ' + n[0] + ' × ' + n[1] + ' pixels, JPG or WebP, under 4 MB.'];
  }
  function videoAdvice(n) {
    return ['Resize with the free HandBrake app: Dimensions > ' + n[0] + ' × ' + n[1] + ', crop to fill, Video codec H.264, quality RF 26-28.',
      'Or with ffmpeg:', 'ffmpeg -i input.mp4 -vf "scale=' + n[0] + ':' + n[1] + ':force_original_aspect_ratio=increase,crop=' + n[0] + ':' + n[1] + '" -c:v libx264 -crf 28 -an -movflags +faststart output.mp4',
      'Keep it under 50 MB and under 30 seconds. Background videos play without sound.'];
  }
  function showFix(box, problem, steps, btn) {
    box.textContent = '';
    var ol = el('ol'); steps.forEach(function (s) { ol.appendChild(/^ffmpeg/.test(s) ? el('li', {}, [el('pre', { text: s })]) : el('li', { text: s })); });
    box.appendChild(el('div', { class: 'fix' }, [el('b', { text: problem }), el('p', { text: 'How to fix it:' }), ol, btn || null]));
  }
  function commit(sel, tag, blob, type, ext, msg) {
    var err = canAdd(type, blob.size);
    if (err) return showFix(msg, err, ['Remove media you no longer use, or ask your provider to increase your allowance.']);
    var safeKey = sel.key.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    var path = 'media/' + session.slug + '/' + safeKey + '-' + tag + '-' + Date.now().toString(36) + '.' + ext;
    putFile(path, blob).then(function () {
      record(sel.sec);
      var store = type === 'video' ? draft.videos : draft.images;
      var old = (store[sel.key] || {})[tag];
      store[sel.key] = store[sel.key] || {};
      if (!store[sel.key].d && tag !== 'd') { /* keep desktop default if only tablet/mobile uploaded */ store[sel.key].d = deriveCurrent(sel); }
      store[sel.key][tag] = path;
      draft.media[path] = { type: type, bytes: blob.size, pending: true };
      if (old && draft.media[old] && draft.media[old].pending && !inUse(old)) { delete draft.media[old]; delFile(old); }
      blobUrls[path] = URL.createObjectURL(blob);
      saveDraft(); renderQuota(); reloadFrame();
      toast('✓ Uploaded (' + fmtBytes(blob.size) + ', ' + type + '). Publish to make it live.');
    });
  }
  function deriveCurrent(sel) {
    var s = currentSrc(sel, 'd') || ''; var root = new URL('../', location.href).href;
    var abs = new URL(s, frameWin.location.href).href; return abs.indexOf(root) === 0 ? abs.slice(root.length) : '';
  }
  function inUse(path) { return ['images', 'videos'].some(function (k) { return Object.keys(draft[k]).some(function (x) { var v = draft[k][x]; return v.d === path || v.t === path || v.m === path; }); }); }

  /* ---------------- tabs ---------------- */
  function switchTab(name) {
    $$('.tabs [role="tab"]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === name)); });
    $$('.panel').forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== name; });
    if (name === 'sections') buildSections(); if (name === 'media') renderQuota(); if (name === 'pages') buildPages();
  }
  $$('.tabs [role="tab"]').forEach(function (b) { b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); }); });
  $('#open-publish').addEventListener('click', function () { switchTab('publish'); });

  /* ---------------- publish to GitHub ---------------- */
  function loadGh() {
    var g = {}; try { g = JSON.parse(localStorage.getItem('gh-settings') || '{}'); } catch (e) {}
    $('#gh-owner').value = g.owner || ''; $('#gh-repo').value = g.repo || ''; $('#gh-branch').value = g.branch || 'main';
    $('#gh-token').value = sessionStorage.getItem('gh-token') || localStorage.getItem('gh-token') || '';
    $('#gh-remember').checked = !!localStorage.getItem('gh-token');
  }
  function finalDraft() {
    var d = clone(draft);
    Object.keys(d.media).forEach(function (p) { delete d.media[p].pending; });
    d.publishedAt = new Date().toISOString();
    return d;
  }
  function changed() { var a = clone(draft), b = clone(published); delete a.publishedAt; delete b.publishedAt; Object.keys(a.media || {}).forEach(function (p) { delete a.media[p].pending; }); return JSON.stringify(a) !== JSON.stringify(b); }
  function updatePublishSummary() {
    if (!draft) return;
    var pend = Object.keys(draft.media || {}).filter(function (p) { return draft.media[p].pending; }).length;
    $('#pub-summary').textContent = changed() ? 'You have unpublished changes' + (pend ? ' and ' + pend + ' new file(s)' : '') + '.' : 'Everything is published.';
  }
  function b64(buf) { var s = '', a = new Uint8Array(buf), i, ch = 0x8000; for (i = 0; i < a.length; i += ch) s += String.fromCharCode.apply(null, a.subarray(i, i + ch)); return btoa(s); }
  function gh(method, path, body, tok) {
    var g = ghCfg();
    return fetch('https://api.github.com/repos/' + encodeURIComponent(g.owner) + '/' + encodeURIComponent(g.repo) + '/contents/' + path.split('/').map(encodeURIComponent).join('/') + (method === 'GET' ? '?ref=' + encodeURIComponent(g.branch) : ''), {
      method: method, headers: { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: body ? JSON.stringify(body) : undefined, credentials: 'omit', referrerPolicy: 'no-referrer'
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok && !(method === 'GET' && r.status === 404)) throw new Error((j && j.message) || ('GitHub error ' + r.status)); return r.status === 404 ? null : j; }); });
  }
  function ghCfg() { return { owner: $('#gh-owner').value.trim(), repo: $('#gh-repo').value.trim(), branch: $('#gh-branch').value.trim() || 'main' }; }
  $('#gh-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var g = ghCfg(), tok = $('#gh-token').value.trim(), st = $('#pub-status'), btn = $('#pub-go');
    if (!/^[A-Za-z0-9-]{1,39}$/.test(g.owner) || !/^[A-Za-z0-9._-]{1,100}$/.test(g.repo) || !/^[A-Za-z0-9._\/-]{1,100}$/.test(g.branch)) { st.textContent = 'Check the account, repository and branch names.'; st.className = 'tiny error'; return; }
    if (!/^(ghp_|github_pat_)[A-Za-z0-9_]{20,}$/.test(tok)) { st.textContent = 'That does not look like a GitHub token.'; st.className = 'tiny error'; return; }
    localStorage.setItem('gh-settings', JSON.stringify(g));
    sessionStorage.setItem('gh-token', tok); if ($('#gh-remember').checked) localStorage.setItem('gh-token', tok); else localStorage.removeItem('gh-token');
    btn.disabled = true; st.className = 'tiny';
    var pend = Object.keys(draft.media).filter(function (p) { return draft.media[p].pending; });
    var i = 0;
    function next() {
      if (i >= pend.length) return Promise.resolve();
      var p = pend[i++]; st.textContent = 'Uploading media ' + i + ' of ' + pend.length + '…';
      return getFile(p).then(function (blob) { return blob.arrayBuffer(); })
        .then(function (buf) { return gh('PUT', p, { message: 'Media upload for ' + session.slug, content: b64(buf), branch: g.branch }, tok); })
        .then(function () { draft.media[p].pending = false; saveDraft(); return delFile(p); }).then(next);
    }
    next().then(function () {
      st.textContent = 'Saving changes…';
      var path = 'data/overrides/' + session.slug + '.json';
      return gh('GET', path, null, tok).then(function (cur) {
        var body = JSON.stringify(finalDraft(), null, 1);
        return gh('PUT', path, { message: 'Website update for ' + session.slug, content: b64(new TextEncoder().encode(body)), branch: g.branch, sha: cur && cur.sha }, tok);
      });
    }).then(function () {
      published = clone(finalDraft()); delete published.publishedAt; draft.media = published.media = clone(published.media);
      saveDraft(); renderQuota();
      st.textContent = '✓ Published. The live website updates in about a minute.'; st.className = 'tiny okmsg';
      toast('Published! Live in about a minute.');
    }).catch(function (err) {
      st.textContent = 'Publish failed: ' + err.message + '. Your draft is safe on this device; try again.'; st.className = 'tiny error';
    }).then(function () { btn.disabled = false; });
  });
  $('#exp').addEventListener('click', function () {
    var a = el('a', { download: session.slug + '-changes.json', href: URL.createObjectURL(new Blob([JSON.stringify(finalDraft(), null, 1)], { type: 'application/json' })) });
    document.body.appendChild(a); a.click(); a.remove();
  });
  $('#imp').addEventListener('change', function () {
    var f = this.files[0]; if (!f) return;
    f.text().then(function (t) {
      var o = JSON.parse(t); if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('bad');
      var d = emptyDraft(); ['business', 'theme', 'content', 'images', 'videos', 'youtube', 'media'].forEach(function (k) { if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) d[k] = o[k]; });
      if (Array.isArray(o.hiddenSections)) d.hiddenSections = o.hiddenSections.filter(function (s) { return typeof s === 'string'; });
      draft = d; saveDraft(); buildBusiness(); buildTheme(); reloadFrame(); toast('Imported.');
    }).catch(function () { toast('That file is not a valid export.'); });
    this.value = '';
  });
  $('#discard').addEventListener('click', function () {
    if (!window.confirm('Discard all unpublished changes on this device?')) return;
    Object.keys(draft.media).forEach(function (p) { if (draft.media[p].pending) delFile(p); });
    draft = clone(published); hist = {}; saveDraft(); buildBusiness(); buildTheme(); buildPages(); renderQuota(); reloadFrame();
  });

  /* ---------------- owner tools ---------------- */
  $('#o-gen').addEventListener('click', function () {
    var s = $('#o-slug').value.trim().toLowerCase(), p = $('#o-pass').value;
    if (!(s === 'owner' || SLUG_RE.test(s)) || p.length < 8) { $('#o-out').textContent = 'Enter a valid website ID and a password of at least 8 characters.'; return; }
    sha256(s + ':' + p).then(function (h) { $('#o-out').textContent = h; });
  });

  /* ---------------- resume session ---------------- */
  try { var ss = JSON.parse(sessionStorage.getItem('ed-session') || 'null'); if (ss && T[ss.slug] && (ss.role === 'owner' || ss.role === 'customer')) { session = ss; start(); } } catch (e) {}
})();
