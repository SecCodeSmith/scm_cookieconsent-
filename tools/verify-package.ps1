<#
.SYNOPSIS
    Checks a built scm_cookieconsent zip before it is uploaded or released.

.DESCRIPTION
    Fails (exit 1) when the zip does not follow the layout PrestaShop's installer expects or
    contains development-only files:
      - one top-level folder, "scm_cookieconsent/", and nothing outside it
      - entry names use "/" (no backslashes)
      - the main file, LICENSE and the minified scripts are present
      - no tests, tools, openspec, graphify-out, .claude, .github, docs, dist, node_modules,
        build.ps1, CLAUDE.md or source maps
      - $this->version in the packaged main file starts with -ExpectedVersion (a test build may
        append "-<branch>"; a release must match exactly with -Exact)

.EXAMPLE
    ./tools/verify-package.ps1 -Zip dist/scm_cookieconsent-1.9.0.1-main.zip -ExpectedVersion 1.9.0
    ./tools/verify-package.ps1 -Zip scm_cookieconsent-1.9.1.zip -ExpectedVersion 1.9.1 -Exact
#>
param(
    [Parameter(Mandatory = $true)][string]$Zip,
    [string]$ExpectedVersion = '',
    [switch]$Exact
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$Module = 'scm_cookieconsent'
$errors = New-Object System.Collections.Generic.List[string]

$archive = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path $Zip).Path)
try {
    $names = @($archive.Entries | ForEach-Object { $_.FullName })

    if ($names | Where-Object { $_.Contains('\') }) {
        $errors.Add('entry names contain a backslash')
    }
    $outside = @($names | Where-Object { $_ -notmatch "^$Module/" })
    if ($outside.Count -gt 0) {
        $errors.Add("entries outside the single top folder '$Module/': " + (($outside | Select-Object -First 5) -join ', '))
    }

    foreach ($required in @("$Module/$Module.php", "$Module/LICENSE", "$Module/views/js/$Module.min.js", "$Module/views/templates/hook/gcm_bootstrap.tpl")) {
        if ($names -notcontains $required) { $errors.Add("missing $required") }
    }

    $forbidden = '^' + $Module + '/(tests|tools|openspec|graphify-out|\.claude|\.github|\.git|docs|dist|node_modules|test-results|playwright-report)(/|$)'
    $forbiddenFiles = '^' + $Module + '/(build\.ps1|CLAUDE\.md|\.gitignore|\.gitattributes)$|\.map$'
    $leaked = @($names | Where-Object { $_ -match $forbidden -or $_ -match $forbiddenFiles })
    if ($leaked.Count -gt 0) {
        $errors.Add('development files in the package: ' + (($leaked | Select-Object -First 8) -join ', '))
    }

    $main = $archive.GetEntry("$Module/$Module.php")
    if ($main -and $ExpectedVersion) {
        $reader = New-Object System.IO.StreamReader($main.Open())
        try { $text = $reader.ReadToEnd() } finally { $reader.Dispose() }
        $m = [regex]::Match($text, "\`$this->version\s*=\s*'([^']+)'")
        if (-not $m.Success) {
            $errors.Add("no `$this->version in the packaged main file")
        } else {
            $found = $m.Groups[1].Value
            $ok = if ($Exact) { $found -eq $ExpectedVersion } else { $found -eq $ExpectedVersion -or $found.StartsWith("$ExpectedVersion-") }
            if (-not $ok) { $errors.Add("packaged version is '$found', expected '$ExpectedVersion'" + $(if ($Exact) { ' (exact)' } else { '' })) }
            else { Write-Host "Packaged version: $found" }
        }
    }
    Write-Host "Entries: $($names.Count)"
} finally {
    $archive.Dispose()
}

if ($errors.Count -gt 0) {
    $errors | ForEach-Object { Write-Host "::error::$_" }
    exit 1
}
Write-Host "Package layout OK: $Zip"
exit 0
