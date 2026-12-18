$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
py -3 -m venv .training
& .\.training\Scripts\python.exe -m pip install -r ml\requirements-training.txt
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$env:OMP_NUM_THREADS="2"
& .\.training\Scripts\python.exe ml\train.py
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& .\.training\Scripts\python.exe -m unittest discover -s ml -p test_ml.py
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Inspect ml/reports. Run ml/sync_artifact.py only after review."
