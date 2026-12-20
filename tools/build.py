#!/usr/bin/env python3
"""Static site generator. Run from repo root:  python3 tools/build.py
Writes every HTML page, sitemap.xml, data/services.json, data/image-manifest.json."""
import os, sys, json, html, re, datetime
from urllib.parse import quote
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from content import HOME, BUILD, CATS, PROJECTS, BLOG, FAQS, PRICING, PROCESS, WHY, TESTIMONIALS
from icons import sprite
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = {e['key']: e for e in json.load(open(os.path.join(ROOT, 'data', 'image-files.json')))}
SITECFG = json.load(open(os.path.join(ROOT, 'tools', 'site.json')))
BIZ = SITECFG['business']
CANON = SITECFG['canonicalBase'].rstrip('/') + '/'
TODAY = datetime.date.today().isoformat()
SPRITE = sprite()
e = lambda s: html.escape(str(s), quote=True)

# ------------------------------------------------------------------ page registry
PAGES = []  # dicts: id, path, title, desc, crumbs, body(fn), schema
def page(pid, path, title, desc, crumbs, body, schema=None, nav=None, changefreq='monthly', prio='0.6'):
    PAGES.append(dict(id=pid, path=path, title=title, desc=desc, crumbs=crumbs, body=body, schema=schema or [], prio=prio))

def rel(cur, target):
    """relative URL from page dir `cur` to page dir `target` ('' = root)."""
    depth = 0 if cur == '' else cur.count('/') + 1
    pre = '../' * depth
    return (pre + (target + '/' if target else '')) or './'

def asset(cur, p):
    depth = 0 if cur == '' else cur.count('/') + 1
    return '../' * depth + p

def icon(n, cls='ic'):
    return f'<svg class="{cls}" aria-hidden="true" focusable="false"><use href="#i-{n}"/></svg>'

# ------------------------------------------------------------------ images
def img(cur, key, sizes='(max-width:700px) 100vw, 50vw', cls='', slot=None, alt=None, eager=True, prio=False):
    m = IMG[key]; n = m['native']
    a = e(alt if alt is not None else m['alt'])
    src = asset(cur, 'assets/images/' + n['640']['file'])
    srcset = ', '.join(f"{asset(cur, 'assets/images/' + v['file'])} {k}w" for k, v in n.items())
    w, h = n['1280']['w'], n['1280']['h']
    slot_attr = f' data-e-img="{slot}" data-dims=\'{{"d":[{w},{h}]}}\'' if slot else ''
    fp = ' fetchpriority="high"' if prio else ''
    return (f'<img class="{cls}" src="{src}" srcset="{srcset}" sizes="{sizes}" width="{w}" height="{h}" alt="{a}" '
            f'loading="eager" decoding="async" draggable="false"{fp}{slot_attr}>')

def banner(cur, key, slot=None, alt=None, prio=True):
    m = IMG[key]; b = m['banner']
    a = e(alt if alt is not None else m['alt'])
    u = lambda t: asset(cur, 'assets/images/' + b[t]['file'])
    dims = '{"d":[1920,800],"t":[1200,800],"m":[800,1000]}'
    sa = f' data-e-img="{slot}" data-dims=\'{dims}\'' if slot else ''
    return (f'<picture class="banner-pic"{sa}>'
            f'<source media="(max-width:600px)" srcset="{u("m")}" width="800" height="1000">'
            f'<source media="(max-width:1100px)" srcset="{u("t")}" width="1200" height="800">'
            f'<img src="{u("d")}" width="1920" height="800" alt="{a}" loading="eager" decoding="async" draggable="false"'
            f'{" fetchpriority=\"high\"" if prio else ""}></picture>')

# ------------------------------------------------------------------ navigation model
HOME_SVC = [dict(slug=s[0], name=s[1], icon=s[2]) for s in HOME]
BUILD_SVC = [dict(slug=s[0], name=s[1], icon=s[2]) for s in BUILD]
NAV = [
 ('home', 'Home', '', None),
 ('about', 'About Us', 'about', [('about','About Us','info'),('team','Our Team','eye'),('process','Our Process','ruler'),('pricing','Pricing','receipt'),
                                ('testimonials','Testimonials','quote'),('faq','FAQ','plus'),('blog','Journal','layers'),('service-areas','Service Areas','pin')]),
 ('home-interior', 'Home Interior', 'home-interior-design', 'home'),
 ('office-interior', 'Office Interior', 'office-interior', 'office-interior'),
 ('commercial-interior', 'Commercial Interior', 'commercial-interior', 'commercial-interior'),
 ('projects', 'Projects', 'projects', None),
 ('gallery', 'Gallery', 'gallery', None),
 ('contact', 'Contact Us', 'contact', [('contact','Contact Us','phone'),('privacy-policy','Privacy Policy','shield'),('terms-and-conditions','Terms & Conditions','receipt'),
                                     ('cookie-policy','Cookie Policy','info'),('disclaimer','Disclaimer','info'),('refund-and-return-policy','Refund & Return Policy','receipt'),('sitemap','Sitemap','grid')]),
]

def mega_items(kind):
    if kind == 'home':
        return [(f'home-interior-design/{s["slug"]}' if s['slug'] != 'home-interior-design' else 'home-interior-design', s['name'], s['icon']) for s in HOME_SVC]
    return [(f'{kind}/{s["slug"]}', s['name'], s['icon']) for s in BUILD_SVC]

def header(cur):
    r = lambda t: rel(cur, t)
    desk = []; mob = []
    for nid, label, target, sub in NAV:
        if sub is None:
            desk.append(f'<li class="nav-item" data-page="{nid}"><a class="nav-link" href="{r(target)}">{label}</a></li>')
            mob.append(f'<li data-page="{nid}"><a class="m-link" href="{r(target)}">{label}</a></li>')
            continue
        if isinstance(sub, str):
            items = mega_items(sub)
            hub = target
            grid = ''.join(f'<li data-page="{p}"><a href="{r(p)}">{icon(ic)}<span>{e(n)}</span></a></li>' for p, n, ic in items)
            desk.append(f'<li class="nav-item has-mega" data-group="{nid}"><button class="nav-link nav-btn" aria-expanded="false" aria-controls="mega-{nid}">{label}{icon("chev","ic chev")}</button>'
                        f'<div class="mega" id="mega-{nid}" hidden><div class="mega-in"><div class="mega-head"><p class="eyebrow">{label}</p>'
                        f'<a class="mega-all" href="{r(hub)}">View all {label.lower()} services {icon("arrow")}</a></div><ul class="mega-grid">{grid}</ul></div></div></li>')
            msub = ''.join(f'<li data-page="{p}"><a href="{r(p)}">{icon(ic)}{e(n)}</a></li>' for p, n, ic in items)
        else:
            grid = ''.join(f'<li data-page="{p}"><a href="{r(p)}">{icon(ic)}<span>{e(n)}</span></a></li>' for p, n, ic in sub)
            desk.append(f'<li class="nav-item has-mega small" data-group="{nid}"><button class="nav-link nav-btn" aria-expanded="false" aria-controls="mega-{nid}">{label}{icon("chev","ic chev")}</button>'
                        f'<div class="mega" id="mega-{nid}" hidden><div class="mega-in"><ul class="mega-grid">{grid}</ul></div></div></li>')
            msub = ''.join(f'<li data-page="{p}"><a href="{r(p)}">{icon(ic)}{e(n)}</a></li>' for p, n, ic in sub)
        ov = f'<li data-page="{target}"><a href="{r(target)}">{icon("arrow")}Overview</a></li>' if isinstance(sub, str) else ''
        mob.append(f'<li class="acc" data-group="{nid}"><button class="acc-btn" aria-expanded="false" aria-controls="m-{nid}">{label}{icon("plus","ic plus")}</button>'
                   f'<ul class="acc-panel" id="m-{nid}" hidden>{ov}{msub}</ul></li>')
    return f'''<a class="skip" href="#main">Skip to content</a>
<header class="hdr" data-s="global.header">
 <div class="hdr-in">
  <a class="brand" href="{r('')}" aria-label="Home">
   <span class="mono" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M20 2 L38 20 L20 38 L2 20 Z"/><path d="M20 11 L29 20 L20 29 L11 20 Z"/></svg><b data-b="initials">{e(BIZ['initials'])}</b></span>
   <span class="brand-txt"><span class="brand-name" data-b="name">{e(BIZ['name'])}</span><span class="brand-tag" data-b="city-line">{e(BIZ['city'])} · Interiors</span></span>
  </a>
  <nav class="nav" aria-label="Main"><ul class="nav-list">{''.join(desk)}</ul></nav>
  <div class="hdr-cta">
   <a class="btn-icon" data-href="tel" href="tel:{BIZ['phone']}" aria-label="Call us">{icon('phone')}</a>
   <a class="btn btn-sm" href="{r('contact')}#enquiry">Book a visit</a>
   <button class="burger" aria-expanded="false" aria-controls="drawer" aria-label="Open menu">{icon('menu')}</button>
  </div>
 </div>
</header>
<div class="drawer" id="drawer" hidden>
 <div class="drawer-top"><span class="brand-name" data-b="name">{e(BIZ['name'])}</span><button class="drawer-close" aria-label="Close menu">{icon('close')}</button></div>
 <nav aria-label="Mobile"><ul class="m-list">{''.join(mob)}</ul></nav>
 <div class="drawer-foot"><a class="btn" data-href="wa" href="https://wa.me/{BIZ['whatsapp']}">{icon('whatsapp')}WhatsApp us</a><a class="btn btn-ghost" data-href="tel" href="tel:{BIZ['phone']}">{icon('phone')}Call</a></div>
</div>'''

