$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$node24Dir = Join-Path $projectDir 'node24'
if (Test-Path $node24Dir) {
  $env:PATH = "$node24Dir;$env:PATH"
}

$envFile = Join-Path $projectDir '.env'
if (Test-Path $envFile) {
  Get-Content $envFile | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith('#') -and $line.Contains('=')) {
      $idx = $line.IndexOf('=')
      $key = $line.Substring(0, $idx).Trim()
      $val = $line.Substring($idx + 1).Trim()
      [Environment]::SetEnvironmentVariable($key, $val, 'Process')
    }
  }
}

$env:N8N_USER_FOLDER = Join-Path $projectDir '.n8n'
$n8nBin = Join-Path $projectDir 'n8n-runtime\node_modules\.bin\n8n.cmd'

if (-not (Test-Path $n8nBin)) {
  Write-Error "n8n is not installed at $n8nBin."
}

Write-Host "Using Node: $(node -v)"
Write-Host "Starting n8n on http://localhost:$($env:N8N_PORT) (timezone: $($env:GENERIC_TIMEZONE))..."
& $n8nBin start
