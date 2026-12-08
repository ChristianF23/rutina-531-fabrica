param(
    [switch]$Full,
    [string]$Task = ""
)

$ErrorActionPreference = 'Stop'

function Resolve-TaskId {
    param([string]$ExplicitTask)
    if (-not [string]::IsNullOrWhiteSpace($ExplicitTask)) {
        return $ExplicitTask.ToUpperInvariant()
    }
    $branch = git branch --show-current 2>$null
    if ($LASTEXITCODE -eq 0 -and $branch -match '(?i)\b(t\d+)\b') {
        return $Matches[1].ToUpperInvariant()
    }
    return ""
}

function Notify-FactoryBoard {
    param([string]$Status)
    $resolvedTask = Resolve-TaskId -ExplicitTask $Task
    if (-not [string]::IsNullOrWhiteSpace($resolvedTask) -and (Test-Path "scripts\factory-board.ps1")) {
        powershell -ExecutionPolicy Bypass -File ./scripts/factory-board.ps1 -Action gate -Task $resolvedTask -GateStatus $Status -EstimateFromGit | Out-Null
    }
}

function Invoke-GateStep {
    param(
        [string]$Label,
        [scriptblock]$Action
    )

    Write-Host ""
    Write-Host "==> [GATE] $Label" -ForegroundColor Cyan
    & $Action
    if ($LASTEXITCODE -ne 0) {
        Write-Host "FAIL: $Label (exit code $LASTEXITCODE)" -ForegroundColor Red
        Notify-FactoryBoard -Status "failed"
        exit $LASTEXITCODE
    }
    Write-Host "OK: $Label" -ForegroundColor Green
}

Write-Host "=== Factory Gate v2 (rutina-531-fabrica) ===" -ForegroundColor Yellow

# 1. Architecture boundary check: src/domain/ must remain 100% pure
Write-Host ""
Write-Host "==> [GATE] Pureza de src/domain/ (sin React, DOM, localStorage ni Dexie)" -ForegroundColor Cyan
$domainFiles = Get-ChildItem -Path "src\domain" -Filter "*.ts" -File
$forbiddenPattern = "(from\s+['""](react|react-dom|dexie|\.\./storage|\.\./ui)['""])|\b(window|document|localStorage|indexedDB)\b"
$violations = @()

foreach ($file in $domainFiles) {
    $matchesFound = Select-String -Path $file.FullName -Pattern $forbiddenPattern -CaseSensitive:$false
    if ($matchesFound) {
        $violations += $matchesFound
    }
}

if ($violations.Count -gt 0) {
    foreach ($v in $violations) {
        Write-Host "  VIOLATION $($v.Path):$($v.LineNumber): $($v.Line.Trim())" -ForegroundColor Red
    }
    Write-Host "FAIL: Pureza de src/domain/" -ForegroundColor Red
    exit 1
}
Write-Host "OK: Pureza de src/domain/" -ForegroundColor Green

# 2. TypeScript checks
Invoke-GateStep -Label "TypeScript root (npx tsc --noEmit)" -Action {
    npx tsc --noEmit
}

Invoke-GateStep -Label "TypeScript app (npx tsc -p tsconfig.app.json --noEmit)" -Action {
    npx tsc -p tsconfig.app.json --noEmit
}

# 3. Unit tests
Invoke-GateStep -Label "Vitest (npx vitest run)" -Action {
    npx vitest run
}

# 4. Lint
Invoke-GateStep -Label "Oxlint (npm run lint)" -Action {
    npm run lint
}

# 5. Optional full production build
if ($Full) {
    Invoke-GateStep -Label "Build de produccion (npm run build)" -Action {
        npm run build
    }
}

Write-Host ""
Write-Host "=== ALL FACTORY GATES PASSED ===" -ForegroundColor Green
Notify-FactoryBoard -Status "passed"
exit 0