def footer(cur):
    r = lambda t: rel(cur, t)
    hs = ''.join(f'<li data-page="{p}"><a href="{r(p)}">{e(n)}</a></li>' for p, n, _ in mega_items('home')[:8])
    os_ = ''.join(f'<li data-page="{p}"><a href="{r(p)}">{e(n)}</a></li>' for p, n, _ in mega_items('office-interior')[:7])
    legal = ''.join(f'<li data-page="{p}"><a href="{r(p)}">{n}</a></li>' for p, n in [('privacy-policy','Privacy Policy'),('terms-and-conditions','Terms & Conditions'),('cookie-policy','Cookie Policy'),('disclaimer','Disclaimer'),('refund-and-return-policy','Refund & Return Policy'),('sitemap','Sitemap')])
    soc = ''.join(f'<a class="soc" data-href="{s}" href="{e(BIZ[s])}" aria-label="{s.title()}" rel="noopener" target="_blank">{icon(s)}</a>' for s in ['facebook','instagram','youtube','pinterest','linkedin'])
    return f'''<footer class="ftr" data-s="global.footer">
 <div class="ftr-pattern" aria-hidden="true"></div>
 <div class="wrap ftr-grid">
  <div class="ftr-brand">
   <p class="ftr-name" data-b="name">{e(BIZ['name'])}</p>
   <p class="ftr-about" data-e="global.footer.about">Interior design and turnkey execution for homes, offices and commercial spaces across Tamil Nadu.</p>
   <div class="socials">{soc}</div>
  </div>
  <div><p class="ftr-h">Home interiors</p><ul class="ftr-links">{hs}</ul></div>
  <div><p class="ftr-h">Office &amp; commercial</p><ul class="ftr-links">{os_}</ul></div>
  <div><p class="ftr-h">Visit the studio</p>
   <address class="ftr-contact">
    <a data-href="map" href="{e(BIZ['mapsUrl'])}" target="_blank" rel="noopener">{icon('pin')}<span data-b="address">{e(BIZ['address'])}</span></a>
    <a data-href="tel" href="tel:{BIZ['phone']}">{icon('phone')}<span data-b="phone-display">{e(BIZ['phoneDisplay'])}</span></a>
    <a data-href="mail" href="mailto:{BIZ['email']}">{icon('mail')}<span data-b="email">{e(BIZ['email'])}</span></a>
    <span class="hours">{icon('clock')}<span data-b="hours">{e(BIZ['hours'])}</span></span>
   </address>
  </div>
 </div>
 <div class="wrap ftr-legal"><ul>{legal}</ul><p>© <span data-b="year">{datetime.date.today().year}</span> <span data-b="name">{e(BIZ['name'])}</span>. All rights reserved.</p></div>
</footer>
<div class="dock" data-s="global.dock">
 <a class="dock-btn" data-href="tel" href="tel:{BIZ['phone']}">{icon('phone')}<span>Call</span></a>
 <a class="dock-btn dock-wa" data-href="wa" href="https://wa.me/{BIZ['whatsapp']}" target="_blank" rel="noopener">{icon('whatsapp')}<span>WhatsApp</span></a>
 <a class="dock-btn dock-book" href="{r('contact')}#enquiry">{icon('arrow')}<span>Book visit</span></a>
</div>
<dialog class="lightbox" aria-label="Image viewer">
 <button class="lb-close" aria-label="Close">{icon('close')}</button>
 <button class="lb-prev" aria-label="Previous image">{icon('left')}</button>
 <figure><img alt="" width="1280" height="960" draggable="false"><figcaption></figcaption><span class="lb-mark" data-b="name">{e(BIZ['name'])}</span></figure>
 <button class="lb-next" aria-label="Next image">{icon('right')}</button>
</dialog>'''

# ------------------------------------------------------------------ common blocks
def crumbs_html(cur, crumbs):
    items = [('', 'Home')] + crumbs
    li = []
    for i, (p, n) in enumerate(items):
        if i == len(items) - 1:
            li.append(f'<li aria-current="page">{e(n)}</li>')
        else:
            li.append(f'<li><a href="{rel(cur, p)}">{e(n)}</a></li>')
    return f'<nav class="crumbs" aria-label="Breadcrumb"><ol>{"".join(li)}</ol></nav>'

def page_hero(cur, pid, eyebrow, title, lead, key, crumbs):
    return f'''<section class="phero" data-s="{pid}.hero">
 {banner(cur, key, slot=pid + '.hero.img')}
 <div class="phero-shade" aria-hidden="true"></div>
 <div class="wrap phero-in">
  {crumbs_html(cur, crumbs)}
  <p class="eyebrow light" data-e="{pid}.hero.eyebrow">{e(eyebrow)}</p>
  <h1 class="anim-words" data-e="{pid}.hero.title">{e(title)}</h1>
  <p class="phero-lead" data-e="{pid}.hero.lead">{e(lead)}</p>
 </div>
</section>'''

def cta_band(cur, pid):
    return f'''<section class="cta-band" data-s="{pid}.cta">
 <div class="wrap cta-in">
  <div><p class="eyebrow light">Free consultation</p><h2 data-e="{pid}.cta.title">Tell us about your space</h2>
  <p data-e="{pid}.cta.text">Share a few photos and your floor plan on WhatsApp. We'll call back with ideas and a rough budget range.</p></div>
  <div class="cta-actions"><a class="btn btn-light" data-href="wa" href="https://wa.me/{BIZ['whatsapp']}" target="_blank" rel="noopener">{icon('whatsapp')}Chat on WhatsApp</a>
  <a class="btn btn-ghost-light" href="{rel(cur, 'contact')}#enquiry">Book a site visit</a></div>
 </div>
</section>'''

def gallery_grid(cur, keys, pid, sec='gallery', cls='g-grid'):
    items = []
    for i, k in enumerate(keys):
        items.append(f'<li><button class="g-item" data-full="{asset(cur, "assets/images/" + IMG[k]["native"]["1280"]["file"])}" aria-label="View larger: {e(IMG[k]["alt"])}">'
                     f'{img(cur, k, "(max-width:700px) 50vw, 33vw", slot=f"{pid}.{sec}.{i}")}{icon("expand","ic g-zoom")}</button></li>')
    return f'<ul class="{cls}" data-gallery>{"".join(items)}</ul>'

