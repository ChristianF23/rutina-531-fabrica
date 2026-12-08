param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("intake", "labels", "pr")]
    [string]$Action,

    [string]$Label = "factory:ready",
    [string]$Title = "",
    [int]$Issue = 0,
    [string]$Task = "",
    [string]$SpecPath = "",
    [string]$BaseBranch = "main",
    [switch]$Draft,
    [switch]$SkipGate
)

$ErrorActionPreference = 'Stop'

function Assert-Prerequisites {
    $ghCmd = Get-Command gh -ErrorAction SilentlyContinue
    if (-not $ghCmd) {
        Write-Host "ERROR: GitHub CLI (gh) no esta instalado." -ForegroundColor Red
        exit 1
    }

    git rev-parse --is-inside-work-tree 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Esta carpeta aun no es un repositorio Git." -ForegroundColor Red
        exit 1
    }

    $originUrl = git remote get-url origin 2>$null
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($originUrl)) {
        Write-Host "ERROR: No hay remoto 'origin' configurado. Conecta tu repositorio de GitHub primero." -ForegroundColor Red
        exit 1
    }

    gh auth status 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: GitHub CLI no esta autenticado. Ejecuta: gh auth login" -ForegroundColor Red
        exit 1
    }
}

Assert-Prerequisites

switch ($Action) {
    "labels" {
        Write-Host "==> Creando/actualizando etiquetas de fabrica en GitHub..." -ForegroundColor Cyan
        $factoryLabels = @(
            @{ Name = "factory:ready"; Color = "0E8A16"; Description = "Tarea lista para entrar a la fabrica v2" },
            @{ Name = "factory:in-progress"; Color = "FBCA04"; Description = "Tarea en construccion en rama/worktree aislado" },
            @{ Name = "factory:review"; Color = "1D76DB"; Description = "Gate en verde; lista para revision y PR" },
            @{ Name = "factory:done"; Color = "5319E7"; Description = "Tarea completada y mergeada" }
        )

        foreach ($item in $factoryLabels) {
            gh label create $item.Name --color $item.Color --description $item.Description --force
            if ($LASTEXITCODE -ne 0) {
                Write-Host "ERROR creando etiqueta $($item.Name)" -ForegroundColor Red
                exit $LASTEXITCODE
            }
        }
        Write-Host "OK: Etiquetas de fabrica configuradas." -ForegroundColor Green
        exit 0
    }

    "intake" {
        Write-Host "==> Consultando cola de GitHub Issues con etiqueta '$Label'..." -ForegroundColor Cyan
        gh issue list --state open --label $Label --limit 20
        exit $LASTEXITCODE
    }

    "pr" {
        if ([string]::IsNullOrWhiteSpace($Title)) {
            Write-Host "ERROR: Debes especificar -Title para crear el PR." -ForegroundColor Red
            exit 1
        }

        $currentBranch = (git branch --show-current).Trim()
        if ([string]::IsNullOrWhiteSpace($currentBranch) -or $currentBranch -eq $BaseBranch) {
            Write-Host "ERROR: Crea y usa una rama dedicada (factory/...) antes de abrir un PR hacia '$BaseBranch'." -ForegroundColor Red
            exit 1
        }

        if (-not $SkipGate) {
            Write-Host "==> Ejecutando Gate Determinista antes de crear el PR..." -ForegroundColor Cyan
            powershell -ExecutionPolicy Bypass -File ./scripts/factory-gate.ps1
            if ($LASTEXITCODE -ne 0) {
                Write-Host "ERROR: El Gate Determinista fallo. Corrige los errores antes de abrir el PR." -ForegroundColor Red
                exit $LASTEXITCODE
            }
        }

        Write-Host "==> Publicando rama '$currentBranch' en origin..." -ForegroundColor Cyan
        git push -u origin $currentBranch
        if ($LASTEXITCODE -ne 0) {
            exit $LASTEXITCODE
        }

        $bodyLines = @("## Resumen de Fabrica v2")
        if (-not [string]::IsNullOrWhiteSpace($SpecPath)) {
            $bodyLines += "- **Spec:** ``$SpecPath``"
        }
        if ($Issue -gt 0) {
            $bodyLines += "- **Issue:** Closes #$Issue"
        }
        $bodyLines += ""
        $bodyLines += "## Validaciones"
        $bodyLines += "- [x] ``npm run gate`` en verde"
        $bodyLines += "- [ ] Revision humana final y merge"
        $bodyText = $bodyLines -join "`n"

        $prArgs = @("pr", "create", "--base", $BaseBranch, "--head", $currentBranch, "--title", $Title, "--body", $bodyText)
        if ($Draft) {
            $prArgs += "--draft"
        }

        Write-Host "==> Creando Pull Request en GitHub..." -ForegroundColor Cyan
        $prOutput = & gh @prArgs
        if ($LASTEXITCODE -ne 0) {
            exit $LASTEXITCODE
        }
        if ($prOutput) {
            Write-Host $prOutput
        }

        if ($Issue -gt 0) {
            gh issue edit $Issue --remove-label "factory:in-progress" --add-label "factory:review" 2>$null | Out-Null
        }

        $resolvedTask = $Task
        if ([string]::IsNullOrWhiteSpace($resolvedTask) -and $Title -match '(?i)\b(t\d+)\b') {
            $resolvedTask = $Matches[1].ToUpperInvariant()
        } elseif ([string]::IsNullOrWhiteSpace($resolvedTask) -and $currentBranch -match '(?i)\b(t\d+)\b') {
            $resolvedTask = $Matches[1].ToUpperInvariant()
        }
        if (-not [string]::IsNullOrWhiteSpace($resolvedTask) -and (Test-Path "scripts\factory-board.ps1")) {
            $prUrl = ($prOutput | Select-Object -Last 1)
            $boardArgs = @("-ExecutionPolicy", "Bypass", "-File", "./scripts/factory-board.ps1", "-Action", "move", "-Task", $resolvedTask, "-Phase", "review", "-Branch", $currentBranch, "-Note", "Pull Request abierto.")
            if ($prUrl -match '^https://') { $boardArgs += @("-PrUrl", "$prUrl") }
            & powershell @boardArgs | Out-Null
        }

        Write-Host "OK: Pull Request creado." -ForegroundColor Green
        exit 0
    }
}
