"""Download source photos (Unsplash licence) and build responsive variants.
Usage: python3 tools/images.py  (from repo root). Originals cached in /tmp/orig."""
import os, sys, json, subprocess
from PIL import Image, ImageOps
sys.path.insert(0, os.path.dirname(__file__))
from image_list import IMAGES
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'images')
CACHE = '/tmp/orig'
os.makedirs(OUT, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
# art-direction crop sets: name -> (w,h)
BANNER = {'d': (1920, 800), 't': (1200, 800), 'm': (800, 1000)}
NATIVE_W = [640, 1280]

def fetch(pid):
    p = os.path.join(CACHE, pid + '.jpg')
    if not os.path.exists(p):
        subprocess.run(['curl', '-s', '-m', '60', '-o', p, f'https://images.unsplash.com/photo-{pid}?w=2400&q=85&fm=jpg'], check=True)
    return p

def save(im, path, q=70):
    im.save(path, 'WEBP', quality=q, method=5)

manifest = []
for key, pid, alt, cats in IMAGES:
    src = Image.open(fetch(pid)).convert('RGB')
    W, H = src.size
    entry = {'key': key, 'alt': alt, 'categories': cats, 'source': f'https://images.unsplash.com/photo-{pid}',
             'licence': 'Unsplash Licence (free for commercial use)', 'ratio': round(W / H, 4), 'native': {}, 'banner': {}}
    for w in NATIVE_W:
        h = round(w * H / W)
        f = f'{key}-{w}.webp'
        if not os.path.exists(os.path.join(OUT, f)):
            save(src.resize((w, h), Image.LANCZOS), os.path.join(OUT, f))
        entry['native'][str(w)] = {'file': f, 'w': w, 'h': h}
    for tag, (bw, bh) in BANNER.items():
        f = f'{key}-banner-{tag}.webp'
        if not os.path.exists(os.path.join(OUT, f)):
            save(ImageOps.fit(src, (bw, bh), Image.LANCZOS, centering=(0.5, 0.55)), os.path.join(OUT, f), 66)
        entry['banner'][tag] = {'file': f, 'w': bw, 'h': bh}
    manifest.append(entry)
    print('ok', key)

# social share image
og = ImageOps.fit(Image.open(fetch('1618221195710-dd6b41faaea6')).convert('RGB'), (1200, 630), Image.LANCZOS)
og.save(os.path.join(OUT, 'og-share.jpg'), 'JPEG', quality=80)
json.dump(manifest, open(os.path.join(ROOT, 'data', 'image-files.json'), 'w'), indent=1)
