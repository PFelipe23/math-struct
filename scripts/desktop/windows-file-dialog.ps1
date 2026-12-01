param([int] $AppProcessId, [string] $DocumentPath)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms
$root = [Windows.Automation.AutomationElement]::RootElement
$condition = [Windows.Automation.PropertyCondition]::new(
    [Windows.Automation.AutomationElement]::ProcessIdProperty, $AppProcessId
)
$deadline = (Get-Date).AddSeconds(15)
do {
    $dialog = $root.FindAll([Windows.Automation.TreeScope]::Children, $condition) |
        Where-Object { $_.Current.ClassName -eq "#32770" -and -not $_.Current.IsOffscreen } |
        Select-Object -First 1
    if ($dialog) { break }
    Start-Sleep -Milliseconds 250
} while ((Get-Date) -lt $deadline)
if (-not $dialog) { throw "O diálogo nativo de arquivo não apareceu." }
$dialog.SetFocus()
Set-Clipboard -Value $DocumentPath
[Windows.Forms.SendKeys]::SendWait('%n')
[Windows.Forms.SendKeys]::SendWait('^a')
[Windows.Forms.SendKeys]::SendWait('^v')
[Windows.Forms.SendKeys]::SendWait('{ENTER}')
