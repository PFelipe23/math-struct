[CmdletBinding()]
param(
    [Parameter(Mandatory)][string] $Candidate,
    [Parameter(Mandatory)][string] $Previous,
    [Parameter(Mandatory)][string] $ExpectedVersion,
    [Parameter(Mandatory)][string] $Evidence
)

$ErrorActionPreference = "Stop"
$Candidate = (Resolve-Path $Candidate).Path
$Previous = (Resolve-Path $Previous).Path
$Evidence = (New-Item -ItemType Directory -Path $Evidence -Force).FullName
$uninstallKey = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
$firewallGroup = "MathStruct MS-29 " + [guid]::NewGuid()
$system = Get-CimInstance Win32_OperatingSystem
$report = [ordered]@{
    revision = $(git rev-parse HEAD)
    system = $system.Caption
    build = $system.BuildNumber
    architecture = $system.OSArchitecture
    previous = (Get-FileHash $Previous -Algorithm SHA256).Hash.ToLowerInvariant()
    candidate = (Get-FileHash $Candidate -Algorithm SHA256).Hash.ToLowerInvariant()
    stages = [ordered]@{}
}

function Get-Installation($scope) {
    Get-ItemProperty "${scope}:\$uninstallKey" -ErrorAction SilentlyContinue |
        Where-Object { $_.DisplayName -eq "MathStruct" }
}

function Invoke-Installer($file) {
    $process = Start-Process -FilePath $file -ArgumentList "/S" -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "$file retornou código $($process.ExitCode)." }
}

function Get-UserPackage($expected) {
    $entry = @(Get-Installation HKCU)
    if ($entry.Length -ne 1 -or $entry[0].DisplayVersion -ne $expected) {
        throw "Instalação por usuário $expected ausente no registro."
    }
    if (Get-Installation HKLM) { throw "O pacote criou um registro de máquina." }
    $uninstall = $entry[0].UninstallString.Trim('"')
    if (-not (Test-Path -LiteralPath $uninstall -PathType Leaf)) {
        throw "Desinstalador registrado ausente."
    }
    $directory = Split-Path -Parent $uninstall
    $binary = Join-Path $directory "math-struct.exe"
    if (-not (Test-Path -LiteralPath $binary -PathType Leaf)) {
        throw "Executável da instalação ausente."
    }
    return @{ Binary = $binary; Uninstall = $uninstall; Version = $entry[0].DisplayVersion }
}

function Test-Window($package, $phase, $document) {
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9336"
    $process = Start-Process -FilePath $package.Binary -PassThru
    try {
        node "$PSScriptRoot/windows-webview.mjs" $phase $package.Version $process.Id $document $Evidence
        if ($LASTEXITCODE -ne 0) { throw "A verificação da janela falhou em $phase." }
        $process.Refresh()
        if ($process.HasExited) { throw "O processo desktop encerrou durante $phase." }
    } finally {
        $process.Refresh()
        if (-not $process.HasExited) {
            $null = $process.CloseMainWindow()
            if (-not $process.WaitForExit(5000)) { Stop-Process -Id $process.Id }
        }
        Remove-Item Env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS
    }
}

try {
    if ((Get-Installation HKCU) -or (Get-Installation HKLM)) {
        throw "Execute com uma conta descartável, sem instalação anterior de MathStruct."
    }
    if ($report.previous -ne "f9f5346bb1cf26a418972baf3cb18becf16af49ee327e8115a0d2c90ed77fffe") {
        throw "SHA-256 da versão anterior difere do artefato publicado."
    }
    $workspace = (New-Item -ItemType Directory -Path (Join-Path $Evidence "Memórias de cálculo")).FullName
    $document = Join-Path $workspace "Viga · ensaio.mathstruct"

    Invoke-Installer $Previous
    $prior = Get-UserPackage "0.1.0"
    $report.stages.previousInstall = $prior.Version
    Test-Window $prior "previous" $document
    $before = (Get-FileHash -LiteralPath $document -Algorithm SHA256).Hash
    $report.stages.previousSave = $before.ToLowerInvariant()

    Invoke-Installer $Candidate
    $current = Get-UserPackage $ExpectedVersion
    if ($current.Binary -ne $prior.Binary) { throw "A atualização mudou o executável instalado." }
    if ((Get-FileHash -LiteralPath $document -Algorithm SHA256).Hash -ne $before) {
        throw "A atualização alterou a memória do usuário."
    }
    $report.stages.update = $current.Version

    $edgeRoots = @(
        "${env:ProgramFiles(x86)}\Microsoft\EdgeWebView\Application",
        "$env:LOCALAPPDATA\Microsoft\EdgeWebView\Application"
    ) | Where-Object { Test-Path -LiteralPath $_ }
    $webviews = @(Get-ChildItem -LiteralPath $edgeRoots -Filter msedgewebview2.exe -Recurse -File)
    if (-not $webviews) { throw "WebView2 Runtime não instalado." }
    foreach ($executable in @($current.Binary) + @($webviews.FullName)) {
        $null = New-NetFirewallRule -DisplayName "MS-29 $executable" -Group $firewallGroup -Direction Outbound -Action Block -Program $executable
    }
    $report.stages.outboundPrograms = @(Get-NetFirewallRule -Group $firewallGroup | Get-NetFirewallApplicationFilter).Program
    Test-Window $current "updated-offline" $document
    $after = (Get-FileHash -LiteralPath $document -Algorithm SHA256).Hash
    if ($after -eq $before) { throw "A edição offline não foi gravada." }
    $report.stages.updatedSave = $after.ToLowerInvariant()

    Invoke-Installer $current.Uninstall
    if ((Get-Installation HKCU) -or (Test-Path -LiteralPath $current.Binary)) {
        throw "O executável ou o registro persistiu após desinstalar."
    }
    if ((Get-FileHash -LiteralPath $document -Algorithm SHA256).Hash -ne $after) {
        throw "A desinstalação alterou a memória do usuário."
    }
    $report.stages.uninstall = "Memória preservada"
} catch {
    $report.failure = $_.Exception.Message
    throw
} finally {
    Remove-NetFirewallRule -Group $firewallGroup -ErrorAction SilentlyContinue
    $report | ConvertTo-Json -Depth 6 | Set-Content (Join-Path $Evidence "resultado.json") -Encoding utf8
}
