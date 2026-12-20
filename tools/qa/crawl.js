const puppeteer = require('puppeteer-core');
const fs = require('fs');
const pages = JSON.parse(fs.readFileSync(require('path').resolve(__dirname, '../..') + '/data/pages.json')).map(p => p.path ? p.path + '/' : '');
const ALL = [320,360,375,390,393,414,430,768,820,1024,1280,1366,1440,1920];
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage(); let errs = [], issues = [];
  p.on('pageerror', e => errs.push('pageerror ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/google|Failed to load resource: net::ERR_TUNNEL|ERR_TUNNEL/.test(m.text() + (m.location().url||''))) errs.push('console ' + m.text() + ' ' + (m.location().url||'')); });
  p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
  await p.setRequestInterception(true);
  p.on('request', r => /google\.com|youtube/.test(r.url()) ? r.abort() : r.continue());
  async function check(url, w, label) {
    errs = [];
    await p.setViewport({ width: w, height: w < 800 ? 800 : 900, isMobile: w < 800, hasTouch: w < 800 });
    await p.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    const r = await p.evaluate(() => {
      const out = { ov: document.documentElement.scrollWidth - innerWidth, wide: [], small: [], hidden: !document.documentElement.classList.contains('lic') };
      document.querySelectorAll('body *').forEach(el => {
        const b = el.getBoundingClientRect(); const cs = getComputedStyle(el);
        if (b.width && el.tagName!=='IMG' && !el.closest('.hero-geo') && b.right > innerWidth + 1 && cs.position !== 'fixed' && !el.closest('.marquee,.chips,.sprite,dialog,.drawer,.mega,[hidden]')) out.wide.push(el.tagName + '.' + el.className);
        if ((el.matches('a,button') && el.offsetParent && !el.closest('.drawer,.mega,dialog,.crumbs,.ftr-links,.ftr-legal,.sitemap-cols,.skip,p,li.t-card')) && (b.height < 24 || b.width < 24)) out.small.push(el.tagName + ':' + (el.textContent||'').trim().slice(0,20) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
      });
      out.wide = out.wide.slice(0, 5); out.small = [...new Set(out.small)].slice(0, 5);
      return out;
    });
    if (r.ov > 0 || r.wide.length || r.hidden || errs.length || r.small.length) issues.push(label + ' @' + w + ' ' + JSON.stringify({ ov: r.ov, wide: r.wide, small: r.small, hidden: r.hidden, errs }));
  }
  const mode = process.argv[2];
  if (mode === 'all') { for (const pg of pages) for (const w of [390, 820, 1366]) await check('http://127.0.0.1:8080/' + pg, w, pg || 'home'); }
  else { for (const pg of ['', 'office-interior/cctv/', 'contact/', 'privacy-policy/', 'projects/villa-besant-nagar/']) for (const w of ALL) await check('http://127.0.0.1:8080/' + pg, w, pg || 'home'); }
  console.log(issues.length ? issues.join('\n') : 'ALL CLEAN'); await b.close();
})();
