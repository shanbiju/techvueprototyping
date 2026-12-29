# Registers TechVue Prototyping Folder Sync in Windows Task Scheduler (runs silently at logon)
$ErrorActionPreference = "Stop"
$AgentDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$VbsPath = Join-Path $AgentDir "start-silent.vbs"
$TaskName = "TechVuePrototypingSync"

if (-not (Test-Path $VbsPath)) {
  throw "Missing $VbsPath"
}

$Action = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$VbsPath`"" -WorkingDirectory $AgentDir
$Trigger = New-ScheduledTaskTrigger -AtLogOn
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 0) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)

Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Description "Automatically logs 3D printing cases from G:\Sreehari (May 2026) into TechVue Prototyping." -Force | Out-Null
Write-Host "Registered Windows Startup Task '$TaskName' successfully."
Start-ScheduledTask -TaskName $TaskName
Write-Host "Background sync started silently."
