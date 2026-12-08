param(
    [ValidateSet("render", "status", "move", "gate", "log-usage")]
    [string]$Action = "render",

    [string]$Task = "",

    [ValidateSet("", "intake", "spec", "build", "gate", "review", "done")]
    [string]$Phase = "",

    [ValidateSet("", "pending", "passed", "failed")]
    [string]$GateStatus = "",

    [string]$Note = "",
    [string]$Branch = "",
    [string]$SpecPath = "",
    [string]$PrUrl = "",
    [int]$Issue = 0,

    [int]$InputTokens = 0,
    [int]$OutputTokens = 0,
    [string]$Model = "gemini-pro",

    [ValidateSet("estimated", "exact")]
    [string]$Source = "estimated",

    [switch]$Replace,
    [switch]$EstimateFromGit,
    [switch]$Open
)

$ErrorActionPreference = 'Stop'

$statePath = "docs\factory-state.json"
$templatePath = "tools\factory-board\template.html"
$outputHtmlPath = "tools\factory-board\index.html"

function Read-FactoryState {
    if (-not (Test-Path $statePath)) {
        Write-Host "ERROR: No existe $statePath" -ForegroundColor Red
        exit 1
    }
    $raw = Get-Content -Path $statePath -Raw -Encoding UTF8
    return ($raw | ConvertFrom-Json)
}

function Write-Utf8NoBom {
    param(
        [string]$Path,
        [string]$Content
    )
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText((Join-Path (Get-Location).Path $Path), $Content, $utf8NoBom)
}

function Compute-EstimatedCostUsd {
    param(
        $Pricing,
        [string]$ModelName,
        [int]$InTokens,
        [int]$OutTokens
    )
    $rate = $null
    if ($Pricing.PSObject.Properties[$ModelName]) {
        $rate = $Pricing.$ModelName
    } elseif ($Pricing.PSObject.Properties["default"]) {
        $rate = $Pricing.default
    } else {
        $rate = [PSCustomObject]@{ inputPer1M = 1.25; outputPer1M = 10.0 }
    }

    $cost = ($InTokens / 1000000.0) * [double]$rate.inputPer1M + ($OutTokens / 1000000.0) * [double]$rate.outputPer1M
    return [math]::Round($cost, 4)
}

function Recalculate-AllCosts {
    param($State)
    foreach ($t in $State.tasks) {
        if (-not $t.usage) {
            $t | Add-Member -NotePropertyName usage -NotePropertyValue ([PSCustomObject]@{
                inputTokens = 0
                outputTokens = 0
                model = "gemini-pro"
                estimatedCostUsd = 0
                source = "estimated"
            }) -Force
        }
        $t.usage.estimatedCostUsd = Compute-EstimatedCostUsd `
            -Pricing $State.pricing `
            -ModelName $t.usage.model `
            -InTokens ([int]$t.usage.inputTokens) `
            -OutTokens ([int]$t.usage.outputTokens)
    }
}

function Save-And-Render {
    param($State)
    $State.updatedAt = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
    Recalculate-AllCosts -State $State

    $json = $State | ConvertTo-Json -Depth 10
    Write-Utf8NoBom -Path $statePath -Content $json

    if (-not (Test-Path $templatePath)) {
        Write-Host "ERROR: No existe $templatePath" -ForegroundColor Red
        exit 1
    }
    $template = Get-Content -Path $templatePath -Raw -Encoding UTF8
    $html = $template.Replace("/*__FACTORY_STATE_JSON__*/", $json)
    Write-Utf8NoBom -Path $outputHtmlPath -Content $html
}

function Find-Task {
    param($State, [string]$TaskId)
    if ([string]::IsNullOrWhiteSpace($TaskId)) {
        Write-Host "ERROR: Debes indicar -Task (ejemplo: -Task T2)." -ForegroundColor Red
        exit 1
    }
    $found = $State.tasks | Where-Object { $_.id -ieq $TaskId } | Select-Object -First 1
    if (-not $found) {
        Write-Host "ERROR: Tarea '$TaskId' no encontrada en $statePath." -ForegroundColor Red
        exit 1
    }
    return $found
}

function Estimate-TokensFromGitDiff {
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        git rev-parse --is-inside-work-tree 2>$null | Out-Null
        if ($LASTEXITCODE -ne 0) {
            return @{ Input = 0; Output = 0 }
        }
        $diffText = (git diff HEAD -- src docs 2>$null) -join "`n"
    } finally {
        $ErrorActionPreference = $prevPref
    }
    if ([string]::IsNullOrWhiteSpace($diffText)) {
        return @{ Input = 1200; Output = 300 }
    }
    $chars = $diffText.Length
    $outEst = [math]::Max(400, [int][math]::Ceiling($chars / 4.0))
    $inEst = [math]::Max(2000, [int]($outEst * 3))
    return @{ Input = $inEst; Output = $outEst }
}

