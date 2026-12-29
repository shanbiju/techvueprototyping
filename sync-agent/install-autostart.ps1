# Registers TechVue Prototyping Folder Sync for the current Windows user (Task Scheduler or User Startup shortcut)
$ErrorActionPreference = "Stop"
$AgentDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$VbsPath = Join-Path $AgentDir "start-silent.vbs"
$TaskName = "TechVuePrototypingSync"

if (-not (Test-Path $VbsPath)) {
  throw "Missing $VbsPath"
}

$registeredTask = $false
try {
  $Action = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$VbsPath`"" -WorkingDirectory $AgentDir
  $CurrentUser = "$env:USERDOMAIN\$env:USERNAME"
  $Trigger = New-ScheduledTaskTrigger -AtLogOn -User $CurrentUser
  $Principal = New-ScheduledTaskPrincipal -UserId $CurrentUser -LogonType Interactive -RunLevel Limited
  $Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 0) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)

  Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Principal $Principal -Settings $Settings -Description "Automatically logs 3D printing cases from G:\Sreehari (May 2026) into TechVue Prototyping." -Force | Out-Null
  Start-ScheduledTask -TaskName $TaskName
  $registeredTask = $true
  Write-Host "Registered Windows Scheduled Task '$TaskName' for $CurrentUser and started background sync."
} catch {
  Write-Host "Task Scheduler unavailable for standard user ($($_.Exception.Message)); configuring Windows Startup shortcut instead."
}

if (-not $registeredTask) {
  $StartupDir = [Environment]::GetFolderPath("Startup")
  $ShortcutPath = Join-Path $StartupDir "TechVuePrototypingSync.lnk"
  $WshShell = New-Object -ComObject WScript.Shell
  $Shortcut = $WshShell.CreateShortcut($ShortcutPath)
  $Shortcut.TargetPath = "wscript.exe"
  $Shortcut.Arguments = "`"$VbsPath`""
  $Shortcut.WorkingDirectory = $AgentDir
  $Shortcut.Description = "TechVue Prototyping Auto Folder Sync"
  $Shortcut.Save()
  Start-Process "wscript.exe" -ArgumentList "`"$VbsPath`"" -WorkingDirectory $AgentDir
  Write-Host "Created Startup shortcut at '$ShortcutPath' and started background sync."
}
