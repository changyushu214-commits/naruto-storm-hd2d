"""Verify tracked masters, paired mappings and the two historical omissions."""
import json,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[4]
base=root/'work/team8_anim'
rows=json.loads((base/'openai_handoff/manifest_96.json').read_text())['characters']
ids={x['id'] for x in rows}
def check(condition,why):
    if not condition: raise SystemExit(why)
check(len(ids)==len(rows)==96,'invalid roster')
for row in rows:
    i=row['id']
    for key,path in [('base_sheet',base/'hd_sheets'/f'{i}.jpg'),('anchor_card',base/'openai_handoff/anchors'/f'{i}_anchor.png')]:
        check(root/row[key]==path and path.is_file() and path.stat().st_size>1000,str(path))
maps=[]
for name in ['atlas48','atlas48_single']:
    folder=base/name
    m=json.loads((folder/'manifest.json').read_text())['forms']
    check(set(m)<=ids and ids-set(m) in (set(),{'yamato','zabuza'}),name+' unexpected ID mismatch')
    for i,v in m.items():
        check((folder/(i+'.webp')).is_file(),i)
        for slot in 'U WU SU I WI SI AI'.split():
            seq=v['moves'].get(slot)
            check(seq and all(type(n)==int and 0<=n<48 for n in seq),i+slot)
    maps.append({i:(v['moves'],v['vicCell'],v['hasVfx31']) for i,v in m.items()})
check(maps[0]==maps[1],'HD/single drift')
subprocess.run(['git','-C',str(root),'diff','--exit-code','--stat','f4ced4d','--','work/team8_anim/hd_sheets','work/team8_anim/openai_handoff/anchors'],check=True)
print('96 master + anchor pairs;',len(maps[0]),'paired manifests; pending:',sorted(ids-set(maps[0])))
