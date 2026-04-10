$WshShell = New-Object -comObject WScript.Shell
$Desktop = [Environment]::GetFolderPath('Desktop')
$Shortcut = $WshShell.CreateShortcut("$Desktop\Claude Companion.lnk")
$Shortcut.TargetPath = Join-Path $PSScriptRoot "dist\ClaudeCompanion.exe"
$Shortcut.WorkingDirectory = Join-Path $PSScriptRoot "dist"
$Shortcut.Description = "Claude Code Usage Dashboard Widget"
$Shortcut.Save()
Write-Host "Shortcut created on Desktop!"
