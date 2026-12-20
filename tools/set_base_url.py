#!/usr/bin/env python3
"""Set the live website address used in canonical links, Open Graph, sitemap.xml and robots.txt.
Usage: python3 tools/set_base_url.py https://yourname.github.io/your-repo/"""
import os, sys, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
new = sys.argv[1].rstrip('/') + '/'
cfg_p = os.path.join(ROOT, 'tools', 'site.json'); cfg = json.load(open(cfg_p))
old = cfg['canonicalBase'].rstrip('/') + '/'
cfg['canonicalBase'] = new; json.dump(cfg, open(cfg_p, 'w'), indent=1, ensure_ascii=False)
n = 0
for dp, dn, fn in os.walk(ROOT):
    if '/.git' in dp: continue
    for f in fn:
        if f.endswith(('.html', '.xml', '.txt')):
            p = os.path.join(dp, f); s = open(p, encoding='utf-8').read()
            if old in s: open(p, 'w', encoding='utf-8').write(s.replace(old, new)); n += 1
print(f'Updated {n} files: {old} -> {new}')
