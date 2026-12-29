param(
  [string]$KeystoreFile = 'app.keystore',
  [string]$KeyAlias = 'review',
  [string]$KeyPass = 'review2026',
  [string]$OutApk = 'build\signed.apk'
)

$ErrorActionPreference = 'Stop'
$ws = $PSScriptRoot
Set-Location -LiteralPath $ws
Add-Type -AssemblyName System.IO.Compression.FileSystem

# Auto-detect Android SDK
$sdkCandidates = @(@(
  $env:ANDROID_HOME,
  $env:ANDROID_SDK_ROOT,
  (Join-Path $env:LOCALAPPDATA 'Android\Sdk')
) | Where-Object { $_ -and (Test-Path -LiteralPath $_) })
if (-not $sdkCandidates) { throw "Android SDK not found. Set ANDROID_HOME or install Android SDK under %LOCALAPPDATA%\Android\Sdk." }
$sdk = $sdkCandidates[0]

$btDir = Get-ChildItem -LiteralPath (Join-Path $sdk 'build-tools') -Directory | Sort-Object Name -Descending | Select-Object -First 1
if (-not $btDir) { throw "No build-tools found under $sdk\build-tools" }
$bt = $btDir.FullName

$platDir = Get-ChildItem -LiteralPath (Join-Path $sdk 'platforms') -Directory | Sort-Object Name -Descending | Select-Object -First 1
if (-not $platDir) { throw "No platforms found under $sdk\platforms" }
$jar = Join-Path $platDir.FullName 'android.jar'

Write-Host "SDK=$sdk | build-tools=$($btDir.Name) | platform=$($platDir.Name)"

if (-not (Test-Path build)) { New-Item -ItemType Directory -Path build -Force | Out-Null }
if (Test-Path build\gen) { Remove-Item build\gen -Recurse -Force }
if (Test-Path build\classes) { Remove-Item build\classes -Recurse -Force }
if (Test-Path build\dex) { Remove-Item build\dex -Recurse -Force }
New-Item -ItemType Directory -Path build\gen, build\classes, build\dex -Force | Out-Null

# 1. aapt2 compile & link (include assets/ automatically for embedded offline mode)
& "$bt\aapt2.exe" compile --dir res -o build\res.zip
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed: $LASTEXITCODE" }

$linkArgs = @(
  'link', '-I', $jar,
  '--manifest', 'AndroidManifest.xml',
  '-R', 'build\res.zip',
  '--java', 'build\gen',
  '--auto-add-overlay',
  '--min-sdk-version', '24',
  '--target-sdk-version', '36',
  '-o', 'build\base.apk'
)
& "$bt\aapt2.exe" @linkArgs
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed: $LASTEXITCODE" }
Write-Host 'aapt2 ok'

# 2. javac
$javaSources = @(Get-ChildItem -LiteralPath 'build\gen' -Recurse -Filter '*.java' | ForEach-Object { $_.FullName })
$javaSources += @(Get-ChildItem -LiteralPath 'src' -Recurse -Filter '*.java' | ForEach-Object { $_.FullName })
$prevEap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
& javac -encoding UTF-8 -source 8 -target 8 -Xlint:-options -classpath $jar -d build\classes @javaSources 2>&1 | Out-Null
$rc = $LASTEXITCODE; $ErrorActionPreference = $prevEap
if ($rc -ne 0) {
  & javac -encoding UTF-8 -source 8 -target 8 -Xlint:-options -classpath $jar -d build\classes @javaSources
  throw "javac failed: $rc"
}
Write-Host 'javac ok'

# 3. d8
$classFiles = Get-ChildItem -LiteralPath 'build\classes' -Recurse -Filter '*.class' | ForEach-Object { $_.FullName.Substring($ws.Length + 1) }
& "$bt\d8.bat" --release --lib $jar --min-api 24 --output build\dex @classFiles
if ($LASTEXITCODE -ne 0) { throw "d8 failed: $LASTEXITCODE" }
Write-Host 'd8 ok'

