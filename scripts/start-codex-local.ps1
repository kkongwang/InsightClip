param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$CodexArgs
)

$ErrorActionPreference = "Stop"

$projectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$localCodexHome = Join-Path $projectRoot ".codex"
$localSkillsDir = Join-Path $localCodexHome "skills"
$globalSkillsDir = Join-Path $HOME ".codex/skills"

New-Item -ItemType Directory -Force -Path $localSkillsDir | Out-Null

# Seed project-local skills from global skills once, without overwriting.
$seedSkills = @(
    "screenshot",
    "playwright",
    "openai-docs",
    "security-best-practices"
)

foreach ($skill in $seedSkills) {
    $source = Join-Path $globalSkillsDir $skill
    $target = Join-Path $localSkillsDir $skill
    if ((Test-Path $source) -and -not (Test-Path $target)) {
        Copy-Item -Recurse -Force $source $target
    }
}

$env:CODEX_HOME = $localCodexHome
Write-Host "CODEX_HOME=$env:CODEX_HOME"

if (-not $CodexArgs -or $CodexArgs.Count -eq 0) {
    & codex
    exit $LASTEXITCODE
}

& codex @CodexArgs
exit $LASTEXITCODE
