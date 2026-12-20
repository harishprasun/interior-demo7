#!/usr/bin/env python3
"""Convert tenants.xlsx -> data/tenants.js (+ tenants.json) and create /c/<slug>/ demo links.
Usage (from repo root):  pip install openpyxl && python3 tools/excel_to_json.py
Runs automatically in GitHub Actions when tenants.xlsx changes (.github/workflows/tenants.yml)."""
import os, re, sys, json, shutil
from openpyxl import load_workbook
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
XLSX = os.path.join(ROOT, 'tenants.xlsx')
SLUG = re.compile(r'^[a-z0-9-]{2,40}$'); HEX = re.compile(r'^#[0-9a-fA-F]{6}$'); SHA = re.compile(r'^[0-9a-f]{64}$')
DATE = re.compile(r'^\d{4}-\d{2}-\d{2}$')
FONTS = ['Oswald', 'Poppins', 'Cormorant Garamond', 'Jost', 'Playfair Display', 'Inter', 'Marcellus', 'Mulish', 'DM Serif Display', 'DM Sans']
THEMES = ['ivory-brass', 'sandstone', 'sage-linen', 'midnight-gold', 'terracotta']
errors = []

def cell(v):
    if v is None: return ''
    if hasattr(v, 'strftime'): return v.strftime('%Y-%m-%d')
    return str(v).strip()

def lst(v): return [x.strip() for x in cell(v).split(',') if x.strip()]

def url(v, row, col):
    v = cell(v)
    if v and not v.startswith('https://'): errors.append(f'Row {row}: {col} must start with https:// ({v})'); return ''
    return v

def main():
    wb = load_workbook(XLSX, data_only=True)
    ws = wb['Customers']
    rows = list(ws.iter_rows(values_only=True))
    head = [cell(h).lower() for h in rows[0]]
    out = {}
    for n, r in enumerate(rows[1:], start=2):
        g = {h: r[i] if i < len(r) else None for i, h in enumerate(head)}
        slug = cell(g.get('slug')).lower()
        if not slug: continue
        if not SLUG.match(slug): errors.append(f'Row {n}: slug "{slug}" must be 2-40 lowercase letters, digits or hyphens'); continue
        if slug in out: errors.append(f'Row {n}: duplicate slug {slug}'); continue
        phone = re.sub(r'[^0-9+]', '', cell(g.get('phone')))
        wa = re.sub(r'[^0-9]', '', cell(g.get('whatsapp'))) or phone.replace('+', '')
        email = cell(g.get('email'))
        if email and not re.match(r'^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$', email, re.I): errors.append(f'Row {n}: invalid email {email}')
        t = {
         'status': cell(g.get('status')) or 'active',
         'business': {
          'name': cell(g.get('business_name')), 'initials': cell(g.get('initials'))[:3], 'tagline': cell(g.get('tagline')),
          'designer': cell(g.get('designer_name')), 'phone': phone, 'phoneDisplay': cell(g.get('phone_display')) or phone,
          'whatsapp': wa, 'email': email, 'street': cell(g.get('street')), 'address': cell(g.get('address')),
          'city': cell(g.get('city')), 'state': cell(g.get('state')) or 'Tamil Nadu', 'pincode': cell(g.get('pincode')),
          'hours': cell(g.get('hours')), 'areas': lst(g.get('areas_served')), 'mapQuery': cell(g.get('map_query')) or cell(g.get('address')),
          'mapsUrl': url(g.get('google_maps_url'), n, 'google_maps_url'),
          **{s: url(g.get(s), n, s) for s in ['facebook', 'instagram', 'youtube', 'pinterest', 'linkedin']}
         },
         'theme': {}, 'quota': {}
        }
        t['business'] = {k: v for k, v in t['business'].items() if v not in ('', [])}
        exp = cell(g.get('expires'))
        if exp:
            if DATE.match(exp): t['expires'] = exp
            else: errors.append(f'Row {n}: expires must be YYYY-MM-DD')
        preset = cell(g.get('theme_preset'))
        if preset:
            if preset in THEMES: t['theme']['preset'] = preset
            else: errors.append(f'Row {n}: theme_preset must be one of {THEMES}')
        for col, key in [('color_accent', 'accent'), ('color_accent2', 'accent2'), ('color_dark', 'dark'), ('color_bg', 'bg')]:
            v = cell(g.get(col))
            if v:
                if HEX.match(v): t['theme'][key] = v
                else: errors.append(f'Row {n}: {col} must look like #a8733a')
        for col, key in [('font_heading', 'fontHead'), ('font_body', 'fontBody')]:
            v = cell(g.get(col))
            if v:
                if v in FONTS: t['theme'][key] = v
                else: errors.append(f'Row {n}: {col} must be one of {FONTS}')
        vp = lst(g.get('visible_pages')); hp = lst(g.get('hidden_pages')); hs = lst(g.get('hidden_sections'))
        if vp: t['visiblePages'] = vp
        if hp: t['hiddenPages'] = hp
        if hs: t['hiddenSections'] = hs
        for col, key, mul in [('extra_images', 'images', 1), ('extra_videos', 'videos', 1), ('extra_storage_gb', 'bytes', 1073741824)]:
            v = cell(g.get(col))
            if v:
                try: t['quota'][key] = int(float(v) * mul)
                except ValueError: errors.append(f'Row {n}: {col} must be a number')
        h = cell(g.get('admin_password_hash')).lower()
        if h:
            if SHA.match(h): t['adminHash'] = h
            else: errors.append(f'Row {n}: admin_password_hash must be a 64-character SHA-256 hex (use Admin > Owner tools)')
        if not t['theme']: del t['theme']
        if not t['quota']: del t['quota']
        out[slug] = t
    if errors:
        print('\n'.join('ERROR: ' + e for e in errors)); sys.exit(1)
    data = json.dumps(out, ensure_ascii=False, indent=1)
    open(os.path.join(ROOT, 'data', 'tenants.json'), 'w').write(data + '\n')
    open(os.path.join(ROOT, 'data', 'tenants.js'), 'w').write('/* Generated from tenants.xlsx by tools/excel_to_json.py. Do not edit by hand. */\nwindow.TENANTS = ' + data + ';\n')
    os.makedirs(os.path.join(ROOT, 'data', 'overrides'), exist_ok=True)
    for slug in out:
        f = os.path.join(ROOT, 'data', 'overrides', slug + '.json')
        if not os.path.exists(f): open(f, 'w').write('{}\n')
    # pretty demo links: /c/<slug>/
    cdir = os.path.join(ROOT, 'c')
    if os.path.isdir(cdir): shutil.rmtree(cdir)
    for slug in out:
        os.makedirs(os.path.join(cdir, slug))
        open(os.path.join(cdir, slug, 'index.html'), 'w').write(
            f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex">'
            f'<meta http-equiv="refresh" content="0; url=../../index.html?c={slug}"><title>Opening website…</title></head>'
            f'<body><p><a href="../../index.html?c={slug}">Open the website</a></p></body></html>')
    print(f'{len(out)} customers -> data/tenants.js; links: ' + ', '.join(f'/c/{s}/' for s in out))

if __name__ == '__main__':
    main()
