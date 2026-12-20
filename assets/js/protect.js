/* Copy-protection deterrents + licence gate.
   Honest note: nothing in a browser can fully stop a determined person from copying a public website.
   These measures stop casual saving, break mirrored copies on other domains, and discourage scraping. */
(function () {
  'use strict';
  var S = window.SITE || {}, P = S.protect || {}, d = document.documentElement, h = location.hostname;
  var ok;
  if (!P.enabled) ok = true;
  else if (location.protocol === 'file:') ok = !!P.allowFile;
  else ok = (P.allowedHosts || []).some(function (p) {
    return p === h || (p.indexOf('*.') === 0 && h.length > p.length - 1 && h.slice(-(p.length - 1)) === p.slice(1));
  });
  // Refuse to render inside a frame on another site (clickjacking / framing clones).
  if (window.top !== window.self) {
    try { if (window.top.location.origin !== location.origin) ok = false; } catch (e) { ok = false; }
  }
  if (!ok) {
    d.classList.add('unlicensed');
    document.addEventListener('DOMContentLoaded', wipe); if (document.readyState !== 'loading') wipe();
    return;
  }
  d.classList.add('lic');
  if (!P.enabled) return;

  function wipe() { var m = document.querySelector('main'); if (m) m.textContent = ''; }
  function isField(t) { return t && t.closest && t.closest('input,textarea,select,[contenteditable="true"],[contenteditable="plaintext-only"]'); }
  if (d.classList.contains('edit-mode')) return;
  document.addEventListener('contextmenu', function (e) { if (!isField(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', function (e) { if (e.target.closest && e.target.closest('img,video,picture,svg,a')) e.preventDefault(); });
  document.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase(), c = e.ctrlKey || e.metaKey;
    if ((c && (k === 's' || k === 'u' || k === 'p')) || (c && e.shiftKey && (k === 'i' || k === 'j' || k === 'c')) || k === 'f12') {
      e.preventDefault();
    }
  });
  document.addEventListener('copy', function (e) {
    var sel = String(window.getSelection() || '');
    if (sel.length > 300 && !isField(e.target)) {
      e.preventDefault();
      if (e.clipboardData) e.clipboardData.setData('text/plain', sel.slice(0, 300) + '\n\n© ' + location.host);
    }
  });
})();
