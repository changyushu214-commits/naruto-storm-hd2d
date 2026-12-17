"""Run from repository root with Codex CLI installed. No model request."""
import json,subprocess,pathlib,sys
root=pathlib.Path(__file__).resolve().parents[4]
p=subprocess.Popen(['codex','app-server'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
def call(method,params,i=None):
 d=dict(method=method,params=params)
 if i:d['id']=i
 p.stdin.write(json.dumps(d)+'\n');p.stdin.flush()
 if i:
  for line in p.stdout:
   x=json.loads(line)
   if x.get('id')==i:return x
try:
 call('initialize',{'clientInfo':{'name':'storm_review','version':'1'}},1)
 call('initialized',{})
 r=call('skills/list',{'cwds':[str(root)],'forceReload':True},2)
 if not r or 'error' in r:print(r);sys.exit(1)
 a=r['result']['data'][0]
 names=[x['name'] for x in a['skills'] if str(root/'.agents/skills')+'/' in str(x) and x.get('enabled',True)]
 print('enabled',names,'errors',str(a.get('errors'))[:250])
 assert set(names)==set(x.name for x in (root/'.agents/skills').iterdir() if (x/'SKILL.md').is_file())
finally:p.terminate()
