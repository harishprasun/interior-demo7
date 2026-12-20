import os, re, sys, json, html
from html.parser import HTMLParser
from urllib.parse import urlparse, unquote
ROOT = sys.argv[1]
class P(HTMLParser):
    def __init__(s): super().__init__(); s.links=[]; s.imgs=[]; s.h=[]; s.title=''; s.desc=''; s._t=False; s.ld=[]; s._ld=False; s.lazy=0; s.ids=set(); s.csp=False
    def handle_starttag(s, t, a):
        a=dict(a)
        if 'id' in a: s.ids.add(a['id'])
        if t=='a' and a.get('href'): s.links.append(a['href'])
        if t in ('link',) and a.get('href') and a.get('rel') in ('stylesheet','icon','preload'): s.links.append(a['href'])
        if t=='script' and a.get('src'): s.links.append(a['src'])
        if t=='script' and a.get('type')=='application/ld+json': s._ld=True; s.ld.append('')
        if t=='img':
            s.imgs.append(a)
            if a.get('loading')=='lazy': s.lazy+=1
            for part in (a.get('srcset') or '').split(','):
                if part.strip(): s.links.append(part.strip().split(' ')[0])
            if a.get('src'): s.links.append(a['src'])
        if t=='source' and a.get('srcset'): s.links.append(a['srcset'])
        if t=='video':
            for k in ('data-src-d','data-src-t','data-src-m','poster'):
                if a.get(k): s.links.append(a[k])
        if t in ('h1','h2','h3','h4'): s.h.append(int(t[1]))
        if t=='title': s._t=True
        if t=='meta' and a.get('name')=='description': s.desc=a.get('content','')
        if t=='meta' and a.get('http-equiv')=='Content-Security-Policy': s.csp=True
    def handle_endtag(s,t):
        if t=='title': s._t=False
        if t=='script': s._ld=False
    def handle_data(s,d):
        if s._t: s.title+=d
        if s._ld: s.ld[-1]+=d
pages=[]; errs=[]
for dp,dn,fn in os.walk(ROOT):
    if '/tools' in dp or '/.github' in dp or '/c/' in dp+'/' : continue
    for f in fn:
        if f.endswith('.html'): pages.append(os.path.join(dp,f))
titles={}; descs={}; ext_img=0; nimg=0
for p in pages:
    rel=os.path.relpath(p,ROOT); s=P(); s.feed(open(p).read())
    if rel=='404.html': continue
    if not s.csp: errs.append(f'{rel}: no CSP')
    for l in s.links:
        u=urlparse(l)
        if u.scheme in ('http','https','mailto','tel','data','blob') or l.startswith('#'): 
            if u.scheme in ('http','https') and any(x in l for x in ['.jpg','.png','.webp','.jpeg']) : errs.append(f'{rel}: external image {l}')
            continue
        path=unquote(u.path)
        tgt=os.path.normpath(os.path.join(os.path.dirname(p),path))
        if path.endswith('/') or path=='' : tgt=os.path.join(tgt,'index.html')
        if not os.path.exists(tgt): errs.append(f'{rel}: broken {l}')
        if u.fragment and path:
            pass
    for i in s.imgs:
        nimg+=1
        if 'alt' not in i: errs.append(f'{rel}: img without alt')
        if not (i.get('width') and i.get('height')) and rel!='admin/index.html': errs.append(f'{rel}: img without dims {i.get("src")}')
        if i.get('src','').startswith('http'): ext_img+=1
    if s.lazy: errs.append(f'{rel}: lazy loading found')
    if rel.startswith('admin'): continue
    if s.h.count(1)!=1: errs.append(f'{rel}: {s.h.count(1)} h1')
    for a,b in zip(s.h,s.h[1:]):
        if b>a+1: errs.append(f'{rel}: heading jump h{a}->h{b}'); break
    titles.setdefault(s.title,[]).append(rel); descs.setdefault(s.desc,[]).append(rel)
    if not s.desc: errs.append(f'{rel}: no description')
    for j in s.ld:
        try: json.loads(j)
        except Exception as e: errs.append(f'{rel}: bad JSON-LD {e}')
for t,ps in titles.items():
    if len(ps)>1: errs.append(f'duplicate title "{t}": {ps}')
for t,ps in descs.items():
    if len(ps)>1: errs.append(f'duplicate description: {ps}')
print(f'{len(pages)} html files, {nimg} <img> tags, external img: {ext_img}')
print('\n'.join(errs) if errs else 'NO ERRORS')
