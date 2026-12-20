/* Category filters and an accessible lightbox (native <dialog>, keyboard + swipe). No libraries. */
(function () {
  'use strict';
  document.querySelectorAll('.chips').forEach(function (bar) {
    var grid = bar.parentElement.querySelector('[data-gallery]');
    bar.addEventListener('click', function (e) {
      var chip = e.target.closest('.chip'); if (!chip || !grid) return;
      bar.querySelectorAll('.chip').forEach(function (c) { var on = c === chip; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', String(on)); });
      var f = chip.getAttribute('data-filter');
      grid.querySelectorAll('li[data-cat]').forEach(function (li) { li.hidden = f !== 'all' && li.getAttribute('data-cat') !== f; });
    });
  });

  var lb = document.querySelector('.lightbox');
  if (!lb || typeof lb.showModal !== 'function') return;
  var lbImg = lb.querySelector('img'), cap = lb.querySelector('figcaption'), list = [], idx = 0, opener = null;
  function show(i) {
    idx = (i + list.length) % list.length;
    var b = list[idx], im = b.querySelector('img');
    lbImg.src = b.getAttribute('data-full') || im.currentSrc || im.src;
    lbImg.alt = im.alt; cap.textContent = im.alt;
  }
  document.addEventListener('click', function (e) {
    if (document.documentElement.classList.contains('edit-mode')) return;
    var b = e.target.closest('[data-gallery] .g-item'); if (!b) return;
    var grid = b.closest('[data-gallery]');
    list = Array.prototype.filter.call(grid.querySelectorAll('.g-item'), function (x) { return !x.closest('li').hidden; });
    opener = b; show(list.indexOf(b)); lb.showModal();
  });
  lb.querySelector('.lb-close').addEventListener('click', function () { lb.close(); });
  lb.querySelector('.lb-prev').addEventListener('click', function () { show(idx - 1); });
  lb.querySelector('.lb-next').addEventListener('click', function () { show(idx + 1); });
  lb.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') show(idx - 1);
    if (e.key === 'ArrowRight') show(idx + 1);
  });
  lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });
  lb.addEventListener('close', function () { lbImg.removeAttribute('src'); if (opener) opener.focus(); });
  var sx = 0;
  lb.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', function (e) { var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1)); }, { passive: true });
})();
