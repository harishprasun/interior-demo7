/* Hero/showreel video by screen size, headline animation, enquiry form -> WhatsApp. */
(function () {
  'use strict';
  var d = document.documentElement, S = window.SITE || {};
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saveData = navigator.connection && navigator.connection.saveData;

  function tag() { return window.matchMedia('(max-width:600px)').matches ? 'm' : window.matchMedia('(max-width:1100px)').matches ? 't' : 'd'; }

  /* headline word animation */
  function split() {
    if (d.classList.contains('edit-mode')) return;
    document.querySelectorAll('.anim-words').forEach(function (h) {
      if (h.getAttribute('data-split') === h.textContent) return;
      var words = h.textContent.trim().split(/\s+/);
      h.setAttribute('aria-label', h.textContent.trim());
      h.textContent = '';
      words.forEach(function (w, i) {
        var o = document.createElement('span'); o.className = 'w'; o.setAttribute('aria-hidden', 'true');
        var inner = document.createElement('span'); inner.textContent = w; inner.style.setProperty('--i', i);
        o.appendChild(inner); h.appendChild(o); if (i < words.length - 1) h.appendChild(document.createTextNode(' '));
      });
      h.setAttribute('data-split', h.textContent);
    });
  }

  /* videos: pick the file made for this screen shape */
  function setVideos() {
    var t = tag();
    document.querySelectorAll('video[data-src-d]').forEach(function (v) {
      var src = v.getAttribute('data-src-' + t) || v.getAttribute('data-src-d');
      if (v.getAttribute('data-loaded') === src) return;
      v.setAttribute('data-loaded', src);
      var isHero = v.classList.contains('hero-video');
      if (isHero && (reduce || saveData)) return;
      v.src = src;
      if (isHero) {
        v.addEventListener('playing', function () { v.classList.add('ready'); }, { once: true });
        var p = v.play(); if (p && p.catch) p.catch(function () {});
      }
    });
  }

  /* enquiry form */
  function forms() {
    document.querySelectorAll('form.enquiry').forEach(function (f) {
      if (f.getAttribute('data-ready')) return; f.setAttribute('data-ready', '1');
      var ep = S.formEndpoint || '';
      if (/^https:\/\/(formspree\.io|api\.web3forms\.com)\//.test(ep)) { f.action = ep; f.method = 'post'; }
      f.addEventListener('submit', function (e) {
        var err = f.querySelector('.f-error'), name = f.elements.name, phone = f.elements.phone, bad = [];
        [name, phone].forEach(function (el) { el.removeAttribute('aria-invalid'); });
        if (!name.value.trim()) bad.push(name);
        if (!/^[0-9+ ]{10,16}$/.test(phone.value.trim())) bad.push(phone);
        if (bad.length) {
          e.preventDefault();
          bad.forEach(function (el) { el.setAttribute('aria-invalid', 'true'); });
          err.textContent = 'Please enter your name and a valid phone number.'; err.hidden = false; bad[0].focus(); return;
        }
        err.hidden = true;
        if (f.action && f.method === 'post' && f.getAttribute('action')) return; // native submit to form service
        e.preventDefault();
        var cfg = (window.TenantRuntime && window.TenantRuntime.config) || {};
        var b = cfg.business || {}, wa = String(b.whatsapp || '').replace(/[^0-9]/g, '');
        var lines = ['Hello ' + (b.name || '') + ', I would like to enquire about interiors.',
          'Name: ' + name.value.trim(), 'Phone: ' + phone.value.trim()];
        if (f.elements.service.value) lines.push('Service: ' + f.elements.service.value);
        if (f.elements.date.value) lines.push('Preferred visit date: ' + f.elements.date.value);
        if (f.elements.location.value.trim()) lines.push('Location: ' + f.elements.location.value.trim());
        if (f.elements.message.value.trim()) lines.push('Message: ' + f.elements.message.value.trim());
        window.open('https://wa.me/' + wa + '?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
      });
    });
  }

  function run() { split(); setVideos(); forms(); }
  run();
  document.addEventListener('tenant:overrides', run);
  document.addEventListener('tenant:applied', function () { if (d.classList.contains('edit-mode')) setVideos(); });
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(setVideos, 300); });

  /* hero video pause when off-screen to save battery */
  var hv = document.querySelector('.hero-video');
  if (hv) document.addEventListener('visibilitychange', function () { if (document.hidden) hv.pause(); else if (hv.src) hv.play().catch(function () {}); });
})();
