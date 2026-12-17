"""Read-only milestone snapshot. Run in the project checkout."""
import subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[4]
for args in [('rev-parse','HEAD'),('status','-sb'),('diff','--stat','HEAD')]:
    subprocess.run(['git','-C',str(root),*args],check=True)
missing=[x for x in ['HANDOFF','MASTER_TASK_LIST','DECISION_LOG','KNOWN_ISSUES','CHANGELOG'] if not (root/(x+'.md')).is_file()]
if missing:raise SystemExit('Missing milestone records: '+', '.join(missing))
