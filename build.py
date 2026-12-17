"""Generate the single-file client served by server/main.mjs."""
from base64 import b64encode
from pathlib import Path
import json
import re
import sys

root = Path(__file__).resolve().parent
out = Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'index.html'
assets = {}

def read(path):
    return (root / path).read_text()

def uri(path):
    mime = {'.woff2':'font/woff2', '.png':'image/png', '.webp':'image/webp'}[path.suffix]
    return 'data:' + mime + ';base64,' + b64encode(path.read_bytes()).decode()

def apply(template):
    return re.sub(r'\{\{(\w+)\}\}', lambda hit: assets[hit[1]], template)

for name in ('sprite0','sprite1','sprite2','favicon','basket','board','moon-preview'):
    assets[name.replace('-', '')] = uri(root / 'art' / (name + '.png'))
for folder, pattern in [('ui', '*.png'), ('fonts', '*.woff2'), ('', '*.webp')]:
    for path in sorted((root / 'art' / folder).glob(pattern)):
        assets[path.stem.replace('-', '')] = uri(path)

assets['bridge'] = ('/* ' + read('vendor/package/LICENSE') + ' */\n'
                    + read('vendor/package/dist/browser.min.js').split('//# sourceMappingURL')[0])
assets['platform'] = read('src/platform.js')
assets['css'] = apply(read('src/style.css'))
assets['icons'] = json.dumps({k:assets[k] for k in (
    'sprite0','sprite1','sprite2','board','basket','star','nut','cup','map','wind','medal',
    'lock','swap','right','check','play','help','drop','sound','mute')})
assets['app'] = '\n'.join(read(f'src/{name}.js') for name in (
    'commerce','engine','progress','controls','render','shop','examples','views','app'))
out.write_text(apply(read('src/index.html')))
