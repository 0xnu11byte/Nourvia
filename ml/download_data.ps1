$ErrorActionPreference="Stop"
Set-Location (Join-Path $PSScriptRoot "..")
py -3 ml/download_data.py