# 4. inject classes.dex (and UTF-8 assets/ if present; avoids Windows aapt2 -A ANSI non-ASCII path failure)
if (Test-Path build\unsigned.apk) { Remove-Item build\unsigned.apk -Force }
Copy-Item -LiteralPath build\base.apk -Destination build\unsigned.apk -Force
$zip = [System.IO.Compression.ZipFile]::Open((Join-Path $ws 'build\unsigned.apk'), 'Update', [System.Text.Encoding]::UTF8)
if ($zip.GetEntry('classes.dex')) { $zip.GetEntry('classes.dex').Delete() }
$entry = $zip.CreateEntry('classes.dex', [System.IO.Compression.CompressionLevel]::Optimal)
$es = $entry.Open()
$bytes = [IO.File]::ReadAllBytes((Join-Path $ws 'build\dex\classes.dex'))
$es.Write($bytes, 0, $bytes.Length)
$es.Dispose()

$assetsRoot = Join-Path $ws 'assets'
if (Test-Path -LiteralPath $assetsRoot -PathType Container) {
  $assetCount = 0
  foreach ($af in (Get-ChildItem -LiteralPath $assetsRoot -Recurse -File)) {
    $rel = $af.FullName.Substring($ws.Length + 1).Replace('\', '/')
    $old = $zip.GetEntry($rel)
    if ($old) { $old.Delete() }
    $ae = $zip.CreateEntry($rel, [System.IO.Compression.CompressionLevel]::Optimal)
    $aes = $ae.Open()
    $ab = [IO.File]::ReadAllBytes($af.FullName)
    $aes.Write($ab, 0, $ab.Length)
    $aes.Dispose()
    $assetCount++
  }
  Write-Host "assets injected: $assetCount files"
}
$zip.Dispose()
Write-Host 'dex injected'

# 5. zipalign
if (Test-Path build\aligned.apk) { Remove-Item build\aligned.apk -Force }
& "$bt\zipalign.exe" -p -f 4 build\unsigned.apk build\aligned.apk
if ($LASTEXITCODE -ne 0) { throw "zipalign failed: $LASTEXITCODE" }
Write-Host 'zipalign ok'

# 6. sign (reuse existing keystore or generate project-local one)
if (-not (Test-Path -LiteralPath $KeystoreFile)) {
  $prevEap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  & keytool -genkeypair -keystore $KeystoreFile -alias $KeyAlias -keyalg RSA -keysize 2048 -validity 10000 -storepass $KeyPass -keypass $KeyPass -dname "CN=Review App, OU=Review, O=Review, L=Chengdu, ST=Sichuan, C=CN" 2>&1 | Out-Null
  $rc = $LASTEXITCODE; $ErrorActionPreference = $prevEap
  if ($rc -ne 0) { throw "keytool failed: $rc" }
  Write-Host "generated keystore: $KeystoreFile"
}
if (Test-Path -LiteralPath $OutApk) { Remove-Item -LiteralPath $OutApk -Force }
& "$bt\apksigner.bat" sign --ks $KeystoreFile --ks-pass "pass:$KeyPass" --key-pass "pass:$KeyPass" --ks-key-alias $KeyAlias --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --min-sdk-version 24 --out $OutApk build\aligned.apk
if ($LASTEXITCODE -ne 0) { throw "apksigner failed: $LASTEXITCODE" }
Write-Host 'signed ok'

& "$bt\apksigner.bat" verify --verbose $OutApk
if ($LASTEXITCODE -ne 0) { throw "apksigner verify failed: $LASTEXITCODE" }

Write-Host '--- badging ---'
& "$bt\aapt2.exe" dump badging $OutApk | Select-String -Pattern "^package|sdkVersion|targetSdkVersion|application-label:|application-icon|launchable-activity|uses-permission"
$fi = Get-Item -LiteralPath $OutApk
$sha = (Get-FileHash -LiteralPath $OutApk -Algorithm SHA256).Hash
Write-Host "APK_OUT=$($fi.FullName) SIZE=$($fi.Length) SHA256=$sha"
