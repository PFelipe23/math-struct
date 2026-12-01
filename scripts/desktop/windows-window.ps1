param(
    [int] $AppProcessId,
    [string] $Phase,
    [string] $Version,
    [string] $DocumentPath,
    [string] $Evidence
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;

public static class MathStructTestWindow {
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindow(string className, string title);
    public static IntPtr FindDialog(string title) { return FindWindow(null, title); }
    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr window, out int processId);
    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();
}
'@
$descendants = [System.Windows.Automation.TreeScope]::Descendants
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

function Find-Named($name, $control, $window = (MainWindow)) {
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

function Press-Button($name, $window = (MainWindow)) {
    $button = Wait-Ui { Find-Named $name ([System.Windows.Automation.ControlType]::Button) $window } $name
    $pattern = $null
    if ($button.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref] $pattern)) {
        $pattern.Invoke()
    } else {
        $button.SetFocus()
        Send-Keys '{ENTER}'
    }
}

function Pick-Path($title, $path) {
    $dialog = Wait-Ui {
        $handle = [MathStructTestWindow]::FindDialog($title)
        if ($handle -eq [IntPtr]::Zero) { return }
        $owner = 0
        $null = [MathStructTestWindow]::GetWindowThreadProcessId($handle, [ref] $owner)
        if ($owner -eq $AppProcessId) { $handle }
    } "o diálogo nativo de arquivo"
    $null = [MathStructTestWindow]::SetForegroundWindow($dialog)
    $null = Wait-Ui { [MathStructTestWindow]::GetForegroundWindow() -eq $dialog } "o foco do diálogo"
    Set-Clipboard -Value $path
    Send-Keys '%n'
    Send-Keys '^a'
    Send-Keys '^v'
    Send-Keys '{ENTER}'
}

function Read-SavedRegions {
    if (-not (Test-Path -LiteralPath $DocumentPath -PathType Leaf)) { return }
    $doc = Get-Content -LiteralPath $DocumentPath -Raw -Encoding Utf8 | ConvertFrom-Json
    if ($doc.version -eq 1) { $doc.pages.blocks } else { $doc.blocks }
}

function Find-FieldByValue($expected, $kind = [System.Windows.Automation.ControlType]::Edit) {
    $window = MainWindow
    if (-not $window) { return }
    $filter = [System.Windows.Automation.PropertyCondition]::new(
        $automation::ControlTypeProperty, $kind
    )
    foreach ($field in $window.FindAll($descendants, $filter)) {
        $pattern = $null
        if ($field.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref] $pattern) -and
            $pattern.Current.Value -eq $expected) {
            return $field
        }
        if ($field.TryGetCurrentPattern([System.Windows.Automation.RangeValuePattern]::Pattern, [ref] $pattern) -and
            [string]$pattern.Current.Value -eq $expected) { return $field }
    }
}

function Fill-Field($field, $value) {
    $field.SetFocus()
    Set-Clipboard -Value $value
    Send-Keys '^a'
    Send-Keys '^v'
    Send-Keys '{TAB}'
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
    Write-Output "Janela da instalação $Version"
    if ($Phase -eq "previous") {
        Press-Button "Salvar"
        Pick-Path "Save As" $DocumentPath
        $null = Wait-Ui { (Read-SavedRegions | Where-Object id -eq "span").source -eq "L := 6 m" } "o arquivo salvo pela versão anterior"
    } else {
        Press-Button "Arquivo"
        Press-Button "Abrir arquivo…"
        Pick-Path "Open" $DocumentPath
        Start-Sleep -Seconds 1
        if (Find-Named "Trocar documento" ([System.Windows.Automation.ControlType]::Button)) {
            Press-Button "Trocar documento"
        }
        Press-Button "Vão livre"
        $equation = Wait-Ui { Find-Named "Vão livre" ([System.Windows.Automation.ControlType]::Group) } "a região Vão livre"
        $equation.SetFocus()
        $field = Wait-Ui { Find-FieldByValue "L := 6 m" } "o campo com a fórmula L := 6 m"
        Fill-Field $field "L := 8 m"
        Press-Button "Salvar"
        $null = Wait-Ui { (Read-SavedRegions | Where-Object id -eq "span").source -eq "L := 8 m" } "a expressão editada offline"

        Press-Button "Diagrama de momento fletor"
        $plot = Wait-Ui { Find-Named "Diagrama de momento fletor" ([System.Windows.Automation.ControlType]::Group) } "o gráfico"
        $plot.SetFocus()
        Press-Button "Posição e tamanho"
        $height = Wait-Ui {
            $spinner = Find-FieldByValue "527" ([System.Windows.Automation.ControlType]::Spinner)
            if ($spinner) { return $spinner }
            Find-FieldByValue "527"
        } "a coordenada vertical original"
        Fill-Field $height "1090"
        Press-Button "Salvar"
        $null = Wait-Ui { (Read-SavedRegions | Where-Object id -eq "beam-plot").y -eq 1090 } "o gráfico salvo fora da margem"
        Save-WindowCapture "-grafico"

        $pdf = Join-Path $Evidence "viga-a4-windows.pdf"
        Press-Button "Exportar PDF"
        Press-Button "Imprimir ou salvar PDF"
        Start-Sleep -Seconds 1
        Save-WindowCapture "-impressao"
        $print = Wait-Ui {
            foreach ($title in @("Print", "Print preview")) {
                $handle = [MathStructTestWindow]::FindDialog($title)
                if ($handle -ne [IntPtr]::Zero -and
                    $handle -eq [MathStructTestWindow]::GetForegroundWindow()) {
                    return $automation::FromHandle($handle)
                }
            }
        } "o diálogo de impressão nativo"
        if (Find-Named "Save" ([System.Windows.Automation.ControlType]::Button) $print) {
            Press-Button "Save" $print
            Pick-Path "Save As" $pdf
        } else {
            Press-Button "Print" $print
            Pick-Path "Save Print Output As" $pdf
        }
        $null = Wait-Ui {
            (Test-Path -LiteralPath $pdf -PathType Leaf) -and (Get-Item -LiteralPath $pdf).Length -gt 0
        } "o PDF gravado pelo diálogo de impressão"
    }
    Save-WindowCapture ""
} catch {
    try { Save-WindowCapture "-erro" } catch { Write-Warning $_.Exception.Message }
    throw
}
