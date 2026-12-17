"""Read-only schema 1 pilot validation. Does not judge pose quality."""
import sys,json,math,hashlib
from pathlib import Path
p=Path(sys.argv[1])
data=json.loads(p.read_text())
def check(x,reason):
    if not x:raise SystemExit(reason)
check(data['schema']==1 and set(data['forms'])=={'naruto','valley_madara','sixtails_naruto'},'unexpected pilot roster')
for i,v in data['forms'].items():
    keys=set()
    for name,a in v['atlases'].items():
        k=a['key']
        check(k.startswith('ext/'+i+'/') and k.count('/')==2 and '..' not in k and k.endswith('.png'),'wrong atlas owner')
        check(all(type(n)==int and n>0 for n in [a['cols'],a['rows'],*a['cell']]),'invalid dimensions')
        file=p.parent/Path(k).stem/(i+'.png')
        check(hashlib.sha256(file.read_bytes()).hexdigest()==a['sha256'],str(file))
    check(v['clips'],i)
    for action,c in v['clips'].items():
        check(c['frames'] and c['group'] in list('BCDEFGH'),action)
        for f in c['frames']:
            a=v['atlases'][f['sheet']]
            check(type(f['cell'])==int and 0<=f['cell']<a['rows']*a['cols'],action)
            check(math.isfinite(f['ms']) and f['ms']>0 and len(f['pivot'])==2 and all(map(math.isfinite,f['pivot'])),action)
            keys.add((f['sheet'],f['cell']))
    print(i,len(v['clips']),'clips',len(keys),'distinct references')
