/* Header, desktop mega menu and mobile drawer. Keyboard and screen-reader friendly. */
(function () {
  'use strict';
  var d = document.documentElement, hdr = document.querySelector('.hdr');
  if (!hdr) return;
  if (!document.querySelector('.hero, .phero')) d.classList.add('page-plain');

  /* solid header after scrolling */
  var ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () { hdr.classList.toggle('solid', window.scrollY > 40); ticking = false; });
  }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* current page highlight */
  var page = d.getAttribute('data-page') || '';
  var top = page.split('/')[0];
  document.querySelectorAll('.nav-item').forEach(function (li) {
    var id = li.getAttribute('data-page') || li.getAttribute('data-group');
    if (id === page || id === top || (top === 'home-interior-design' && id === 'home-interior') || li.querySelector('[data-page="' + page + '"]')) li.classList.add('is-current');
  });
  document.querySelectorAll('.nav a, .drawer a').forEach(function (a) {
    var li = a.closest('[data-page]'); if (li && li.getAttribute('data-page') === page) a.setAttribute('aria-current', 'page');
  });

  /* mega menus */
  var openBtn = null, hoverTimer;
  function close(btn, focus) {
    if (!btn) return;
    btn.setAttribute('aria-expanded', 'false');
    document.getElementById(btn.getAttribute('aria-controls')).hidden = true;
    if (openBtn === btn) openBtn = null;
    if (!document.querySelector('.nav-btn[aria-expanded="true"]')) hdr.classList.remove('menu-open');
    if (focus) btn.focus();
  }
  function open(btn) {
    if (openBtn && openBtn !== btn) close(openBtn);
    btn.setAttribute('aria-expanded', 'true');
    document.getElementById(btn.getAttribute('aria-controls')).hidden = false;
    hdr.classList.add('menu-open'); openBtn = btn;
  }
  document.querySelectorAll('.nav-btn').forEach(function (btn) {
    var li = btn.parentElement, panel = document.getElementById(btn.getAttribute('aria-controls'));
    btn.addEventListener('click', function () { btn.getAttribute('aria-expanded') === 'true' ? close(btn) : open(btn); });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); open(btn); var f = panel.querySelector('a'); if (f) f.focus(); }
    });
    var fine = window.matchMedia('(hover:hover) and (pointer:fine)');
    li.addEventListener('mouseenter', function () { if (!fine.matches) return; clearTimeout(hoverTimer); hoverTimer = setTimeout(function () { open(btn); }, 90); });
    li.addEventListener('mouseleave', function () { if (!fine.matches) return; clearTimeout(hoverTimer); hoverTimer = setTimeout(function () { close(btn); }, 180); });
    panel.addEventListener('keydown', function (e) {
      var links = Array.prototype.slice.call(panel.querySelectorAll('a')).filter(function (a) { return a.offsetParent; });
      var i = links.indexOf(document.activeElement); if (i < 0) return;
      var cols = Math.max(1, Math.round(panel.querySelector('.mega-grid').clientWidth / ((links[1] || links[0]).closest('li').clientWidth || 1)));
      var map = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols };
      if (e.key in map) {
        e.preventDefault();
        var n = i + map[e.key];
        if (n < 0) { close(btn, true); return; }
        if (links[Math.min(n, links.length - 1)]) links[Math.min(n, links.length - 1)].focus();
      } else if (e.key === 'Home') { e.preventDefault(); links[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); links[links.length - 1].focus(); }
    });
    li.addEventListener('focusout', function (e) { if (!li.contains(e.relatedTarget)) close(btn); });
  });
  document.addEventListener('click', function (e) { if (openBtn && !openBtn.parentElement.contains(e.target)) close(openBtn); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && openBtn) close(openBtn, true); });

  /* mobile drawer */
  var burger = document.querySelector('.burger'), drawer = document.getElementById('drawer');
  if (!burger || !drawer) return;
  var closeBtn = drawer.querySelector('.drawer-close'), lastY = 0;
  function focusables() { return Array.prototype.filter.call(drawer.querySelectorAll('a[href],button'), function (el) { return el.offsetParent !== null; }); }
  function openDrawer() {
    lastY = window.scrollY;
    drawer.hidden = false; burger.setAttribute('aria-expanded', 'true');
    d.classList.add('no-scroll'); document.body.style.setProperty('top', -lastY + 'px');
    closeBtn.focus();
  }
  function closeDrawer(restore) {
    drawer.hidden = true; burger.setAttribute('aria-expanded', 'false');
    d.classList.remove('no-scroll'); document.body.style.removeProperty('top');
    if (restore !== false) burger.focus();
  }
  burger.addEventListener('click', openDrawer);
  closeBtn.addEventListener('click', function () { closeDrawer(); });
  drawer.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeDrawer(); return; }
    if (e.key !== 'Tab') return;
    var f = focusables(), first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  drawer.addEventListener('click', function (e) {
    var acc = e.target.closest('.acc-btn');
    if (acc) {
      var p = document.getElementById(acc.getAttribute('aria-controls')), exp = acc.getAttribute('aria-expanded') === 'true';
      drawer.querySelectorAll('.acc-btn[aria-expanded="true"]').forEach(function (b) { if (b !== acc) { b.setAttribute('aria-expanded', 'false'); document.getElementById(b.getAttribute('aria-controls')).hidden = true; } });
      acc.setAttribute('aria-expanded', String(!exp)); p.hidden = exp;
      return;
    }
    if (e.target.closest('a')) closeDrawer(false);
  });
  window.matchMedia('(min-width:1024px)').addEventListener('change', function (m) { if (m.matches && !drawer.hidden) closeDrawer(false); });
})();
