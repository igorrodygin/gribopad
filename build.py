from pathlib import Path
from base64 import b64encode
import re,sys
root=Path(__file__).resolve().parent
out=Path(sys.argv[1]) if len(sys.argv)>1 else root/'index.html'
def read(p): return (root/p).read_text()
def image(name): return 'data:image/png;base64,'+b64encode((root/'art'/f'{name}.png').read_bytes()).decode()
m={k:image(k) for k in ('sprite0','sprite1','sprite2','favicon','basket','board','meadow','moon-preview')}
m['moonpreview']=m['moon-preview']
def apply(s): return re.sub(r'\{\{(\w+)\}\}',lambda hit:m[hit[1]],s)
m.update(bridge='/* '+read('vendor/package/LICENSE')+' */\n'+read('vendor/package/dist/browser.min.js').split('//# sourceMappingURL')[0],platform=read('src/platform.js'),css=apply(read('src/style.css')),commerce=read('src/commerce.js'),engine=read('src/engine.js'),app=read('src/app.js'))
out.write_text(apply(read('src/index.html')))
