"""Copy a reproducibly trained synthetic artifact to the backend only after explicit review."""
import hashlib, json, shutil
from pathlib import Path
root=Path(__file__).resolve().parent
source=root/'artifacts'/'model.json';sha=(root/'artifacts'/'model.sha256').read_text().strip()
assert hashlib.sha256(source.read_bytes()).hexdigest()==sha
assert json.loads(source.read_text())['provenance']=='synthetic demonstration only'
for name in ['model.json','model.sha256']:shutil.copyfile(root/'artifacts'/name,root.parent/'backend'/'src'/'ml'/name)
print('Synced synthetic demonstration artifact. Production eligibility unchanged.')
