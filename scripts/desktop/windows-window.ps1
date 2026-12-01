param(
    [int] $AppProcessId,
    [string] $Phase,
    [string] $Version,
    [string] $DocumentPath,
    [string] $Evidence
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
$descendants = [System.Windows.Automation.TreeScope]::Descendants
$root = [System.Windows.Automation.AutomationElement]::RootElement
$shell = New-Object -ComObject WScript.Shell
$automation = [System.Windows.Automation.AutomationElement]

function Wait-Ui($find, $description, $seconds = 10) {
    $deadline = (Get-Date).AddSeconds($seconds)
    do {
        $item = & $find
        if ($item) { return $item }
        Start-Sleep -Milliseconds 200
    } while ((Get-Date) -lt $deadline)
    throw "A janela não mostrou $description."
}

function MainWindow {
    $handle = (Get-Process -Id $AppProcessId).MainWindowHandle
    if ($handle -ne 0) { $automation::FromHandle($handle) }
}

function Find-Named($name, $control) {
    $window = MainWindow
    if (-not $window) { return }
    $named = [System.Windows.Automation.PropertyCondition]::new($automation::NameProperty, $name)
    if ($control) {
        $typed = [System.Windows.Automation.PropertyCondition]::new($automation::ControlTypeProperty, $control)
        $named = [System.Windows.Automation.AndCondition]::new($named, $typed)
    }
    $window.FindFirst($descendants, $named)
}

function Send-Keys($keys) {
    [System.Windows.Forms.SendKeys]::SendWait($keys)
}

function Press-Button($name) {
    $button = Wait-Ui { Find-Named $name ([System.Windows.Automation.ControlType]::Button) } $name
    $pattern = $null
    if ($button.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref] $pattern)) {
        $pattern.Invoke()
    } else {
        $button.SetFocus()
        Send-Keys '{ENTER}'
    }
}

function Pick-Document {
    $owner = [System.Windows.Automation.PropertyCondition]::new($automation::ProcessIdProperty, $AppProcessId)
    $class = [System.Windows.Automation.PropertyCondition]::new($automation::ClassNameProperty, "#32770")
    $filter = [System.Windows.Automation.AndCondition]::new($owner, $class)
    $dialog = Wait-Ui {
        $root.FindAll([System.Windows.Automation.TreeScope]::Children, $filter) |
            Where-Object { -not $_.Current.IsOffscreen } | Select-Object -First 1
    } "o diálogo nativo de arquivo"
    $dialog.SetFocus()
    Set-Clipboard -Value $DocumentPath
    Send-Keys '%n'
    Send-Keys '^a'
    Send-Keys '^v'
    Send-Keys '{ENTER}'
}

function Get-SavedFormula {
    if (-not (Test-Path -LiteralPath $DocumentPath -PathType Leaf)) { return }
    $doc = Get-Content -LiteralPath $DocumentPath -Raw -Encoding Utf8 | ConvertFrom-Json
    $regions = if ($doc.version -eq 1) { $doc.pages.blocks } else { $doc.blocks }
    ($regions | Where-Object { $_.id -eq "span" } | Select-Object -First 1).source
}

function Save-WindowCapture($suffix) {
    $window = MainWindow
    if (-not $window) { return }
    $bounds = $window.Current.BoundingRectangle
    $windowRect = [System.Drawing.Rectangle]::new($bounds.X, $bounds.Y, $bounds.Width, $bounds.Height)
    $area = [System.Drawing.Rectangle]::Intersect($windowRect, [System.Windows.Forms.SystemInformation]::VirtualScreen)
    if ($area.Width -lt 1 -or $area.Height -lt 1) { return }
    $bitmap = [System.Drawing.Bitmap]::new($area.Width, $area.Height)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    try {
        $graphics.CopyFromScreen($area.X, $area.Y, 0, 0, $area.Size)
        $bitmap.Save((Join-Path $Evidence "$Phase$suffix.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
        $graphics.Dispose()
        $bitmap.Dispose()
    }
}

try {
    $null = Wait-Ui { MainWindow } "a janela principal" 20
    $null = $shell.AppActivate($AppProcessId)
    $null = Wait-Ui { Find-Named "v$Version" } "a versão $Version"
    if ($Phase -eq "previous") {
        Press-Button "Salvar"
        Pick-Document
        $null = Wait-Ui { (Get-SavedFormula) -eq "L := 6 m" } "o arquivo salvo pela versão anterior"
    } else {
        Press-Button "Arquivo"
        Press-Button "Abrir arquivo…"
        Pick-Document
        Start-Sleep -Seconds 1
        if (Find-Named "Trocar documento" ([System.Windows.Automation.ControlType]::Button)) {
            Press-Button "Trocar documento"
        }
        Press-Button "Vão livre"
        if (-not (Find-Named "Expressão" ([System.Windows.Automation.ControlType]::Edit))) {
            Press-Button "Alternar inspetor"
        }
        $field = Wait-Ui { Find-Named "Expressão" ([System.Windows.Automation.ControlType]::Edit) } "o campo Expressão"
        $field.SetFocus()
        Set-Clipboard -Value "L := 8 m"
        Send-Keys '^a'
        Send-Keys '^v'
        Send-Keys '{TAB}'
        Press-Button "Salvar"
        $null = Wait-Ui { (Get-SavedFormula) -eq "L := 8 m" } "a expressão editada offline"
    }
    Save-WindowCapture ""
} catch {
    try { Save-WindowCapture "-erro" } catch { Write-Warning $_.Exception.Message }
    throw
}