$state = Read-FactoryState
$nowIso = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")

switch ($Action) {
    "status" {
        Recalculate-AllCosts -State $state
        Write-Host ""
        Write-Host "=== Factory Control Board ($($state.project)) ===" -ForegroundColor Yellow
        $totalTokens = 0
        $totalCost = 0.0
        foreach ($t in $state.tasks) {
            $sumTok = [int]$t.usage.inputTokens + [int]$t.usage.outputTokens
            $cost = [double]$t.usage.estimatedCostUsd
            $totalTokens += $sumTok
            $totalCost += $cost
            Write-Host ("  {0,-4} | {1,-7} | gate:{2,-7} | {3,8} tok | `${4:N4} | {5}" -f $t.id, $t.phase, $t.gateStatus, $sumTok, $cost, $t.title)
        }
        Write-Host ("--- Total: {0} tokens | `${1:N4} USD ---" -f $totalTokens, $totalCost) -ForegroundColor Cyan
        exit 0
    }

    "render" {
        Save-And-Render -State $state
        Write-Host "OK: Tablero renderizado en $outputHtmlPath" -ForegroundColor Green
        if ($Open) {
            Start-Process (Resolve-Path $outputHtmlPath).Path
        }
        exit 0
    }

    "move" {
        if ([string]::IsNullOrWhiteSpace($Phase)) {
            Write-Host "ERROR: Debes indicar -Phase (intake|spec|build|gate|review|done)." -ForegroundColor Red
            exit 1
        }
        $target = Find-Task -State $state -TaskId $Task
        $target.phase = $Phase
        if (-not [string]::IsNullOrWhiteSpace($Branch)) { $target.branch = $Branch }
        if (-not [string]::IsNullOrWhiteSpace($SpecPath)) { $target.specPath = $SpecPath }
        if (-not [string]::IsNullOrWhiteSpace($PrUrl)) { $target.prUrl = $PrUrl }
        if ($Issue -gt 0) { $target.issueNumber = $Issue }

        $entryNote = if ([string]::IsNullOrWhiteSpace($Note)) { "Movida a fase $Phase." } else { $Note }
        $historyList = @($target.history)
        $historyList += [PSCustomObject]@{ phase = $Phase; at = $nowIso; note = $entryNote }
        $target.history = $historyList

        Save-And-Render -State $state
        Write-Host "OK: $($target.id) -> $Phase (tablero actualizado)" -ForegroundColor Green
        if ($Open) {
            Start-Process (Resolve-Path $outputHtmlPath).Path
        }
        exit 0
    }

    "gate" {
        if ([string]::IsNullOrWhiteSpace($GateStatus)) {
            Write-Host "ERROR: Debes indicar -GateStatus (passed|failed|pending)." -ForegroundColor Red
            exit 1
        }
        $target = Find-Task -State $state -TaskId $Task
        $target.gateStatus = $GateStatus
        $target.lastGateAt = $nowIso

        if ($EstimateFromGit) {
            $est = Estimate-TokensFromGitDiff
            $target.usage.inputTokens = [int]$target.usage.inputTokens + [int]$est.Input
            $target.usage.outputTokens = [int]$target.usage.outputTokens + [int]$est.Output
        }

        $gateNote = if ([string]::IsNullOrWhiteSpace($Note)) { "Gate determinista: $GateStatus." } else { $Note }
        $historyList = @($target.history)
        $historyList += [PSCustomObject]@{ phase = "gate"; at = $nowIso; note = $gateNote }
        $target.history = $historyList

        Save-And-Render -State $state
        Write-Host "OK: $($target.id) gate=$GateStatus (tablero actualizado)" -ForegroundColor Green
        exit 0
    }

    "log-usage" {
        $target = Find-Task -State $state -TaskId $Task
        if ($Replace) {
            $target.usage.inputTokens = [math]::Max(0, $InputTokens)
            $target.usage.outputTokens = [math]::Max(0, $OutputTokens)
        } else {
            $target.usage.inputTokens = [int]$target.usage.inputTokens + [math]::Max(0, $InputTokens)
            $target.usage.outputTokens = [int]$target.usage.outputTokens + [math]::Max(0, $OutputTokens)
        }
        if (-not [string]::IsNullOrWhiteSpace($Model)) {
            $target.usage.model = $Model
        }
        $target.usage.source = $Source

        Save-And-Render -State $state
        Write-Host ("OK: Uso registrado en {0} ({1} in / {2} out, `${3:N4} USD [{4}])" -f $target.id, $target.usage.inputTokens, $target.usage.outputTokens, $target.usage.estimatedCostUsd, $target.usage.source) -ForegroundColor Green
        exit 0
    }
}
