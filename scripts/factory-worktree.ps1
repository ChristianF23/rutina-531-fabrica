param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("create", "list", "remove")]
    [string]$Action,

    [string]$Name = "",
    [string]$BaseBranch = "main",
    [int]$Issue = 0,
    [string]$Task = "",
    [switch]$DeleteBranch
)

$ErrorActionPreference = 'Stop'

function Assert-GitRepository {
    git rev-parse --is-inside-work-tree 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Esta carpeta aun no es un repositorio Git." -ForegroundColor Red
        Write-Host "Inicializalo primero con: git init -b main; git add .; git commit -m 'chore: initial factory setup'" -ForegroundColor Yellow
        exit 1
    }
}

function Get-SanitizedSlug {
    param([string]$RawName)
    $slug = $RawName.ToLowerInvariant() -replace '[^a-z0-9\-]+', '-'
    $slug = $slug.Trim('-')
    if ([string]::IsNullOrWhiteSpace($slug)) {
        Write-Host "ERROR: Debes proporcionar -Name valido (ejemplo: -Name t2-session-ui)." -ForegroundColor Red
        exit 1
    }
    return $slug
}

Assert-GitRepository

$worktreesRoot = Join-Path (Get-Location).Path ".worktrees"

switch ($Action) {
    "list" {
        git worktree list
        exit $LASTEXITCODE
    }

    "create" {
        $slug = Get-SanitizedSlug -RawName $Name
        $branchSuffix = if ($Issue -gt 0) { "issue-$Issue-$slug" } else { $slug }
        $branchName = "factory/$branchSuffix"
        $targetPath = Join-Path $worktreesRoot $branchSuffix

        if (Test-Path $targetPath) {
            Write-Host "ERROR: El worktree ya existe en $targetPath" -ForegroundColor Red
            exit 1
        }

        if (-not (Test-Path $worktreesRoot)) {
            New-Item -ItemType Directory -Path $worktreesRoot | Out-Null
        }

        # Check if branch already exists
        git show-ref --verify --quiet "refs/heads/$branchName"
        if ($LASTEXITCODE -eq 0) {
            Write-Host "==> Creando worktree sobre rama existente '$branchName'..." -ForegroundColor Cyan
            git worktree add $targetPath $branchName
        } else {
            Write-Host "==> Creando rama '$branchName' desde '$BaseBranch' en worktree aislado..." -ForegroundColor Cyan
            git worktree add -b $branchName $targetPath $BaseBranch
        }

        if ($LASTEXITCODE -ne 0) {
            Write-Host "ERROR: No se pudo crear el worktree." -ForegroundColor Red
            exit $LASTEXITCODE
        }

        Write-Host ""
        Write-Host "OK: Worktree listo." -ForegroundColor Green
        Write-Host "  Rama: $branchName"
        Write-Host "  Ruta: $targetPath"
        Write-Host "  Siguiente paso: cd `"$targetPath`"; npm ci" -ForegroundColor Yellow

        $resolvedTask = $Task
        if ([string]::IsNullOrWhiteSpace($resolvedTask) -and $Name -match '(?i)\b(t\d+)\b') {
            $resolvedTask = $Matches[1].ToUpperInvariant()
        }
        if (-not [string]::IsNullOrWhiteSpace($resolvedTask) -and (Test-Path "scripts\factory-board.ps1")) {
            $boardArgs = @("-ExecutionPolicy", "Bypass", "-File", "./scripts/factory-board.ps1", "-Action", "move", "-Task", $resolvedTask, "-Phase", "build", "-Branch", $branchName, "-Note", "Worktree creado en $targetPath")
            if ($Issue -gt 0) { $boardArgs += @("-Issue", "$Issue") }
            & powershell @boardArgs | Out-Null
        }
        exit 0
    }

    "remove" {
        $slug = Get-SanitizedSlug -RawName $Name
        $branchSuffix = if ($Issue -gt 0) { "issue-$Issue-$slug" } else { $slug }
        $branchName = "factory/$branchSuffix"
        $targetPath = Join-Path $worktreesRoot $branchSuffix

        if (-not (Test-Path $targetPath)) {
            Write-Host "ERROR: No existe worktree en $targetPath" -ForegroundColor Red
            exit 1
        }

        Write-Host "==> Eliminando worktree '$targetPath'..." -ForegroundColor Cyan
        git worktree remove $targetPath
        if ($LASTEXITCODE -ne 0) {
            Write-Host "ERROR: No se pudo eliminar el worktree (verifica cambios sin commit)." -ForegroundColor Red
            exit $LASTEXITCODE
        }

        if ($DeleteBranch) {
            Write-Host "==> Eliminando rama local '$branchName'..." -ForegroundColor Cyan
            git branch -d $branchName
        }

        Write-Host "OK: Worktree eliminado." -ForegroundColor Green
        exit 0
    }
}
