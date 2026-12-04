$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$build = Join-Path $root 'build/windows'
$web = Join-Path $root 'web'
$output = Join-Path $build 'SmeechPlanner-win-x64.exe'
$framework = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319'
$compiler = Join-Path $framework 'csc.exe'
$sdkVersion = '1.0.4370.26'
$sdkHash = '1C0DACAC84B70109B3FD42F90C53A0BA942ABC3A87590D7A4E0CCD86E4A06CF4'
$sdkPackage = Join-Path $build "webview2.$sdkVersion.nupkg"

if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) {
    throw 'The 64-bit .NET Framework compiler is required for this build.'
}
New-Item -ItemType Directory -Path $build -Force | Out-Null
if (-not (Test-Path -LiteralPath $sdkPackage -PathType Leaf)) {
    $sdkUrl = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$sdkVersion/microsoft.web.webview2.$sdkVersion.nupkg"
    Invoke-WebRequest -Uri $sdkUrl -OutFile $sdkPackage -UseBasicParsing
}
if ((Get-FileHash -LiteralPath $sdkPackage -Algorithm SHA256).Hash -ne $sdkHash) {
    throw "The WebView2 SDK checksum does not match. Replace the local package at $sdkPackage before building."
}

$staging = Join-Path $build ('staging-' + [Guid]::NewGuid().ToString('N'))
$content = Join-Path $staging 'bundle'
$sdk = Join-Path $content 'sdk'
$archive = Join-Path $staging 'bundle.zip'
New-Item -ItemType Directory -Path $sdk -Force | Out-Null
Copy-Item -LiteralPath $web -Destination (Join-Path $content 'dist') -Recurse

Add-Type -AssemblyName System.IO.Compression.FileSystem
$sdkFiles = @{
    'lib/net462/Microsoft.Web.WebView2.Core.dll' = 'Microsoft.Web.WebView2.Core.dll'
    'lib/net462/Microsoft.Web.WebView2.WinForms.dll' = 'Microsoft.Web.WebView2.WinForms.dll'
    'runtimes/win-x64/native/WebView2Loader.dll' = 'WebView2Loader.dll'
    'LICENSE.txt' = 'LICENSE.txt'
    'NOTICE.txt' = 'NOTICE.txt'
}
$package = [IO.Compression.ZipFile]::OpenRead($sdkPackage)
try {
    foreach ($source in $sdkFiles.Keys) {
        $entry = $package.GetEntry($source)
        if (-not $entry) { throw "Missing WebView2 SDK file $source" }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $sdk $sdkFiles[$source]))
    }
} finally { $package.Dispose() }

[IO.Compression.ZipFile]::CreateFromDirectory($content, $archive, [IO.Compression.CompressionLevel]::Optimal, $false)
$references = @(
    (Join-Path $framework 'System.Windows.Forms.dll'),
    (Join-Path $framework 'System.Drawing.dll'),
    (Join-Path $framework 'System.IO.Compression.dll'),
    (Join-Path $framework 'System.IO.Compression.FileSystem.dll'),
    (Join-Path $sdk 'Microsoft.Web.WebView2.Core.dll'),
    (Join-Path $sdk 'Microsoft.Web.WebView2.WinForms.dll')
)
$arguments = @('/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/utf8output',
    "/out:$output", "/win32icon:$(Join-Path $PSScriptRoot 'app.ico')", "/win32manifest:$(Join-Path $PSScriptRoot 'app.manifest')",
    "/resource:$archive,Planner.Bundle")
$arguments += $references | ForEach-Object { "/reference:$_" }
$arguments += Join-Path $PSScriptRoot 'Desktop.cs'
& $compiler @arguments
if ($LASTEXITCODE -ne 0) { throw 'The Windows executable did not compile.' }
Get-Item -LiteralPath $output | Select-Object FullName,Length
