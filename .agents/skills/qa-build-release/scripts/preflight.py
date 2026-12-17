"""Detect legacy builder prerequisites. No build, install, push or deployment."""
from pathlib import Path
import shutil
root=Path(__file__).resolve().parents[4]
missing=[]
for path in ['naruto_storm_30_hd2d.html','assets_85_v10_hd2d.json']:
    f=Path('/home/antigravity/upload')/path
    if not f.is_file():missing.append(str(f))
if Path('/home/antigravity/work').resolve()!=(root/'work').resolve():missing.append('legacy work root mismatch')
if not shutil.which('node'):missing.append('node')
if missing:
    print('BLOCKED legacy build:',*missing,sep='\n')
    raise SystemExit(2)
print('Legacy inputs found; strict build and QA still required')