def faq_block(pid, faqs, sec='faq'):
    q = ''.join(f'<details class="faq"><summary><span data-e="{pid}.{sec}.q{i}">{e(a)}</span>{icon("plus","ic plus")}</summary><p data-e="{pid}.{sec}.a{i}">{e(b)}</p></details>' for i, (a, b) in enumerate(faqs))
    return q

def faq_schema(faqs):
    return {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": a, "acceptedAnswer": {"@type": "Answer", "text": b}} for a, b in faqs]}

def service_cards(cur, items, pid):
    out = []
    for p, n, ic, k, s in items:
        out.append(f'<li><a class="svc-card" href="{rel(cur, p)}">{img(cur, k, "(max-width:600px) 100vw, (max-width:1100px) 50vw, 33vw")}'
                   f'<span class="svc-body">{icon(ic, "ic svc-ic")}<span class="svc-name">{e(n)}</span><span class="svc-sum">{e(s)}</span><span class="more">Explore {icon("arrow")}</span></span></a></li>')
    return f'<ul class="svc-grid">{"".join(out)}</ul>'

def contact_block(cur, pid, heading='Book a consultation'):
    svc_opts = ''.join(f'<option>{e(s[1])}</option>' for s in HOME) + ''.join(f'<option>{e(s[1])} (Office/Commercial)</option>' for s in BUILD)
    return f'''<section class="contact" id="enquiry" data-s="{pid}.contact">
 <div class="wrap contact-grid">
  <div class="contact-form-wrap">
   <p class="eyebrow">Enquiry</p>
   <h2 class="h2" data-e="{pid}.contact.title">{e(heading)}</h2>
   <p class="muted" data-e="{pid}.contact.text">Fill this in and tap send. Your enquiry opens in WhatsApp, ready to send to our design team.</p>
   <form class="enquiry" novalidate>
    <div class="f-row"><label for="f-name-{pid}">Your name</label><input id="f-name-{pid}" name="name" autocomplete="name" required maxlength="80"></div>
    <div class="f-row"><label for="f-phone-{pid}">Phone</label><input id="f-phone-{pid}" name="phone" type="tel" autocomplete="tel" inputmode="tel" required maxlength="16" pattern="[0-9+ ]{{10,16}}"></div>
    <div class="f-row"><label for="f-svc-{pid}">Service</label><select id="f-svc-{pid}" name="service"><option value="">Choose a service</option>{svc_opts}</select></div>
    <div class="f-2">
     <div class="f-row"><label for="f-date-{pid}">Preferred visit date</label><input id="f-date-{pid}" name="date" type="date"></div>
     <div class="f-row"><label for="f-loc-{pid}">Site location</label><input id="f-loc-{pid}" name="location" maxlength="80" placeholder="Area, city"></div>
    </div>
    <div class="f-row"><label for="f-msg-{pid}">Message</label><textarea id="f-msg-{pid}" name="message" rows="3" maxlength="600" placeholder="Rooms, size, budget, timeline"></textarea></div>
    <p class="f-error" role="alert" hidden></p>
    <button class="btn btn-wide" type="submit">{icon('whatsapp')}Send on WhatsApp</button>
    <p class="f-note">We don't store this form on the website. It opens WhatsApp with your details filled in.</p>
   </form>
  </div>
  <div class="contact-side">
   <div class="map-wrap" data-s="{pid}.map"><iframe class="map" data-map title="Map showing our studio location" src="https://www.google.com/maps?q={e(quote(BIZ['mapQuery'], safe=''))}&amp;output=embed" loading="eager" referrerpolicy="no-referrer-when-downgrade" width="600" height="420"></iframe></div>
   <ul class="quick">
    <li><a data-href="tel" href="tel:{BIZ['phone']}">{icon('phone')}<span><small>Call</small><b data-b="phone-display">{e(BIZ['phoneDisplay'])}</b></span></a></li>
    <li><a data-href="wa" href="https://wa.me/{BIZ['whatsapp']}" target="_blank" rel="noopener">{icon('whatsapp')}<span><small>WhatsApp</small><b data-b="wa-display">{e(BIZ['phoneDisplay'])}</b></span></a></li>
    <li><a data-href="mail" href="mailto:{BIZ['email']}">{icon('mail')}<span><small>Email</small><b data-b="email">{e(BIZ['email'])}</b></span></a></li>
    <li><a data-href="map" href="{e(BIZ['mapsUrl'])}" target="_blank" rel="noopener">{icon('pin')}<span><small>Studio</small><b data-b="address">{e(BIZ['address'])}</b></span></a></li>
   </ul>
  </div>
 </div>
</section>'''

def sec_head(pid, sec, eyebrow, title, lead=None, center=False):
    l = f'<p class="lead" data-e="{pid}.{sec}.lead">{e(lead)}</p>' if lead else ''
    return f'<div class="sec-head{" center" if center else ""}"><p class="eyebrow" data-e="{pid}.{sec}.eyebrow">{e(eyebrow)}</p><h2 class="h2 reveal" data-e="{pid}.{sec}.title">{e(title)}</h2>{l}</div>'

# ------------------------------------------------------------------ schema
def local_business():
    return {"@context": "https://schema.org", "@type": ["LocalBusiness", "ProfessionalService"], "@id": CANON + "#business",
            "name": BIZ['name'], "description": BIZ['tagline'], "url": CANON, "telephone": BIZ['phone'], "email": BIZ['email'],
            "image": CANON + "assets/images/og-share.jpg",
            "address": {"@type": "PostalAddress", "streetAddress": BIZ['street'], "addressLocality": BIZ['city'], "addressRegion": BIZ['state'], "postalCode": BIZ['pincode'], "addressCountry": "IN"},
            "areaServed": [{"@type": "City", "name": a} for a in BIZ['areas']],
            "sameAs": [BIZ[s] for s in ['facebook', 'instagram', 'youtube', 'pinterest']]}

def crumb_schema(crumbs, path):
    items = [('', 'Home')] + crumbs
    return {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": CANON + (p + '/' if p else '')} for i, (p, n) in enumerate(items)]}

# ------------------------------------------------------------------ page shell
CSP = ("default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; "
       "frame-src https://www.google.com https://maps.google.com https://www.youtube-nocookie.com; connect-src 'self'; "
       "form-action 'self' https://formspree.io https://api.web3forms.com; base-uri 'self'; object-src 'none'")

def shell(p):
    cur = p['path']
    body = p['body'](cur, p)
    canon = CANON + (cur + '/' if cur else '')
    schemas = [local_business()] + ([crumb_schema(p['crumbs'], cur)] if p['crumbs'] else []) + p['schema']
    ld = ''.join(f'<script type="application/ld+json">{json.dumps(s, ensure_ascii=False)}</script>' for s in schemas)
    a = lambda x: asset(cur, x)
    title = f"{p['title']} | {BIZ['name']}" if p['id'] != 'home' else f"{BIZ['name']} | Interior Designers in {BIZ['city']}"
    return f'''<!DOCTYPE html>
<html lang="en-IN" data-root="{a('') or './'}" data-page="{p['id']}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="{CSP}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>{e(title)}</title>
<meta name="description" content="{e(p['desc'])}">
<link rel="canonical" href="{canon}">
<meta name="robots" content="index, follow, max-image-preview:standard, noai, noimageai">
<meta name="theme-color" content="#14211d">
<meta property="og:type" content="website"><meta property="og:site_name" content="{e(BIZ['name'])}">
<meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(p['desc'])}">
<meta property="og:url" content="{canon}"><meta property="og:image" content="{CANON}assets/images/og-share.jpg">
<meta property="og:locale" content="en_IN">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{e(title)}">
<meta name="twitter:description" content="{e(p['desc'])}"><meta name="twitter:image" content="{CANON}assets/images/og-share.jpg">
<link rel="icon" href="{a('assets/images/favicon.svg')}" type="image/svg+xml">
<link rel="preload" href="{a('assets/fonts/oswald-500.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{a('assets/fonts/fonts.css')}">
<link rel="stylesheet" href="{a('assets/css/styles.css')}">
<link rel="stylesheet" href="{a('assets/css/responsive.css')}">
{ld}
</head>
<body>
{SPRITE}
<noscript><p class="noscript">Please enable JavaScript to view this website.</p></noscript>
{header(cur)}
<main id="main" class="main">
{body}
</main>
{footer(cur)}
<script src="{a('assets/js/site-config.js')}"></script>
<script src="{a('data/tenants.js')}"></script>
<script src="{a('assets/js/protect.js')}"></script>
<script src="{a('assets/js/tenant.js')}"></script>
<script src="{a('assets/js/navigation.js')}"></script>
<script src="{a('assets/js/gallery.js')}"></script>
<script src="{a('assets/js/main.js')}"></script>
</body>
</html>'''

# ------------------------------------------------------------------ page bodies
def home_body(cur, p):
    pid = 'home'; a = lambda x: asset(cur, x)
    hero = f'''<section class="hero" data-s="home.hero">
 <div class="hero-media" data-e-video="home.hero.video" data-dims='{{"d":[1280,720],"t":[960,1280],"m":[720,1280]}}'>
  <picture class="hero-poster" data-e-img="home.hero.poster" data-dims='{{"d":[1920,1080],"t":[1200,1600],"m":[800,1422]}}'>
   <source media="(max-width:600px)" srcset="{a('assets/images/hero-poster-m.webp')}" width="800" height="1422">
   <source media="(max-width:1100px)" srcset="{a('assets/images/hero-poster-t.webp')}" width="1200" height="1600">
   <img src="{a('assets/images/hero-poster-d.webp')}" width="1920" height="1080" alt="Sunlit living room with a long ribbon window" fetchpriority="high" loading="eager" decoding="async" draggable="false">
  </picture>
  <video class="hero-video" muted loop playsinline autoplay preload="none" disablepictureinpicture controlslist="nodownload noplaybackrate noremoteplayback" aria-hidden="true"
   data-src-d="{a('assets/media/showreel-d.mp4')}" data-src-t="{a('assets/media/showreel-t.mp4')}" data-src-m="{a('assets/media/showreel-m.mp4')}"></video>
 </div>
 <div class="hero-shade" aria-hidden="true"></div>
 <div class="hero-geo" aria-hidden="true"><span></span><span></span><span></span></div>
 <div class="wrap hero-in">
  <p class="eyebrow light"><span data-b="city">{e(BIZ['city'])}</span> · Interior design studio</p>
  <h1 class="hero-title anim-words" data-e="home.hero.title">Homes that feel made for you</h1>
  <div class="hero-actions">
   <a class="btn btn-light" href="{rel(cur, 'contact')}#enquiry" data-e="home.hero.cta">Book a free consultation</a>
   <a class="link-light" href="{rel(cur, 'projects')}">View our work {icon('arrow')}</a>
  </div>
 </div>
 <button class="hero-sound" hidden aria-label="Pause showreel">{icon('play')}</button>
</section>'''
    stats = ''.join(f'<li><b data-e="home.trust.v{i}" class="count">{e(v)}</b><span data-e="home.trust.l{i}">{e(l)}</span></li>' for i, (v, l) in enumerate(SITECFG['stats']))
    marquee_items = ['Factory-finished modules', 'Itemised quotations', '3D before you build', 'In-house site supervision', 'Written warranty', 'Homes · Offices · Commercial']
    mq = ''.join(f'<li>{icon("check")}{e(x)}</li>' for x in marquee_items)
    trust = f'''<section class="trust" data-s="home.trust" aria-label="Highlights">
 <div class="wrap"><ul class="stats">{stats}</ul></div>
 <div class="marquee" aria-hidden="true"><ul>{mq}{mq}</ul></div>
</section>'''
    # portfolio preview with categories
    cats = [('kitchen','Modular Kitchen',['kitchen-timber-island','kitchen-blue-gloss','kitchen-white-island']),
            ('pooja','Pooja & Display',['living-shelf-styling','kitchen-shaker','living-sideboard']),
            ('wardrobe','Wardrobe',['bed-tall-unit','bed-white-panel','bed-grey-calm']),
            ('living','Living',['living-wood-feature','living-arch-mirror','living-rattan-pendants']),
            ('bedroom','Bedroom',['bed-panel-headboard','bed-chandelier']),
            ('office','Office',['office-glass-cabins'])]
    tabs = '<button class="chip is-on" data-filter="all" aria-pressed="true">All</button>' + ''.join(f'<button class="chip" data-filter="{c}" aria-pressed="false">{n}</button>' for c, n, _ in cats)
    tiles = []; i = 0
    for c, n, ks in cats:
        for k in ks:
            tiles.append(f'<li data-cat="{c}"><button class="g-item" data-full="{a("assets/images/" + IMG[k]["native"]["1280"]["file"])}" aria-label="View larger: {e(IMG[k]["alt"])}">'
                         f'{img(cur, k, "(max-width:700px) 50vw, 25vw", slot=f"home.portfolio.{i}")}<span class="g-cap">{e(n)}</span></button></li>'); i += 1
    portfolio = f'''<section class="sec portfolio" data-s="home.portfolio">
 <div class="wrap">{sec_head(pid, 'portfolio', 'Selected work', 'Rooms we have shaped', 'A few favourite spaces across kitchens, storage, living rooms and offices.')}
 <div class="chips" role="group" aria-label="Filter projects">{tabs}</div>
 <ul class="p-grid" data-gallery>{''.join(tiles)}</ul>
 <p class="center-btn"><a class="btn btn-ghost" href="{rel(cur, 'projects')}">See full portfolio {icon('arrow')}</a></p></div>
</section>'''
    cat_cards = [('home-interior-design', 'Home Interior', 'home', 'living-arched-windows', HOME[0][5]),
                 ('office-interior', 'Office Interior', 'briefcase', 'office-panorama', CATS['office-interior']['intro']),
                 ('commercial-interior', 'Commercial Interior', 'store', 'office-coworking', CATS['commercial-interior']['intro'])]
    services = f'''<section class="sec services geo-bg" data-s="home.services">
 <div class="wrap">{sec_head(pid, 'services', 'What we do', 'Three studios, one standard')}
 {service_cards(cur, cat_cards, pid)}</div>
</section>'''
    reel = f'''<section class="sec reel" data-s="home.showreel">
 <div class="wrap">{sec_head(pid, 'showreel', 'Showreel', 'Walk through our spaces', None, True)}
 <div class="reel-frame" data-e-video="home.showreel.video" data-dims='{{"d":[1280,720],"t":[960,1280],"m":[720,1280]}}'>
  <video class="reel-video" controls playsinline preload="none" disablepictureinpicture controlslist="nodownload noplaybackrate" poster="{a('assets/images/' + IMG['kitchen-timber-island']['banner']['d']['file'])}"
   data-src-d="{a('assets/media/showreel-d.mp4')}" data-src-t="{a('assets/media/showreel-t.mp4')}" data-src-m="{a('assets/media/showreel-m.mp4')}" aria-label="Studio showreel video"></video>
 </div></div>
</section>'''
    proc = ''.join(f'<li class="reveal"><span class="step-n">{i+1:02d}</span><h3 data-e="home.process.t{i}">{e(t)}</h3><p data-e="home.process.d{i}">{e(d)}</p></li>' for i, (t, d) in enumerate(PROCESS))
    process = f'''<section class="sec process" data-s="home.process">
 <div class="wrap">{sec_head(pid, 'process', 'How we work', 'Five clear steps, no surprises')}<ol class="steps">{proc}</ol></div>
</section>'''
    why = ''.join(f'<li class="reveal">{icon(ic, "ic why-ic")}<h3 data-e="home.why.t{i}">{e(t)}</h3><p data-e="home.why.d{i}">{e(d)}</p></li>' for i, (ic, t, d) in enumerate(WHY))
    whyb = f'''<section class="sec why dark" data-s="home.why">
 <div class="wrap why-grid"><div class="why-img">{img(cur, 'craft-carpentry', '(max-width:900px) 100vw, 45vw', slot='home.why.img')}</div>
 <div>{sec_head(pid, 'why', 'Why choose us', 'Craft you can check, at every step')}<ul class="why-list">{why}</ul></div></div>
</section>'''
    tst = testimonials_list(cur, pid)
    testi = f'''<section class="sec testi" data-s="home.testimonials">
 <div class="wrap">{sec_head(pid, 'testimonials', 'Client stories', 'In our clients’ words')}{tst}</div>
</section>'''
    pricing = f'''<section class="sec pricing geo-bg" data-s="home.pricing">
 <div class="wrap">{sec_head(pid, 'pricing', 'Packages', 'Plan with a clear starting point', 'Indicative starting prices. Your final quote depends on size, materials and scope.', True)}{pricing_cards(cur, pid)}</div>
</section>'''
    areas = ''.join(f'<li><a href="{rel(cur, "service-areas")}">{icon("pin")}<span>{e(x)}</span></a></li>' for x in BIZ['areas'])
    area = f'''<section class="sec areas" data-s="home.areas">
 <div class="wrap">{sec_head(pid, 'areas', 'Service areas', 'Designing across Tamil Nadu')}<ul class="area-list" data-b-list="areas">{areas}</ul></div>
</section>'''
    faqs = f'''<section class="sec faqs" data-s="home.faq">
 <div class="wrap faq-grid"><div>{sec_head(pid, 'faq', 'FAQ', 'About your interior project')}<a class="btn btn-ghost" href="{rel(cur, 'faq')}">All questions {icon('arrow')}</a></div>
 <div class="faq-list">{faq_block(pid, FAQS[:5])}</div></div>
</section>'''
    insta_keys = ['living-boho', 'kitchen-marble-island', 'bath-marble-vanity', 'bed-round-mirror', 'dining-green-chairs', 'living-teal-wall']
    insta = ''.join(f'<li><a data-href="instagram" href="{e(BIZ["instagram"])}" target="_blank" rel="noopener" aria-label="Open our Instagram">{img(cur, k, "(max-width:700px) 33vw, 16vw", slot=f"home.insta.{i}")}<span class="ig-ov">{icon("instagram")}</span></a></li>' for i, k in enumerate(insta_keys))
    ig = f'''<section class="sec insta" data-s="home.instagram">
 <div class="wrap">{sec_head(pid, 'instagram', 'Instagram', 'Fresh from site', None, True)}<ul class="ig-grid">{insta}</ul></div>
</section>'''
    return hero + trust + portfolio + services + reel + process + whyb + testi + pricing + area + faqs + ig + cta_band(cur, pid) + contact_block(cur, pid)

def testimonials_list(cur, pid):
    out = []
    for i, (n, loc, t, kind) in enumerate(TESTIMONIALS):
        vid = (f'<div class="t-video" data-e-yt="{pid}.testimonials.v{i}" data-yt=""><p class="t-vph">{icon("play")}Video testimonial placeholder</p></div>' if kind == 'video' else '')
        out.append(f'<li class="t-card reveal"><span class="t-flag">Placeholder</span>{icon("quote", "ic t-q")}{vid}<blockquote data-e="{pid}.testimonials.t{i}">{e(t)}</blockquote>'
                   f'<p class="t-who"><span class="t-av" aria-hidden="true">{e(n[0])}</span><span><b data-e="{pid}.testimonials.n{i}">{e(n)}</b><small data-e="{pid}.testimonials.l{i}">{e(loc)}</small></span></p></li>')
    return f'<ul class="t-grid">{"".join(out)}</ul>'

def pricing_cards(cur, pid):
    out = []
    for i, row in enumerate(PRICING):
        name, pre, price, sub, feats = row[:5]; feat = len(row) > 5
        fl = ''.join(f'<li>{icon("check")}<span data-e="{pid}.pricing.f{i}{j}">{e(f)}</span></li>' for j, f in enumerate(feats))
        out.append(f'<li class="price{" featured" if feat else ""}">{"<span class=badge>Most chosen</span>" if feat else ""}<h3 data-e="{pid}.pricing.n{i}">{e(name)}</h3><p class="p-sub" data-e="{pid}.pricing.s{i}">{e(sub)}</p>'
                   f'<p class="p-amt"><small>{e(pre)}</small><b data-e="{pid}.pricing.p{i}">{e(price)}</b></p><ul>{fl}</ul>'
                   f'<a class="btn{"" if feat else " btn-ghost"} btn-wide" href="{rel(cur, "contact")}#enquiry">Get a quote</a></li>')
    return f'<ul class="price-grid">{"".join(out)}</ul>'

def svc_page_body(svc, cat):
    def body(cur, p):
        pid = p['id']
        if cat is None:
            slug, name, ic, key, gal, summary, points, scope, faqs = svc
            lead = summary; ctx = None
            related = [(f'home-interior-design/{s[0]}' if s[0] != 'home-interior-design' else 'home-interior-design', s[1], s[2], s[3], s[5]) for s in HOME if s[0] != slug][:3]
        else:
            slug, name, ic, key, gal, summary, points = svc
            c = CATS[cat]
            lead = f"{summary} {c['frame']}."
            ctx = c['context'].format(x=name.lower())
            scope = points
            faqs = [(f"Do you handle {name.lower()} {c['frame']} as a standalone job?", f"Yes. We take {name.lower()} as a standalone package or as part of a complete {c['name'].lower()} fit-out, coordinated with ceiling, lighting and electrical work."),
                    ("Will the work disturb our operations?", "We plan noisy and dusty work for off-hours or weekends where possible, and share a day-by-day schedule before starting.")]
            related = [(f'{cat}/{s[0]}', s[1], s[2], s[3], s[5]) for s in BUILD if s[0] != slug][:3]
        pts = ''.join(f'<li class="reveal">{icon("check")}<span data-e="{pid}.features.{i}">{e(t)}</span></li>' for i, t in enumerate(points))
        sc = ''.join(f'<li><span data-e="{pid}.scope.{i}">{e(t)}</span></li>' for i, t in enumerate(scope))
        crumbs = p['crumbs']
        intro_extra = f'<p data-e="{pid}.intro.context">{e(ctx)}</p>' if ctx else ''
        return (page_hero(cur, pid, (CATS[cat]['name'] if cat else 'Home Interior'), name + ('' if cat is None else ' ' + CATS[cat]['frame'].replace('for ', 'for ')), lead, key, crumbs) +
            f'''<section class="sec intro" data-s="{pid}.intro">
 <div class="wrap intro-grid">
  <div><p class="eyebrow">Overview</p><h2 class="h2" data-e="{pid}.intro.title">What we deliver</h2>
   <p class="lead" data-e="{pid}.intro.text">{e(lead)}</p>{intro_extra}
   <div class="intro-cta"><a class="btn" href="{rel(cur, 'contact')}#enquiry">Get a quote</a><a class="btn btn-ghost" data-href="wa" href="https://wa.me/{BIZ['whatsapp']}" target="_blank" rel="noopener">{icon('whatsapp')}WhatsApp</a></div>
  </div>
  <div class="intro-img">{img(cur, gal[0], '(max-width:900px) 100vw, 45vw', slot=pid + '.intro.img')}</div>
 </div>
</section>
<section class="sec features geo-bg" data-s="{pid}.features"><div class="wrap two-col">
 <div><p class="eyebrow">Highlights</p><h2 class="h2">Key features</h2><ul class="tick-list">{pts}</ul></div>
 <div><p class="eyebrow">Scope</p><h2 class="h2">What's included</h2><ul class="scope-list">{sc}</ul></div>
</div></section>
<section class="sec" data-s="{pid}.gallery"><div class="wrap">{sec_head(pid, 'gallery', 'Gallery', name + ' ideas')}{gallery_grid(cur, [key] + gal, pid)}</div></section>
<section class="sec faqs" data-s="{pid}.faq"><div class="wrap faq-grid"><div><p class="eyebrow">FAQ</p><h2 class="h2">Common questions</h2></div><div class="faq-list">{faq_block(pid, faqs)}</div></div></section>
<section class="sec related" data-s="{pid}.related"><div class="wrap">{sec_head(pid, 'related', 'Related', 'You may also need')}{service_cards(cur, related, pid)}</div></section>''' + cta_band(cur, pid))
    return body

def svc_faqs(svc, cat):
    if cat is None: return svc[8]
    name = svc[1]; c = CATS[cat]
    return [(f"Do you handle {name.lower()} {c['frame']} as a standalone job?", f"Yes. We take {name.lower()} as a standalone package or as part of a complete {c['name'].lower()} fit-out, coordinated with ceiling, lighting and electrical work."),
            ("Will the work disturb our operations?", "We plan noisy and dusty work for off-hours or weekends where possible, and share a day-by-day schedule before starting.")]

def hub_body(kind):
    def body(cur, p):
        pid = p['id']
        if kind == 'home':
            items = [(f'home-interior-design/{s[0]}', s[1], s[2], s[3], s[5]) for s in HOME if s[0] != 'home-interior-design']
            title, lead, key, gal = 'Home interiors', HOME[0][5], 'living-arched-windows', HOME[0][4]
            faqs = HOME[0][8]; eyebrow = 'Home Interior'
        else:
            c = CATS[kind]
            items = [(f'{kind}/{s[0]}', s[1], s[2], s[3], s[5]) for s in BUILD]
            title, lead, key, gal, eyebrow = c['name'] + ' services', c['intro'], c['img'], c['gallery'], c['name']
            faqs = [(f"Do you provide turnkey {c['name'].lower()}?", "Yes. We handle design, civil, electrical, HVAC coordination, carpentry and finishing under one contract."),
                    ("Can you work with our landlord's fit-out guidelines?", "Yes. Share the building's fit-out manual and we'll prepare drawings and approvals accordingly.")]
        return (page_hero(cur, pid, eyebrow, title, lead, key, p['crumbs']) +
                f'<section class="sec" data-s="{pid}.services"><div class="wrap">{sec_head(pid, "services", "Services", "Choose a service")}{service_cards(cur, items, pid)}</div></section>'
                f'<section class="sec geo-bg" data-s="{pid}.gallery"><div class="wrap">{sec_head(pid, "gallery", "Gallery", "Recent spaces")}{gallery_grid(cur, gal, pid)}</div></section>'
                f'<section class="sec faqs" data-s="{pid}.faq"><div class="wrap faq-grid"><div><p class="eyebrow">FAQ</p><h2 class="h2">Questions</h2></div><div class="faq-list">{faq_block(pid, faqs)}</div></div></section>'
                + cta_band(cur, pid))
    return body

def hub_faqs(kind):
    if kind == 'home': return HOME[0][8]
    c = CATS[kind]
    return [(f"Do you provide turnkey {c['name'].lower()}?", "Yes. We handle design, civil, electrical, HVAC coordination, carpentry and finishing under one contract."),
            ("Can you work with our landlord's fit-out guidelines?", "Yes. Share the building's fit-out manual and we'll prepare drawings and approvals accordingly.")]

def projects_body(cur, p):
    pid = p['id']
    cards = ''.join(f'<li><a class="proj-card" href="{rel(cur, "projects/" + s)}">{img(cur, k, "(max-width:700px) 100vw, 50vw")}<span class="proj-meta"><small>{e(cat)} · {e(loc)}</small><b>{e(n)}</b></span></a></li>' for s, n, loc, cat, k, _, _ in PROJECTS)
    return (page_hero(cur, pid, 'Portfolio', 'Projects', 'A selection of homes, offices and commercial spaces. Project names are illustrative for this demo website.', 'living-open-plan', p['crumbs']) +
            f'<section class="sec" data-s="{pid}.list"><div class="wrap"><ul class="proj-grid">{cards}</ul></div></section>' + cta_band(cur, pid))

def project_body(pr):
    s, n, loc, cat, k, gal, txt = pr
    def body(cur, p):
        pid = p['id']
        facts = ''.join(f'<li><small>{a}</small><b data-e="{pid}.story.f{i}">{e(b)}</b></li>' for i, (a, b) in enumerate([('Category', cat), ('Location', loc), ('Scope', 'Design and execution')]))
        return (page_hero(cur, pid, cat, n, txt, k, p['crumbs']) +
                f'<section class="sec" data-s="{pid}.story"><div class="wrap intro-grid"><div><p class="eyebrow">The brief</p><h2 class="h2" data-e="{pid}.story.title">About this project</h2><p class="lead" data-e="{pid}.story.text">{e(txt)}</p>'
                f'<p class="muted" data-e="{pid}.story.note">Demo project: replace with your own project story, photos and client permission.</p></div><ul class="facts">{facts}</ul></div></section>'
                f'<section class="sec geo-bg" data-s="{pid}.gallery"><div class="wrap">{sec_head(pid, "gallery", "Gallery", "Project photos")}{gallery_grid(cur, gal, pid)}</div></section>' + cta_band(cur, pid))
    return body

def gallery_body(cur, p):
    pid = p['id']
    groups = [('Living', 'living'), ('Kitchens', 'modular-kitchen'), ('Bedrooms', 'bedroom'), ('Bathrooms', 'bathroom'), ('Office', 'office'), ('Commercial', 'commercial')]
    chips = '<button class="chip is-on" data-filter="all" aria-pressed="true">All</button>' + ''.join(f'<button class="chip" data-filter="{c}" aria-pressed="false">{n}</button>' for n, c in groups)
    tiles = []; i = 0
    for n, c in groups:
        for k, m in IMG.items():
            if m['categories'][0] == c or (c == 'living' and m['categories'][0] in ('living',)):
                tiles.append(f'<li data-cat="{c}"><button class="g-item" data-full="{asset(cur, "assets/images/" + m["native"]["1280"]["file"])}" aria-label="View larger: {e(m["alt"])}">{img(cur, k, "(max-width:700px) 50vw, 25vw", slot=f"gallery.grid.{i}")}</button></li>'); i += 1
    return (page_hero(cur, pid, 'Gallery', 'Gallery', 'Browse spaces by room. Tap any photo to view it larger.', 'living-gallery-wall', p['crumbs']) +
            f'<section class="sec" data-s="{pid}.grid"><div class="wrap"><div class="chips" role="group" aria-label="Filter gallery">{chips}</div><ul class="p-grid" data-gallery>{"".join(tiles)}</ul></div></section>' + cta_band(cur, pid))

def about_body(cur, p):
    pid = p['id']
    return (page_hero(cur, pid, 'About us', 'Design that starts with how you live', 'We are an interior design and build studio working across Tamil Nadu.', 'team-presentation', p['crumbs']) +
            f'''<section class="sec" data-s="{pid}.story"><div class="wrap intro-grid">
<div><p class="eyebrow">Our story</p><h2 class="h2" data-e="{pid}.story.title">A studio built around listening</h2>
<p class="lead" data-e="{pid}.story.p1">We believe a good interior starts with understanding the people who will live or work in it: their routines, their storage, their light, their budget.</p>
<p data-e="{pid}.story.p2">Our designers, site supervisors and craftspeople work as one team, so the drawings you approve are the spaces you receive. Replace this text with your studio's own story in the admin dashboard.</p></div>
<div class="intro-img">{img(cur, 'plans-desk', '(max-width:900px) 100vw, 45vw', slot=pid + '.story.img')}</div></div></section>
<section class="sec dark why" data-s="{pid}.values"><div class="wrap">{sec_head(pid, 'values', 'What we value', 'Four promises we keep')}<ul class="why-list four">{''.join(f'<li>{icon(ic, "ic why-ic")}<h3>{e(t)}</h3><p>{e(d)}</p></li>' for ic, t, d in WHY)}</ul></div></section>
<section class="sec" data-s="{pid}.process"><div class="wrap">{sec_head(pid, 'process', 'Process', 'How a project runs')}<ol class="steps">{''.join(f'<li><span class="step-n">{i+1:02d}</span><h3>{e(t)}</h3><p>{e(d)}</p></li>' for i, (t, d) in enumerate(PROCESS))}</ol></div></section>''' + cta_band(cur, pid))

def team_body(cur, p):
    pid = p['id']
    roles = [('Principal Designer', BIZ['designer']), ('Project Manager', 'Team member name'), ('Site Supervisor', 'Team member name'), ('3D Visualiser', 'Team member name')]
    cards = ''.join(f'<li class="team-card"><span class="team-av" aria-hidden="true">{icon("eye")}</span><b data-e="{pid}.team.n{i}">{e(n)}</b><small data-e="{pid}.team.r{i}">{e(r)}</small></li>' for i, (r, n) in enumerate(roles))
    return (page_hero(cur, pid, 'Our team', 'The people behind your project', 'Designers, managers and craftspeople working as one team.', 'team-meeting', p['crumbs']) +
            f'<section class="sec" data-s="{pid}.team"><div class="wrap">{sec_head(pid, "team", "Team", "Meet the studio", "Add team photos and names in the admin dashboard.")}<ul class="team-grid">{cards}</ul></div></section>' + cta_band(cur, pid))

def process_body(cur, p):
    pid = p['id']
    steps = ''.join(f'<li><span class="step-n">{i+1:02d}</span><h3 data-e="{pid}.steps.t{i}">{e(t)}</h3><p data-e="{pid}.steps.d{i}">{e(d)}</p></li>' for i, (t, d) in enumerate(PROCESS))
    return (page_hero(cur, pid, 'Process', 'From first call to handover', 'A clear, five-step process with approvals at every stage.', 'plans-drafting', p['crumbs']) +
            f'<section class="sec" data-s="{pid}.steps"><div class="wrap">{sec_head(pid, "steps", "Step by step", "Our five-step process")}<ol class="steps big">{steps}</ol></div></section>'
            f'<section class="sec geo-bg" data-s="{pid}.gallery"><div class="wrap">{sec_head(pid, "gallery", "Behind the scenes", "Drawings, workshop and site")}{gallery_grid(cur, ["plans-drafting", "plans-desk", "craft-carpentry", "team-meeting"], pid)}</div></section>' + cta_band(cur, pid))

def pricing_body(cur, p):
    pid = p['id']
    return (page_hero(cur, pid, 'Pricing', 'Packages and starting prices', 'Indicative starting points to help you plan. Every quote is itemised for your space.', 'kitchen-marble-island', p['crumbs']) +
            f'<section class="sec" data-s="{pid}.pricing"><div class="wrap">{sec_head(pid, "pricing", "Packages", "Choose a starting point", None, True)}{pricing_cards(cur, pid)}<p class="muted center small-note" data-e="{pid}.pricing.note">Prices are indicative starting points, exclude civil work and taxes unless stated, and are confirmed only in a written quotation.</p></div></section>' + cta_band(cur, pid))

def testimonials_body(cur, p):
    pid = p['id']
    return (page_hero(cur, pid, 'Testimonials', 'Client stories', 'Reviews from our clients. Placeholders are clearly marked until real reviews are added.', 'living-neutral-sofa', p['crumbs']) +
            f'<section class="sec" data-s="{pid}.testimonials"><div class="wrap">{testimonials_list(cur, pid)}</div></section>' + cta_band(cur, pid))

def faq_body(cur, p):
    pid = p['id']
    return (page_hero(cur, pid, 'FAQ', 'Frequently asked questions', 'Answers about timelines, payments, warranty and process.', 'kitchen-quartz-counter', p['crumbs']) +
            f'<section class="sec faqs" data-s="{pid}.faq"><div class="wrap narrow"><div class="faq-list">{faq_block(pid, FAQS)}</div></div></section>' + cta_band(cur, pid))

def areas_body(cur, p):
    pid = p['id']
    areas = ''.join(f'<li><span>{icon("pin")}<span>{e(x)}</span></span></li>' for x in BIZ['areas'])
    return (page_hero(cur, pid, 'Service areas', f'Interior design across Tamil Nadu', f'Based in {BIZ["city"]}, we design and execute projects in these cities and nearby towns.', 'ext-garden-modern', p['crumbs']) +
            f'<section class="sec" data-s="{pid}.list"><div class="wrap">{sec_head(pid, "list", "Where we work", "Cities we serve")}<ul class="area-list" data-b-list="areas">{areas}</ul>'
            f'<p class="lead" data-e="{pid}.list.note">Not on the list? Message us. For sites outside our regular areas we may add travel and logistics costs, shown separately in your quote.</p></div></section>' + cta_band(cur, pid))

def blog_body(cur, p):
    pid = p['id']
    cards = ''.join(f'<li><a class="proj-card" href="{rel(cur, "blog/" + s)}">{img(cur, k, "(max-width:700px) 100vw, 33vw")}<span class="proj-meta"><small>Guide</small><b>{e(t)}</b></span></a></li>' for s, t, k, _ in BLOG)
    return (page_hero(cur, pid, 'Journal', 'Ideas and guides', 'Practical advice for planning your interior.', 'study-green', p['crumbs']) +
            f'<section class="sec" data-s="{pid}.list"><div class="wrap"><ul class="proj-grid three">{cards}</ul></div></section>' + cta_band(cur, pid))

def post_body(post):
    s, t, k, paras = post
    def body(cur, p):
        pid = p['id']
        ps = ''.join(f'<p data-e="{pid}.article.p{i}">{e(x)}</p>' for i, x in enumerate(paras))
        return (page_hero(cur, pid, 'Journal', t, paras[0], k, p['crumbs']) +
                f'<article class="sec" data-s="{pid}.article"><div class="wrap narrow prose">{ps}<p><a class="btn btn-ghost" href="{rel(cur, "blog")}">{icon("left")}Back to journal</a></p></div></article>' + cta_band(cur, pid))
    return body

def contact_body(cur, p):
    pid = p['id']
    return (page_hero(cur, pid, 'Contact', 'Let’s talk about your space', 'Call, WhatsApp or send an enquiry. We usually reply within one working day.', 'living-arch-mirror', p['crumbs']) +
            contact_block(cur, pid, 'Send an enquiry'))

LEGAL = json.load(open(os.path.join(ROOT, 'tools', 'legal.json')))
def legal_body(key):
    def body(cur, p):
        pid = p['id']; doc = LEGAL[key]
        secs = ''.join(f'<h2 data-e="{pid}.doc.h{i}">{e(h)}</h2>' + ''.join(f'<p data-e="{pid}.doc.p{i}_{j}">{e(x)}</p>' for j, x in enumerate(ps)) for i, (h, ps) in enumerate(doc['sections']))
        return (f'<section class="legal-hero" data-s="{pid}.hero"><div class="wrap narrow">{crumbs_html(cur, p["crumbs"])}<h1 data-e="{pid}.hero.title">{e(doc["title"])}</h1>'
                f'<p class="muted">Last updated: <span data-b="legal-date">{TODAY}</span></p></div></section>'
                f'<article class="sec" data-s="{pid}.doc"><div class="wrap narrow prose"><p class="lead" data-e="{pid}.doc.intro">{e(doc["intro"])}</p>{secs}'
                f'<p class="legal-note">This template is provided as a starting point and is not legal advice. Have it reviewed for your business.</p></div></article>')
    return body

def sitemap_body(cur, p):
    pid = p['id']
    groups = {}
    for q in PAGES:
        g = q.get('group', 'Pages')
        groups.setdefault(g, []).append(q)
    cols = ''.join(f'<div><h2>{e(g)}</h2><ul>' + ''.join(f'<li data-page="{q["id"]}"><a href="{rel(cur, q["path"])}">{e(q["title"])}</a></li>' for q in qs) + '</ul></div>' for g, qs in groups.items())
    return (f'<section class="legal-hero" data-s="{pid}.hero"><div class="wrap">{crumbs_html(cur, p["crumbs"])}<h1>Sitemap</h1><p class="muted">Every page on this website.</p></div></section>'
            f'<section class="sec" data-s="{pid}.list"><div class="wrap sitemap-cols">{cols}</div></section>')

# ------------------------------------------------------------------ register pages
def reg(pid, path, title, desc, crumbs, body, group, schema=None, prio='0.6'):
    page(pid, path, title, desc, crumbs, body, schema)
    PAGES[-1]['group'] = group; PAGES[-1]['prio'] = prio

reg('home', '', 'Home', f"{BIZ['name']} designs and builds homes, offices and commercial interiors in {BIZ['city']} and across Tamil Nadu. Modular kitchens, wardrobes, living rooms and turnkey fit-outs.", [], home_body, 'Main', [faq_schema(FAQS[:5])], '1.0')
reg('about', 'about', 'About Us', f"Meet {BIZ['name']}, an interior design and build studio in {BIZ['city']}. Our story, values and how we work.", [('about', 'About Us')], about_body, 'Main')
reg('team', 'team', 'Our Team', 'The designers, project managers and site supervisors who plan and deliver your interior project.', [('about', 'About Us'), ('team', 'Our Team')], team_body, 'Main')
reg('process', 'process', 'Our Process', 'Our five-step interior design process: meet, plan, visualise, build and handover, with approvals at every stage.', [('about', 'About Us'), ('process', 'Our Process')], process_body, 'Main')
reg('pricing', 'pricing', 'Pricing & Packages', 'Indicative starting prices for home interior packages, from essentials to complete villas. Itemised quotes for every project.', [('pricing', 'Pricing')], pricing_body, 'Main')
reg('testimonials', 'testimonials', 'Testimonials', 'Client stories and reviews of our home, office and commercial interior projects.', [('testimonials', 'Testimonials')], testimonials_body, 'Main')
reg('faq', 'faq', 'FAQ', 'Answers to common questions about interior design timelines, payments, warranty and our process.', [('faq', 'FAQ')], faq_body, 'Main', [faq_schema(FAQS)])
reg('service-areas', 'service-areas', 'Service Areas', f"Interior design services in {', '.join(BIZ['areas'][:5])} and other towns across Tamil Nadu.", [('service-areas', 'Service Areas')], areas_body, 'Main')
reg('home-interior-design', 'home-interior-design', 'Home Interior Design', 'Home interior design services: modular kitchens, wardrobes, living, bedroom, bathroom and complete home interiors.', [('home-interior-design', 'Home Interior')], hub_body('home'), 'Home Interior', [faq_schema(hub_faqs('home'))], '0.9')
for s in HOME[1:]:
    path = f'home-interior-design/{s[0]}'
    reg(path, path, s[1], f"{s[1]} by {BIZ['name']}: {s[5]}"[:158], [('home-interior-design', 'Home Interior'), (path, s[1])], svc_page_body(s, None), 'Home Interior', [faq_schema(svc_faqs(s, None))], '0.8')
for kind in ('office-interior', 'commercial-interior'):
    c = CATS[kind]
    reg(kind, kind, c['name'], f"{c['name']} services in {BIZ['city']}: " + c['intro'][:110], [(kind, c['name'])], hub_body(kind), c['name'], [faq_schema(hub_faqs(kind))], '0.9')
    for s in BUILD:
        path = f'{kind}/{s[0]}'
        reg(path, path, f"{s[1]} {c['frame'].replace('for ', 'for ').title().replace('For ', 'for ')}", f"{s[1]} {c['frame']} by {BIZ['name']}. {s[5]}."[:158], [(kind, c['name']), (path, s[1])], svc_page_body(s, kind), c['name'], [faq_schema(svc_faqs(s, kind))], '0.7')
reg('projects', 'projects', 'Projects', 'Selected home, office and commercial interior projects across Tamil Nadu.', [('projects', 'Projects')], projects_body, 'Projects', None, '0.8')
for pr in PROJECTS:
    path = f'projects/{pr[0]}'
    reg(path, path, f'{pr[1]}, {pr[2].split(",")[0]}', f"{pr[1]} in {pr[2]}: {pr[6]}"[:158], [('projects', 'Projects'), (path, pr[1])], project_body(pr), 'Projects')
reg('gallery', 'gallery', 'Gallery', 'Photo gallery of living rooms, kitchens, bedrooms, bathrooms, offices and commercial interiors.', [('gallery', 'Gallery')], gallery_body, 'Main', None, '0.8')
reg('blog', 'blog', 'Journal', 'Interior design guides and ideas: modular kitchens, bedroom storage and false ceilings.', [('blog', 'Journal')], blog_body, 'Journal')
for post in BLOG:
    path = f'blog/{post[0]}'
    reg(path, path, post[1], post[3][0][:155], [('blog', 'Journal'), (path, post[1])], post_body(post), 'Journal')
reg('contact', 'contact', 'Contact Us', f"Contact {BIZ['name']} in {BIZ['city']}: call, WhatsApp, email or send an enquiry. Studio location on the map.", [('contact', 'Contact Us')], contact_body, 'Main', None, '0.9')
for key, path, title in [('privacy', 'privacy-policy', 'Privacy Policy'), ('terms', 'terms-and-conditions', 'Terms & Conditions'), ('cookies', 'cookie-policy', 'Cookie Policy'),
                         ('disclaimer', 'disclaimer', 'Disclaimer'), ('refund', 'refund-and-return-policy', 'Refund & Return Policy')]:
    reg(path, path, title, f"{title} of {BIZ['name']}: " + LEGAL[key]['intro'][:110], [(path, title)], legal_body(key), 'Legal', None, '0.3')
reg('sitemap', 'sitemap', 'Sitemap', f"Sitemap listing every page on the {BIZ['name']} website.", [('sitemap', 'Sitemap')], sitemap_body, 'Legal', None, '0.3')

# ------------------------------------------------------------------ write
def main():
    for p in PAGES:
        d = os.path.join(ROOT, p['path'])
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, 'index.html'), 'w').write(shell(p))
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for p in PAGES:
        sm.append(f'<url><loc>{CANON}{p["path"] + "/" if p["path"] else ""}</loc><lastmod>{TODAY}</lastmod><priority>{p["prio"]}</priority></url>')
    sm.append('</urlset>')
    open(os.path.join(ROOT, 'sitemap.xml'), 'w').write('\n'.join(sm) + '\n')
    # page index for admin + tenants
    json.dump([{'id': p['id'], 'path': p['path'], 'title': p['title'], 'group': p['group']} for p in PAGES], open(os.path.join(ROOT, 'data', 'pages.json'), 'w'), indent=1)
    open(os.path.join(ROOT, 'data', 'pages.js'), 'w').write('window.SITE_PAGES=' + json.dumps([{'id': p['id'], 'path': p['path'], 'title': p['title'], 'group': p['group']} for p in PAGES]) + ';\n')
    svc = {'home-interior': [dict(slug=s[0], name=s[1], summary=s[5], features=s[6], scope=s[7], image=s[3], gallery=s[4], faqs=[dict(q=a, a=b) for a, b in s[8]]) for s in HOME]}
    for kind in CATS:
        svc[kind] = [dict(slug=s[0], name=s[1], summary=s[5] + ' ' + CATS[kind]['frame'], features=s[6], image=s[3], gallery=s[4]) for s in BUILD]
    json.dump(svc, open(os.path.join(ROOT, 'data', 'services.json'), 'w'), indent=1, ensure_ascii=False)
    # image manifest: which images each page/service uses
    man = {'source_policy': 'All photographs are from Unsplash (images.unsplash.com) under the Unsplash Licence, downloaded and stored in assets/images/.',
           'closest_match_notes': {'fire-and-safety': 'No exact fire-safety photograph available; using office ceiling services imagery as the closest relevant image.',
                                   'pooja (homepage filter)': 'No pooja unit photograph available; using display shelving and crockery cabinets as closest match.',
                                   'wardrobes-and-loft': 'Using tall storage unit and bedroom joinery as closest match.'},
           'services': {}, 'images': json.load(open(os.path.join(ROOT, 'data', 'image-files.json')))}
    for s in HOME: man['services']['home-interior/' + s[0]] = [s[3]] + s[4]
    for kind in CATS:
        for s in BUILD: man['services'][kind + '/' + s[0]] = [s[3]] + s[4]
    for pr in PROJECTS: man['services']['projects/' + pr[0]] = [pr[4]] + pr[5]
    json.dump(man, open(os.path.join(ROOT, 'data', 'image-manifest.json'), 'w'), indent=1)
    print(len(PAGES), 'pages')

if __name__ == '__main__':
    main()
