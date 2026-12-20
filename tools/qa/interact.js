const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OV = require('path').resolve(__dirname, '../..') + '/data/overrides/vaigai-interiors.json';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const ok = (name, cond, extra) => results.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : ''));
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setRequestInterception(true);
  p.on('request', r => /google\.com|youtube/.test(r.url()) ? r.abort() : r.continue());
  let dialogs = 0; p.on('dialog', d => { dialogs++; d.dismiss(); });
  // ---- mobile nav
  await p.setViewport({ width: 375, height: 700, isMobile: true, hasTouch: true });
  await p.goto('http://127.0.0.1:8080/', { waitUntil: 'networkidle2' });
  await p.evaluate(() => window.scrollTo(0, 900)); await sleep(200);
  await p.click('.burger'); await sleep(300);
  ok('drawer opens', await p.$eval('#drawer', d => !d.hidden));
  ok('background scroll locked', await p.evaluate(() => document.documentElement.classList.contains('no-scroll')));
  ok('focus moved to close button', await p.evaluate(() => document.activeElement.classList.contains('drawer-close')));
  await p.click('.acc-btn[aria-controls="m-office-interior"]'); await sleep(200);
  ok('accordion expands', await p.$eval('#m-office-interior', e => !e.hidden));
  await p.click('.acc-btn[aria-controls="m-office-interior"]'); await sleep(200);
  ok('accordion collapses', await p.$eval('#m-office-interior', e => e.hidden));
  await p.keyboard.press('Escape'); await sleep(200);
  ok('Escape closes drawer', await p.$eval('#drawer', d => d.hidden));
  ok('scroll restored', await p.evaluate(() => !document.documentElement.classList.contains('no-scroll') && Math.abs(scrollY - 900) < 5), 'scrollY=' + await p.evaluate(() => scrollY));
  await p.click('.burger'); await sleep(200); await p.click('.drawer-close'); await sleep(200);
  ok('close button closes drawer', await p.$eval('#drawer', d => d.hidden));
  // touch target sizes in drawer
  await p.click('.burger'); await sleep(200);
  const minH = await p.$$eval('.m-list > li > a, .acc-btn', l => Math.min(...l.map(x => x.getBoundingClientRect().height)));
  ok('drawer items ≥ 44px tall', minH >= 44, minH + 'px');
  await p.click('.acc-btn[aria-controls="m-about"]'); await sleep(150);
  await Promise.all([p.waitForNavigation(), p.click('#m-about a[href*="pricing"]')]);
  ok('link selection navigates & closes', p.url().includes('/pricing/'));
  // ---- desktop mega menu
  await p.setViewport({ width: 1366, height: 860 });
  await p.goto('http://127.0.0.1:8080/', { waitUntil: 'networkidle2' });
  await p.focus('.nav-btn[aria-controls="mega-home-interior"]'); await p.keyboard.press('Enter'); await sleep(200);
  ok('mega opens with keyboard', await p.$eval('#mega-home-interior', e => !e.hidden));
  const inside = await p.$eval('#mega-home-interior', e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; });
  ok('mega stays inside screen', inside);
  await p.keyboard.press('ArrowDown'); await sleep(100);
  ok('ArrowDown moves focus into mega', await p.evaluate(() => !!document.activeElement.closest('#mega-home-interior')));
  await p.keyboard.press('ArrowRight'); await sleep(50);
  await p.keyboard.press('Escape'); await sleep(150);
  ok('Escape closes mega and returns focus', await p.evaluate(() => document.getElementById('mega-home-interior').hidden && document.activeElement.getAttribute('aria-controls') === 'mega-home-interior'));
  await p.click('.nav-btn[aria-controls="mega-office-interior"]'); await sleep(150);
  await p.mouse.click(600, 700); await sleep(150);
  ok('click outside closes mega', await p.$eval('#mega-office-interior', e => e.hidden));
  // ---- gallery filter + lightbox
  await p.evaluate(() => document.querySelector('.portfolio').scrollIntoView()); 
  await p.click('.portfolio .chip[data-filter="kitchen"]'); await sleep(100);
  ok('filter shows only kitchens', await p.$$eval('.portfolio li[data-cat]', l => l.filter(x => !x.hidden).every(x => x.dataset.cat === 'kitchen') && l.filter(x => !x.hidden).length === 3));
  await p.click('.portfolio .chip[data-filter="all"]');
  await p.click('.portfolio .g-item'); await sleep(300);
  ok('lightbox opens', await p.$eval('.lightbox', d => d.open));
  const s1 = await p.$eval('.lightbox img', i => i.src); await p.keyboard.press('ArrowRight'); await sleep(100);
  ok('lightbox next image (keyboard)', s1 !== await p.$eval('.lightbox img', i => i.src));
  await p.keyboard.press('Escape'); await sleep(150);
  ok('lightbox closes with Escape', await p.$eval('.lightbox', d => !d.open));
  // ---- form -> WhatsApp
  let popup = null; b.on('targetcreated', t => { popup = t.url(); });
  await p.evaluate(() => document.querySelector('#enquiry').scrollIntoView());
  await p.click('#enquiry button[type=submit]'); await sleep(150);
  ok('form validation blocks empty submit', await p.$eval('#enquiry .f-error', e => !e.hidden));
  await p.type('#f-name-home', 'Asha'); await p.type('#f-phone-home', '9876543210'); await p.select('#f-svc-home', 'TV Unit');
  await p.click('#enquiry button[type=submit]'); await sleep(800);
  ok('form opens WhatsApp with message', popup && popup.includes('wa.me/919876543210') && decodeURIComponent(popup).includes('TV Unit'), popup && popup.slice(0, 80));
  // ---- multi-tenant
  await p.goto('http://127.0.0.1:8080/c/noyyal-studio/', { waitUntil: 'networkidle2' }); await sleep(300);
  ok('/c/<slug>/ link opens customer site', p.url().includes('?c=noyyal-studio'));
  const t = await p.evaluate(() => ({ name: document.querySelector('.brand-name').textContent, title: document.title, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(), font: getComputedStyle(document.documentElement).getPropertyValue('--f-head'), office: getComputedStyle(document.querySelector('[data-group="office-interior"]')).display, pricing: getComputedStyle(document.querySelector('[data-s="home.pricing"]')).display, tel: document.querySelector('.dock [data-href="tel"]').href }));
  ok('tenant name/title applied', t.name === 'Noyyal Design Studio' && t.title.includes('Noyyal'), t.title);
  ok('tenant theme + fonts applied', t.accent === '#6f8a5b' && t.font.includes('Playfair'));
  ok('menu items hidden per tenant (visible_pages)', t.office === 'none');
  ok('section hidden per tenant (hidden_sections)', t.pricing === 'none');
  ok('tenant phone link', t.tel === 'tel:+919000000001');
  await p.click('.nav-link[href*="projects"]').catch(() => {}); await sleep(800);
  ok('tenant persists across navigation', p.url().includes('c=noyyal-studio') && await p.evaluate(() => document.querySelector('.brand-name').textContent === 'Noyyal Design Studio'));
  await p.goto('http://127.0.0.1:8080/office-interior/cctv/?c=noyyal-studio', { waitUntil: 'networkidle2' });
  ok('hidden page shows "not available"', await p.evaluate(() => document.querySelector('main h1').textContent.includes('not available')));
  // ---- security: XSS via published overrides
  fs.writeFileSync(OV, JSON.stringify({ business: { name: '<img src=x onerror=alert(1)>', facebook: 'javascript:alert(1)', instagram: 'https://evil.example.com/x', phone: '"><script>alert(1)</script>' }, content: { 'home.hero.title': '<script>alert(2)</script><b>x</b>' }, images: { 'home.why.img': { d: 'javascript:alert(1)' }, 'home.portfolio.0': { d: '../../../etc/passwd.webp' }, 'home.portfolio.1': { d: 'https://evil.example.com/a.webp' } }, theme: { accent: 'red;background:url(https://evil)' , fontHead: "Arial'}body{display:none" }, __proto__: { polluted: 1 } }));
  await p.evaluate(() => localStorage.clear());
  await p.goto('http://127.0.0.1:8080/?c=vaigai-interiors', { waitUntil: 'networkidle2' }); await sleep(1200);
  const x = await p.evaluate(() => ({ imgs: document.querySelectorAll('img[src="x"]').length, scripts: [...document.scripts].filter(s => s.type !== 'application/ld+json' && s.textContent.includes('alert')).length, h1: document.querySelector('[data-e="home.hero.title"]').getAttribute('aria-label') || document.querySelector('[data-e="home.hero.title"]').textContent, name: document.querySelector('.brand-name').textContent, fb: (document.querySelector('[data-href="facebook"]') || {}).href, ig: document.querySelector('[data-href="instagram"]').hidden, tel: document.querySelector('[data-href="tel"]').href, why: document.querySelector('[data-e-img="home.why.img"]').src, p0: document.querySelector('[data-e-img="home.portfolio.0"]').src, p1: document.querySelector('[data-e-img="home.portfolio.1"]').src, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(), polluted: ({}).polluted }));
  ok('XSS: HTML in business name rendered as text', x.imgs === 0 && x.name.includes('<img'), x.name);
  ok('XSS: script text in content not executed', x.scripts === 0 && dialogs === 0 && x.h1.includes('<script>'), JSON.stringify([x.scripts, dialogs, x.h1]));
  ok('URL poisoning: javascript: social link rejected', !String(x.fb).startsWith('javascript'), x.fb);
  ok('URL poisoning: off-domain Instagram link hidden', x.ig === true);
  ok('phone injection stripped to digits', x.tel === 'tel:1', x.tel);
  ok('image path traversal / external / javascript: rejected', !x.why.startsWith('javascript') && !x.p0.includes('passwd') && !x.p1.includes('evil'));
  ok('CSS injection in theme colour rejected', x.accent === '#c0603f', x.accent);
  ok('prototype pollution blocked', x.polluted === undefined);
  fs.writeFileSync(OV, '{}\n');
  // ---- URL manipulation
  await p.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
  for (const q of ['?c=../../etc', '?c=%3Cscript%3E', '?c=unknown-tenant', "?c=demo'onload=alert(1)", '?edit=1']) {
    await p.goto('http://127.0.0.1:8080/' + q, { waitUntil: 'networkidle2' });
    const r = await p.evaluate(() => ({ name: document.querySelector('.brand-name').textContent, edit: document.documentElement.classList.contains('edit-mode') }));
    ok('URL manipulation ' + q + ' falls back safely', r.name === 'Kaveri Living Interiors' && !r.edit);
  }
  ok('no alert dialogs fired during tests', dialogs === 0);
  // ---- framing by another origin
  await p.goto('http://localhost:8080/robots.txt');
  await p.setContent('<iframe id=f src="http://127.0.0.1:8080/" width=800 height=600></iframe>'); await sleep(2500);
  const fr = p.frames().find(f => f.url().startsWith('http://127.0.0.1'));
  ok('site refuses to render inside foreign frame', await fr.evaluate(() => document.documentElement.classList.contains('unlicensed')));
  // ---- CSP blocks injected inline script
  await p.goto('http://127.0.0.1:8080/', { waitUntil: 'networkidle2' });
  const csp = await p.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__inj=1'; document.body.appendChild(s); return window.__inj; });
  ok('CSP blocks injected inline scripts', csp === undefined);
  // ---- protect: right click / ctrl+s
  const cm = await p.evaluate(() => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.querySelector('.g-item img').dispatchEvent(e); return e.defaultPrevented; });
  ok('right-click blocked on images', cm);
  const ks = await p.evaluate(() => { const e = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true }); document.dispatchEvent(e); return e.defaultPrevented; });
  ok('Ctrl+S (save page) blocked', ks);
  // ---- file:// open from ZIP
  await p.goto('file://' + require('path').resolve(__dirname, '../..') + '/index.html', { waitUntil: 'load' }); await sleep(500);
  ok('opens directly from index.html (file://)', await p.evaluate(() => document.documentElement.classList.contains('lic') && !!document.querySelector('.hero-title')));
  await p.goto('file://' + require('path').resolve(__dirname, '../..') + '/office-interior/cctv/index.html', { waitUntil: 'load' });
  ok('inner page works from file://', await p.evaluate(() => getComputedStyle(document.querySelector('.hdr')).position === 'fixed'));
  // ---- expired tenant
  console.log(results.join('\n'));
  await b.close();
})();
