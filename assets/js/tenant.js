/* Multi-tenant runtime: picks the customer from ?c=<slug> (or /c/<slug>/ links),
   merges defaults + tenants.xlsx data + published overrides, and applies them safely.
   All text is written with textContent and every URL is validated, so customer data
   can never inject HTML or scripts. */
(function () {
  'use strict';
  var S = window.SITE, T = window.TENANTS || {}, d = document.documentElement;
  var ROOT = d.getAttribute('data-root') || './';
  var SLUG_RE = /^[a-z0-9-]{2,40}$/;
  var HEX = /^#[0-9a-f]{6}$/i;
  var params = new URLSearchParams(location.search);
  var EDIT = params.get('edit') === '1' && window.parent !== window && (function () { try { return !!window.parent.AdminBridge; } catch (e) { return false; } })();
  if (EDIT) d.classList.add('edit-mode');

  function store(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } }
  function pickSlug() {
    var q = params.get('c');
    if (q && SLUG_RE.test(q) && T[q]) { store('tenant', q); return q; }
    var s = store('tenant');
    if (s && T[s]) return s;
    return S.defaultTenant;
  }
  var slug = pickSlug();

  function isObj(o) { return o && typeof o === 'object' && !Array.isArray(o); }
  function merge(a, b) {
    var out = Array.isArray(a) ? a.slice() : Object.assign({}, a);
    if (!isObj(b)) return out;
    Object.keys(b).forEach(function (k) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
      out[k] = isObj(b[k]) && isObj(out[k]) ? merge(out[k], b[k]) : b[k];
    });
    return out;
  }
  function str(v, max) { return typeof v === 'string' ? v.slice(0, max || 2000) : (typeof v === 'number' ? String(v) : ''); }
  function digits(v) { return str(v, 20).replace(/[^0-9+]/g, ''); }
  function httpsUrl(v, hosts) {
    try {
      var u = new URL(str(v, 500));
      if (u.protocol !== 'https:') return '';
      if (hosts && !hosts.some(function (h) { return u.hostname === h || u.hostname.slice(-h.length - 1) === '.' + h; })) return '';
      return u.href;
    } catch (e) { return ''; }
  }
  var MEDIA_RE = /^(media|assets)\/[A-Za-z0-9._\-\/]+\.(webp|jpe?g|png|avif|mp4|webm)$/;
  function mediaUrl(v) {
    v = str(v, 400);
    if (EDIT && /^blob:/.test(v)) return v;
    if (MEDIA_RE.test(v) && v.indexOf('..') === -1) return ROOT + v;
    return '';
  }
  function email(v) { v = str(v, 120); return /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(v) ? v : ''; }

  var SOCIAL_HOSTS = { facebook: ['facebook.com'], instagram: ['instagram.com'], youtube: ['youtube.com', 'youtu.be'], pinterest: ['pinterest.com', 'pinterest.co.uk', 'in.pinterest.com'], linkedin: ['linkedin.com'] };

  function build(extra) {
    var cfg = merge(S.defaults, T[slug] || {});
    if (extra) cfg = merge(cfg, extra);
    return cfg;
  }

  function setAll(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }

  function applyTheme(t) {
    var preset = S.themes[t.preset] || S.themes['ivory-brass'];
    var map = { bg: '--bg', surface: '--surface', ink: '--ink', muted: '--muted', accent: '--accent', accent2: '--accent-2', dark: '--dark' };
    Object.keys(map).forEach(function (k) {
      var v = HEX.test(t[k] || '') ? t[k] : preset[k];
      d.style.setProperty(map[k], v);
    });
    if (S.fonts.indexOf(t.fontHead) > -1) d.style.setProperty('--f-head', "'" + t.fontHead + "',system-ui,sans-serif");
    if (S.fonts.indexOf(t.fontBody) > -1) d.style.setProperty('--f-body', "'" + t.fontBody + "',system-ui,sans-serif");
  }

  var DEFAULT_NAME = S.defaults.business.name;
  function applyBusiness(b) {
    var name = str(b.name, 80) || DEFAULT_NAME;
    var bind = {
      'name': name, 'initials': str(b.initials, 3) || name.slice(0, 2).toUpperCase(), 'city': str(b.city, 60),
      'city-line': str(b.city, 60) + ' · Interiors', 'phone-display': str(b.phoneDisplay, 30) || digits(b.phone),
      'wa-display': str(b.phoneDisplay, 30) || digits(b.whatsapp), 'email': email(b.email), 'address': str(b.address, 240), 'hours': str(b.hours, 80)
    };
    setAll('[data-b]', function (el) { var k = el.getAttribute('data-b'); if (k in bind) el.textContent = bind[k]; });
    var hrefs = {
      tel: digits(b.phone) ? 'tel:' + digits(b.phone) : '',
      wa: digits(b.whatsapp) ? 'https://wa.me/' + digits(b.whatsapp).replace('+', '') : '',
      mail: email(b.email) ? 'mailto:' + email(b.email) : '',
      map: httpsUrl(b.mapsUrl, ['google.com', 'goo.gl', 'maps.app.goo.gl', 'google.co.in'])
    };
    Object.keys(SOCIAL_HOSTS).forEach(function (s) { hrefs[s] = httpsUrl(b[s], SOCIAL_HOSTS[s]); });
    setAll('[data-href]', function (el) {
      var k = el.getAttribute('data-href'), v = hrefs[k];
      if (v) { el.setAttribute('href', v); el.hidden = false; } else if (k in SOCIAL_HOSTS) { el.hidden = true; }
    });
    if (Array.isArray(b.areas)) {
      setAll('[data-b-list="areas"]', function (ul) {
        var tpl = ul.firstElementChild; if (!tpl) return;
        var frag = document.createDocumentFragment();
        b.areas.slice(0, 40).forEach(function (a) {
          var li = tpl.cloneNode(true), spans = li.querySelectorAll('span');
          spans[spans.length - 1].textContent = str(a, 60);
          frag.appendChild(li);
        });
        ul.textContent = ''; ul.appendChild(frag);
      });
    }
    var q = str(b.mapQuery, 200);
    if (q) setAll('iframe[data-map]', function (f) {
      var src = 'https://www.google.com/maps?q=' + encodeURIComponent(q) + '&output=embed';
      if (f.getAttribute('src') !== src) f.setAttribute('src', src);
    });
    if (name !== DEFAULT_NAME) {
      document.title = document.title.split(DEFAULT_NAME).join(name);
      setAll('meta[property="og:title"],meta[name="twitter:title"],meta[property="og:site_name"]', function (m) { m.setAttribute('content', m.getAttribute('content').split(DEFAULT_NAME).join(name)); });
    }
    // structured data
    var ld = document.querySelector('script[type="application/ld+json"]');
    if (ld) try {
      var j = JSON.parse(ld.textContent);
      j.name = name; j.telephone = digits(b.phone); j.email = email(b.email);
      j.address = { '@type': 'PostalAddress', streetAddress: str(b.street, 200), addressLocality: str(b.city, 60), addressRegion: str(b.state, 60), postalCode: str(b.pincode, 10), addressCountry: 'IN' };
      j.areaServed = (b.areas || []).map(function (a) { return { '@type': 'City', name: str(a, 60) }; });
      j.sameAs = Object.keys(SOCIAL_HOSTS).map(function (s) { return hrefs[s]; }).filter(Boolean);
      ld.textContent = JSON.stringify(j);
    } catch (e) {}
  }

  function applyContent(c) {
    if (!isObj(c)) return;
    setAll('[data-e]', function (el) {
      var k = el.getAttribute('data-e');
      if (Object.prototype.hasOwnProperty.call(c, k)) { el.textContent = str(c[k], 4000); el.removeAttribute('data-split'); }
    });
  }
  function applyImages(m) {
    if (!isObj(m)) return;
    setAll('[data-e-img]', function (el) {
      var v = m[el.getAttribute('data-e-img')]; if (!isObj(v)) return;
      var img = el.tagName === 'IMG' ? el : el.querySelector('img'); if (!img) return;
      var dUrl = mediaUrl(v.d); if (!dUrl) return;
      img.removeAttribute('srcset'); img.setAttribute('src', dUrl);
      if (v.alt) img.setAttribute('alt', str(v.alt, 200));
      if (el.tagName === 'PICTURE') {
        var srcs = el.querySelectorAll('source');
        srcs.forEach(function (s) {
          var tag = /max-width:600px/.test(s.media) ? 'm' : 't';
          var u = mediaUrl(v[tag]) || dUrl; s.setAttribute('srcset', u);
        });
      }
      var btn = el.closest && el.closest('.g-item'); if (btn) btn.setAttribute('data-full', dUrl);
    });
  }
  function applyVideos(m) {
    if (!isObj(m)) return;
    setAll('[data-e-video]', function (el) {
      var v = m[el.getAttribute('data-e-video')]; if (!isObj(v)) return;
      var vid = el.querySelector('video'); if (!vid) return;
      ['d', 't', 'm'].forEach(function (t) { var u = mediaUrl(v[t]); if (u) vid.setAttribute('data-src-' + t, u); });
      vid.removeAttribute('data-loaded');
    });
  }
  function ytId(u) {
    var m = str(u, 300).match(/^https:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : '';
  }
  function applyYouTube(m) {
    if (!isObj(m)) return;
    setAll('[data-e-yt]', function (el) {
      var id = ytId(m[el.getAttribute('data-e-yt')]); if (!id) return;
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?rel=0&modestbranding=1';
      f.title = 'Video testimonial'; f.allow = 'encrypted-media; picture-in-picture'; f.setAttribute('allowfullscreen', '');
      el.textContent = ''; el.appendChild(f);
    });
  }
  function applySections(hidden) {
    var set = {}; (hidden || []).forEach(function (s) { set[s] = 1; });
    setAll('[data-s]', function (el) { el.classList.toggle('sec-hidden', !!set[el.getAttribute('data-s')]); });
  }
  function pageAllowed(cfg, id) {
    if (id === 'home') return true;
    var top = id.split('/')[0], child = id.indexOf('/') > -1;
    if (Array.isArray(cfg.visiblePages) && cfg.visiblePages.length) {
      return cfg.visiblePages.indexOf(id) > -1 || (child && cfg.visiblePages.indexOf(top + '/*') > -1);
    }
    var h = cfg.hiddenPages || [];
    return h.indexOf(id) === -1 && !(child && h.indexOf(top + '/*') > -1);
  }
  function applyPages(cfg) {
    setAll('[data-page]', function (el) {
      if (el === d) return;
      el.classList.toggle('page-hidden', !pageAllowed(cfg, el.getAttribute('data-page')));
    });
    // a nav group whose children are all hidden is hidden too
    setAll('.nav-item.has-mega, .m-list .acc', function (li) {
      var kids = li.querySelectorAll('li[data-page]');
      var any = Array.prototype.some.call(kids, function (k) { return !k.classList.contains('page-hidden'); });
      li.classList.toggle('page-hidden', !!kids.length && !any);
    });
    var cur = d.getAttribute('data-page');
    if (cur && !pageAllowed(cfg, cur) && !EDIT) {
      var main = document.getElementById('main');
      if (main) {
        main.textContent = '';
        var s = document.createElement('section'); s.className = 'legal-hero';
        var w = document.createElement('div'); w.className = 'wrap narrow';
        var h = document.createElement('h1'); h.textContent = 'Page not available';
        var p = document.createElement('p'); p.textContent = 'This page is not part of this website preview.';
        var a = document.createElement('a'); a.className = 'btn'; a.href = ROOT + 'index.html'; a.textContent = 'Go to home page';
        w.append(h, p, a); s.appendChild(w); main.appendChild(s);
      }
    }
  }
  function applyStatus(cfg) {
    var expired = cfg.expires && /^\d{4}-\d{2}-\d{2}$/.test(cfg.expires) && new Date(cfg.expires + 'T23:59:59') < new Date();
    if ((cfg.status === 'disabled' || expired) && !EDIT) {
      document.body.textContent = '';
      var p = document.createElement('p'); p.className = 'noscript';
      p.textContent = expired ? 'This website preview has expired. Please contact us to continue.' : 'This website is currently unavailable.';
      document.body.appendChild(p);
      return false;
    }
    return true;
  }
  function rewriteLinks() {
    if (slug === S.defaultTenant && !params.get('c')) return;
    setAll('a[href]', function (a) {
      var h = a.getAttribute('href');
      if (!h || /^(https?:|mailto:|tel:|#|javascript:)/i.test(h)) return;
      var parts = h.split('#'), base = parts[0];
      if (/[?&]c=/.test(base)) return;
      a.setAttribute('href', base + (base.indexOf('?') > -1 ? '&' : '?') + 'c=' + slug + (parts[1] ? '#' + parts[1] : ''));
    });
  }

  var current;
  function apply(extra) {
    var cfg = build(extra);
    current = cfg;
    if (!applyStatus(cfg)) return cfg;
    applyTheme(merge(S.themes[(cfg.theme || {}).preset] || {}, cfg.theme || {}));
    applyBusiness(cfg.business || {});
    applyContent(cfg.content); applyImages(cfg.images); applyVideos(cfg.videos); applyYouTube(cfg.youtube);
    applySections(cfg.hiddenSections);
    applyPages(cfg);
    document.dispatchEvent(new CustomEvent('tenant:applied', { detail: { slug: slug, edit: EDIT } }));
    return cfg;
  }

  window.TenantRuntime = { slug: slug, root: ROOT, edit: EDIT, apply: apply, get config() { return current; }, sanitizeMedia: mediaUrl };

  if (EDIT) {
    apply(window.parent.AdminBridge.getDraft());
    window.parent.AdminBridge.attach(window);
    return;
  }
  apply();
  rewriteLinks();
  // Published overrides (admin "Publish"), only available over http(s).
  // The last copy is cached so later pages apply it instantly; the fetch refreshes it in the background.
  if (/^https?:$/.test(location.protocol)) {
    var cacheKey = 'ovr:' + slug, cached = null;
    try { cached = JSON.parse(localStorage.getItem(cacheKey) || 'null'); } catch (e) {}
    if (isObj(cached)) { apply(cached); }
    else if (slug !== S.defaultTenant) d.classList.add('tenant-pending');
    var done = function () { d.classList.remove('tenant-pending'); };
    var timer = setTimeout(done, 700);
    fetch(ROOT + 'data/overrides/' + slug + '.json', { cache: 'no-cache', credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (o) {
        if (!isObj(o)) return;
        var js = JSON.stringify(o);
        if (js !== JSON.stringify(cached || {})) { apply(o); document.dispatchEvent(new CustomEvent('tenant:overrides')); }
        try { localStorage.setItem(cacheKey, js); } catch (e) {}
      })
      .catch(function () {})
      .then(function () { clearTimeout(timer); done(); });
  }
})();
