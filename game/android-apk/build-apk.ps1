$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

if (-not $env:ANDROID_SDK_ROOT -and -not $env:ANDROID_HOME) {
    $standardSdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
    if (Test-Path -LiteralPath $standardSdk) {
        $env:ANDROID_SDK_ROOT = $standardSdk
        $env:ANDROID_HOME = $standardSdk
    }
}
if (-not $env:JAVA_HOME) {
    throw 'Set JAVA_HOME to a JDK 17 installation before building.'
}

& .\gradlew.bat --no-daemon assembleDebug
if ($LASTEXITCODE -ne 0) { throw "Gradle build failed ($LASTEXITCODE)" }

$sourceApk = Join-Path $PSScriptRoot 'app\build\outputs\apk\debug\app-debug.apk'
$distDir = Join-Path $PSScriptRoot 'dist'
New-Item -ItemType Directory -Force -Path $distDir | Out-Null
$targetApk = Join-Path $distDir 'DeepSpaceFrontier-AdFree-0.8.6-debug.apk'
Copy-Item -LiteralPath $sourceApk -Destination $targetApk -Force
Get-FileHash -LiteralPath $targetApk -Algorithm SHA256
Get-Item -LiteralPath $targetApk | Select-Object FullName, Length
