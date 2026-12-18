# Nourvia ML (Phase 4)

CPU reproducible demand forecast. **Synthetic demonstration only**; default operational path still uses the recorded-history percentile algorithm. See root README and docs/ML_*.md.

## Run
Node 24, Python 3.11+ recommended:
- `python ml/download_data.py` — public data discovery/download; errors remain visible.
- `python -m pip install -r ml/requirements-training.txt`
- `python ml/train.py` (or `--quick`) — simulation, approximation benchmark, all candidate training, chronological evaluation, reports, JSON/checksum.
- `python -m unittest discover -s ml -p test_ml.py`
- Review results before `python ml/sync_artifact.py` (explicit copy only).
- `node ml/predict_demo.mjs 2026-02-01 200 clear` — packaged Node prediction without retraining.
- `python ml/retrain.py <private-canonical.csv> --out <fresh-private-folder>` — authorized challenger only.

No Python ML libraries are part of Lambda inference. Original exact benchmark script was absent; approximation separate. Model is not validated on real data.
