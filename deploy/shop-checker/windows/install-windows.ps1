# Install the Cardstead shop checker on the owner's Windows PC (runbook: docs/SHOP-CHECKER-WINDOWS.md).
# Run in a normal PowerShell window (no admin needed):
#   powershell -ExecutionPolicy Bypass -File install-windows.ps1
# Installs under %LOCALAPPDATA%\Cardstead\checker (no spaces, nothing in the repository folders).
# Safe to run again. It never writes or shows the checker key and never overwrites checker.env.
# The scheduled task is created switched OFF: paste the key, run one pass by hand, then turn it on (runbook).
$ErrorActionPreference = 'Stop'
$TaskName = 'Cardstead shop checker'
$Home_ = Join-Path $env:LOCALAPPDATA 'Cardstead\checker'
$App = Join-Path $Home_ 'app'
$EnvFile = Join-Path $Home_ 'checker.env'
$Repo = 'https://github.com/kevincaron28/pokeflip-studio.git'

Write-Host '== tools'
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { throw 'Node.js is not installed (https://nodejs.org, version 22 or later).' }
$major = [int]((& $node -v).TrimStart('v').Split('.')[0])
if ($major -lt 22) { throw "Node.js $major is too old; install version 22 or later." }
$git = (Get-Command git -ErrorAction SilentlyContinue).Source
if (-not $git) { throw 'Git is not installed (https://git-scm.com).' }
Write-Host "node $(& $node -v) at $node"

Write-Host '== code (only the checker files, from the newest checker release tag, never from a branch)'
New-Item -ItemType Directory -Force -Path $Home_ | Out-Null
# Release tags are checker-vX.Y.Z; the hourly self-update follows the same tags only (run-windows.mjs, selfUpdate).
$Release = & $git ls-remote --tags $Repo 'checker-v*' | ForEach-Object {
  if ($_ -match 'refs/tags/(checker-v(\d+)\.(\d+)\.(\d+))$') { [pscustomobject]@{ Tag = $Matches[1]; V = [version]"$($Matches[2]).$($Matches[3]).$($Matches[4])" } }
} | Sort-Object V -Descending | Select-Object -First 1
if (-not $Release) { throw 'No checker release tag (checker-vX.Y.Z) on GitHub yet: tag a reviewed commit of main first (docs/SHOP-CHECKER-WINDOWS.md).' }
if (-not (Test-Path (Join-Path $App '.git'))) {
  & $git clone -q --depth 1 --filter=blob:none --sparse --branch $Release.Tag $Repo $App
  if ($LASTEXITCODE -ne 0) { throw 'git clone failed' }
  & $git -C $App sparse-checkout set supabase/functions/_shared deploy/shop-checker
  if ($LASTEXITCODE -ne 0) { throw 'git sparse-checkout failed' }
}
else {
  # An older install followed main: move it to the release tag.
  & $git -C $App fetch -q --depth 1 origin "+refs/tags/$($Release.Tag):refs/tags/$($Release.Tag)"
  if ($LASTEXITCODE -ne 0) { throw 'git fetch of the release tag failed' }
  & $git -C $App reset -q --hard "refs/tags/$($Release.Tag)^{commit}"
  if ($LASTEXITCODE -ne 0) { throw 'git reset to the release tag failed' }
}
Write-Host "checker code at $($Release.Tag)"
$runner = Join-Path $App 'deploy\shop-checker\windows\run-windows.mjs'
if (-not (Test-Path $runner)) { throw "missing $runner" }

Write-Host '== settings (readable by your Windows account only)'
if (-not (Test-Path $EnvFile)) {
  # Polite pacing: one shop at a time about 10 s apart; shared back-off after repeated 429s (built into the checker).
  Copy-Item (Join-Path $App 'deploy\shop-checker\checker.env.example') $EnvFile
  Write-Host "created $EnvFile"
}
else {
  # Earlier installers wrote faster pacing (45 shops a pass, no gap or 500 ms). The checker now ignores anything faster
  # than its polite pace; move exactly those old defaults so the file says what happens. Other lines (the key) are untouched.
  $txt = [IO.File]::ReadAllText($EnvFile)
  $new = $txt -replace '(?m)^CHECKER_MAX_SHOPS=45(\s*)$', 'CHECKER_MAX_SHOPS=10$1' -replace '(?m)^CHECKER_GAP_MS=(0|500)(\s*)$', 'CHECKER_GAP_MS=10000$2'
  if ($new -ne $txt) {
    [IO.File]::WriteAllText($EnvFile, $new, (New-Object Text.UTF8Encoding $false))
    Write-Host 'pacing updated: one shop about every 10 seconds, at most 10 a pass'
  }
  Remove-Variable txt, new
}
$me = "$env:USERDOMAIN\$env:USERNAME"
& icacls $EnvFile /inheritance:r /grant:r "${me}:(R,W)" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'could not restrict checker.env to your account' }
$hasKey = Select-String -Path $EnvFile -Pattern '^CHECKER_KEY=[0-9a-f]{64}\s*$' -Quiet

Write-Host '== scheduled task (created switched off)'
# conhost --headless runs Node without any window. Every 2 minutes, only while you are signed in, normal rights;
# never two passes at once (a pass starts no new shop after 90 s and is stopped after 4 minutes); low priority; never wakes the PC.
$action = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\conhost.exe" -Argument "--headless `"$node`" `"$runner`"" -WorkingDirectory $Home_
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 2)
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 4) `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -Priority 7
$principal = New-ScheduledTaskPrincipal -UserId $me -LogonType Interactive -RunLevel Limited
$task = New-ScheduledTask -Action $action -Trigger $trigger -Settings $settings -Principal $principal `
  -Description 'Cardstead: checks public Shopify stock of Canadian card shops every 2 minutes (docs/SHOP-CHECKER-WINDOWS.md).'
Register-ScheduledTask -TaskName $TaskName -InputObject $task -Force | Out-Null
Disable-ScheduledTask -TaskName $TaskName | Out-Null

Write-Host ''
Write-Host "Installed. CHECKER_KEY: $(if ($hasKey) { 'present' } else { 'missing' }). The task is OFF."
Write-Host "Code: $($Release.Tag) (updates itself hourly to newer checker-v* release tags only, never from main)."
Write-Host 'Next (docs/SHOP-CHECKER-WINDOWS.md):'
Write-Host "  1. Supabase SQL Editor:  select public.checker_new_key('owner-pc');   then  notepad `"$EnvFile`""
Write-Host '     and paste the key right after CHECKER_KEY= (the only secret line). Save and close.'
Write-Host "  2. One pass by hand:  & `"$node`" `"$runner`"; & `"$node`" `"$runner`" --status"
Write-Host "  3. Turn it on:  Enable-ScheduledTask -TaskName '$TaskName'"
Write-Host "  Status any time:  & `"$node`" `"$runner`" --status"
