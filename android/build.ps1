# Builds the signed TechVue Prototyping APK without Gradle or Android Studio.
# Needs a JDK (JAVA_HOME) plus two Android SDK packages: platform 35 and build-tools 35.
#   powershell -ExecutionPolicy Bypass -File android\build.ps1 -Platform <android-35 folder> -BuildTools <build-tools folder>
# Raise -VersionCode for every release, or phones will refuse the update.
param(
  [Parameter(Mandatory)] [string]$Platform,
  [Parameter(Mandatory)] [string]$BuildTools,
  [int]$VersionCode = 1,
  [string]$VersionName = "1.0.0"
)
$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$out = Join-Path $here "build"
$androidJar = Join-Path $Platform "android.jar"
$javaBin = Join-Path $env:JAVA_HOME "bin"

function Invoke-Tool([string]$Exe, [string[]]$Arguments) {
  & $Exe @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$(Split-Path $Exe -Leaf) failed with exit code $LASTEXITCODE" }
}

if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Force "$out\gen", "$out\classes", "$out\dex" | Out-Null

# Signing key. Android only accepts updates signed with the same key, so back up both files.
$keystore = Join-Path $here "release.keystore"
$passFile = Join-Path $here "release.keystore.pass"
if (-not (Test-Path $keystore)) {
  $bytes = New-Object byte[] 24
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  [IO.File]::WriteAllText($passFile, ([BitConverter]::ToString($bytes) -replace '-', ''))
  Invoke-Tool "$javaBin\keytool.exe" @("-genkeypair", "-keystore", $keystore, "-storetype", "PKCS12", "-alias", "techvue",
    "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000", "-dname", "CN=TechVue Prototyping", "-storepass:file", $passFile)
}

Invoke-Tool "$BuildTools\aapt2.exe" @("compile", "--dir", "$here\res", "-o", "$out\res.zip")
Invoke-Tool "$BuildTools\aapt2.exe" @("link", "-I", $androidJar, "--manifest", "$here\AndroidManifest.xml",
  "--java", "$out\gen", "--min-sdk-version", "29", "--target-sdk-version", "34",
  "--version-code", "$VersionCode", "--version-name", $VersionName, "-o", "$out\unsigned.apk", "$out\res.zip")

$sources = @(Get-ChildItem "$here\src", "$out\gen" -Recurse -Filter *.java | ForEach-Object FullName)
Invoke-Tool "$javaBin\javac.exe" (@("-source", "11", "-target", "11", "-nowarn", "-Xlint:-options",
  "-classpath", $androidJar, "-d", "$out\classes") + $sources)

$classes = @(Get-ChildItem "$out\classes" -Recurse -Filter *.class | ForEach-Object FullName)
Invoke-Tool "$javaBin\java.exe" (@("-cp", "$BuildTools\lib\d8.jar", "com.android.tools.r8.D8", "--release",
  "--min-api", "29", "--lib", $androidJar, "--output", "$out\dex") + $classes)

Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::Open("$out\unsigned.apk", "Update")
try { [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, "$out\dex\classes.dex", "classes.dex") } finally { $zip.Dispose() }

$apk = Join-Path $out "TechVue-Prototyping-$VersionName.apk"
Invoke-Tool "$BuildTools\zipalign.exe" @("-f", "4", "$out\unsigned.apk", $apk)
$signer = @("-jar", "$BuildTools\lib\apksigner.jar")
Invoke-Tool "$javaBin\java.exe" ($signer + @("sign", "--ks", $keystore, "--ks-pass", "file:$passFile", $apk))
Invoke-Tool "$javaBin\java.exe" ($signer + @("verify", "--print-certs", $apk))
# The web app offers this copy for download
$downloads = Join-Path (Split-Path $here) "public\downloads"
New-Item -ItemType Directory -Force $downloads | Out-Null
Copy-Item $apk (Join-Path $downloads "TechVue-Prototyping.apk") -Force
Write-Host "Built $apk"
