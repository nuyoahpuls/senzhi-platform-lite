param([switch]$ConfigureOnly)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
foreach ($task in 'text', 'vision', 'image-generation') {
    $path = Join-Path $root "model-config/$task.json"
    if (-not (Test-Path -LiteralPath $path)) {
        $template = Join-Path $root "model-config/$task.example.json"
        Copy-Item -LiteralPath $template -Destination $path
    }
}
if ($ConfigureOnly) {
    Write-Host "Edit the apiKey of the selected provider in model-config/text.json."
    exit 0
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Expand-Runtime($name) {
    $archive = Join-Path $root "demo/windows/$name.zip"
    $dir = Join-Path $root ".runtime/demo/$name"
    $stream = [IO.File]::OpenRead($archive)
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $fingerprint = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '') }
    finally { $sha.Dispose(); $stream.Dispose() }
    $install = Join-Path $dir $fingerprint
    if (-not (Test-Path -LiteralPath $install)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
        $temp = Join-Path $dir ([Guid]::NewGuid().ToString())
        [IO.Compression.ZipFile]::ExtractToDirectory($archive, $temp)
        [IO.Directory]::Move($temp, $install)
    }
    return $install
}
function Check-Port($port) {
    $client = New-Object Net.Sockets.TcpClient
    try { $client.Connect('127.0.0.1', [int]$port); return $true }
    catch { return $false }
    finally { $client.Dispose() }
}
$webPort = if ($env:SENZHI_PORT) { $env:SENZHI_PORT } else { '18690' }
$modelPort = if ($env:SENZHI_DEMO_MODEL_PORT) { $env:SENZHI_DEMO_MODEL_PORT } else { '18701' }
if ((Check-Port $webPort) -or (Check-Port $modelPort)) {
    throw "Port $webPort or $modelPort is already in use. Stop the previous service before starting this copy."
}
$javaHome = Expand-Runtime 'java21'
$java = Get-ChildItem -LiteralPath $javaHome -Filter 'java.exe' -File -Recurse | Select-Object -First 1
$python = Join-Path (Expand-Runtime 'python313') 'python.exe'
if (-not $env:SENZHI_TEXT_INFERENCE_URL) { $env:SENZHI_TEXT_INFERENCE_URL = "http://127.0.0.1:$modelPort" }
$bridge = Start-Process -FilePath $python -ArgumentList @('-m','uvicorn','cloud_models:app','--app-dir','backend/python','--host','127.0.0.1','--port',$modelPort) -WorkingDirectory $root -WindowStyle Hidden -PassThru
try {
    for ($i=0; $i -lt 80 -and -not (Check-Port $modelPort); $i++) {
        if ($bridge.HasExited) { throw 'The model service could not start.' }
        Start-Sleep -Milliseconds 250
    }
    if (-not (Check-Port $modelPort)) { throw 'The model service did not become ready.' }
    Write-Host "After Spring Boot starts, open http://127.0.0.1:$webPort/ in your browser. Press Ctrl+C here to stop."
    & $java.FullName -jar 'target/senzhi.war'
    $result = $LASTEXITCODE
} finally {
    if (-not $bridge.HasExited) { $bridge.Kill(); $bridge.WaitForExit() }
}
exit $result
