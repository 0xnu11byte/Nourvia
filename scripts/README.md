# Nourvia — Deployment Guide

## Deployment Steps

### 1. Initialize PowerShell

Open PowerShell inside the `Nourvia-Deployment` folder.

```powershell
Set-ExecutionPolicy -Scope Process Bypass
```

### 2. Configure AWS (First Time Only)

```powershell
aws configure
```

### 3. Verify AWS Configuration

```powershell
.\01-Check-AWS.ps1
```

### 4. Build and Deploy Backend

```powershell
.\02-Deploy-Backend.ps1
```

### 5. Enable Real Amazon Nova AI

```powershell
.\03-Configure-Nova.ps1 -Mode bedrock
```

### 6. Build Frontend

Verify that the runtime configuration keys match the
frontend's Config type before running:

```powershell
.\04-Build-Frontend.ps1
```

### 7. Deploy Frontend

Upload the generated `Nourvia-Amplify.zip` to the
existing AWS Amplify application.

### 8. Verify Deployment

```powershell
.\05-Verify.ps1
```

## Complete Automated Deployment

To execute steps 3–6 automatically:

```powershell
.\Deploy-All.ps1
```

Upload the generated ZIP to Amplify and run
`05-Verify.ps1` afterward.

## When to Run Each Script

| Scenario | Script |
|---|---|
| Complete deployment | `.\Deploy-All.ps1` |
| Verify AWS resources | `.\01-Check-AWS.ps1` |
| Backend changes | `.\02-Deploy-Backend.ps1` |
| Enable real Nova AI | `.\03-Configure-Nova.ps1 -Mode bedrock` |
| Switch to mock AI | `.\03-Configure-Nova.ps1 -Mode mock` |
| Frontend changes | `.\04-Build-Frontend.ps1` |
| After Amplify deployment | `.\05-Verify.ps1` |

## Note

- `Common.ps1` contains shared configuration and should
  not be executed independently.
- Real AI in public demo mode requires an additional
  source-code patch.
- The scripts must be verified against the current
  project and AWS configuration.
