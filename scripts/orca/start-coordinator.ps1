# Opens the Mots coordinator (Claude Opus 5.5) as a chat in Orca.
# The coordinator routes work to Sonnet 5.5 and DeepSeek V4.1 Flash workers;
# see docs/agents/orchestration.md.

$ErrorActionPreference = 'Stop'
$orca = Join-Path $env:LOCALAPPDATA 'Programs\orca\resources\bin\orca.exe'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path

if (-not (Test-Path $orca)) { throw "Orca CLI not found at $orca" }

# Make sure Orca is running, then that it knows this project.
& $orca open | Out-Null
$known = & $orca repo list --json | ConvertFrom-Json
$paths = @($known.result.repos | ForEach-Object { $_.path -replace '/', '\' })
if ($paths -notcontains $repo) { & $orca repo add --path $repo --json | Out-Null }

$prompt = 'You are the Mots coordinator. Read docs/agents/orchestration.md and AGENTS.md, then wait for my request. Route work as the playbook says: Runner = opencode with opencode-go/deepseek-v4.1-flash, Builder = claude with claude-sonnet-5-5. Never push without my OK.'

Set-Location $repo
& $orca agent launch --agent claude --model claude-opus-5-5 --effort high --surface chat --prompt $prompt --focus --json
