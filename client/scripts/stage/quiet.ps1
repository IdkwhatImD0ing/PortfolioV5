# Keeps this worktree's own jobs out of the way of whoever is using the PC: below-normal priority for every
# process they start (Chrome raises its graphics process by itself) and one physical core left free.
# Run in the background while builders work: powershell -NoProfile -File scripts/stage/quiet.ps1
$cores = [Environment]::ProcessorCount
$mask = [IntPtr]([int64]([math]::Pow(2, $cores) - 1) -band (-bnot 3))
$mine = 'playwright_chromiumdev_profile|scripts[\\/]stage|scripts[\\/]flight|music-loading-latency-7b073a|out[\\/](rock|plants|texlab|lab|bake)'
[System.Diagnostics.Process]::GetCurrentProcess().PriorityClass = 'Idle'
$done = @{}
while ($true) {
  $all = Get-CimInstance Win32_Process -Filter "Name='chrome.exe' or Name='node.exe' or Name='python.exe' or Name='ffmpeg.exe' or Name='bun.exe'" -Property ProcessId, ParentProcessId, CommandLine
  $own = @{}
  foreach ($p in $all) { if ($p.CommandLine -match $mine -and $p.CommandLine -notmatch 'playwright.mcp|@playwright') { $own[[int]$p.ProcessId] = 1 } }
  foreach ($p in $all) { if ($own.ContainsKey([int]$p.ParentProcessId)) { $own[[int]$p.ProcessId] = 1 } }
  foreach ($id in $own.Keys) {
    $g = Get-Process -Id $id -ErrorAction SilentlyContinue
    if (-not $g) { continue }
    try {
      if ($g.PriorityClass -ne 'BelowNormal' -and $g.PriorityClass -ne 'Idle') { $g.PriorityClass = 'BelowNormal' }
      if (-not $done.ContainsKey($id)) { $g.ProcessorAffinity = $mask; $done[$id] = 1 }
    } catch {}
  }
  Start-Sleep -Seconds 5
}
