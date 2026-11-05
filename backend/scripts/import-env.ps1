# Load values as data, never execute .env contents or print secrets.
$settingsPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../.env'))
if (-not (Test-Path -LiteralPath $settingsPath)) { throw 'Project .env file is missing.' }
foreach ($line in [IO.File]::ReadAllLines($settingsPath)) {
    if ($line -match '^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$') {
        $settingName = $matches[1]
        $settingValue = $matches[2].Trim()
        if ($settingValue.Length -ge 2 -and (($settingValue.StartsWith('"') -and $settingValue.EndsWith('"')) -or ($settingValue.StartsWith("'") -and $settingValue.EndsWith("'")))) {
            $settingValue = $settingValue.Substring(1, $settingValue.Length - 2)
        }
        if ([string]::IsNullOrEmpty([Environment]::GetEnvironmentVariable($settingName, 'Process'))) {
            [Environment]::SetEnvironmentVariable($settingName, $settingValue, 'Process')
        }
    }
}
