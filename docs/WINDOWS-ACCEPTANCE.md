# Windows: Chrome and Edge acceptance

Both Phase 3 and Phase 4 are **PENDING**. This guide is prepared, not executed on
Windows here. Use [the 47-case tracker](FINAL-BROWSER-ACCEPTANCE.md). Phase 5 is not
authorized. Never use a signed-in or normal browser profile for these tests.

## 1. Build and automate, before starting manual servers

Open PowerShell in the extracted **project directory** containing package.json.
Use Node **24 LTS**, npm and Git. These commands require developer dependency/browser
downloads; those are not installed-extension background traffic.

```powershell
$Project = (Get-Location).Path
if (-not (Test-Path .\package.json)) { throw 'Open the PageForge project directory first.' }
if ((node -p "process.versions.node.split('.')[0]") -ne '24') { throw 'Select Node 24 LTS first.' }
node --version
npm --version
git status --short
git log -1 --oneline
$Run = Join-Path $env:LOCALAPPDATA ('PageForgeAcceptance\' + [guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $Run -ErrorAction Stop | Out-Null
$Evidence = New-Item -ItemType Directory -Path (Join-Path $Run 'evidence')
$Project | Set-Content (Join-Path $Run 'project-path.txt')
$Run  # Record this path: reuse it when reopening a terminal or browser.
# Preserve previous generated results before the scripts create their default outputs.
foreach ($name in @('artifacts', 'test-results', 'playwright-report')) {
  if (Test-Path $name) { Copy-Item $name (Join-Path $Evidence "previous-$name") -Recurse }
}
function Invoke-PageForgeCheck([string]$Name, [scriptblock]$Command) {
  & $Command 2>&1 | Tee-Object -FilePath (Join-Path $Evidence "$Name.log")
  $ExitCode = $LASTEXITCODE
  # Each Playwright suite replaces default output directories: keep each run separately.
  if ($Name -in @('engine-browser', 'preview', 'extension-e2e')) {
    foreach ($nameOut in @('test-results', 'playwright-report')) {
      if (Test-Path $nameOut) { Copy-Item $nameOut (Join-Path $Evidence "$Name-$nameOut") -Recurse }
    }
  }
  if ($ExitCode -ne 0) { throw "$Name exited $ExitCode; retain the log and investigate." }
}
Invoke-PageForgeCheck 'npm-ci' { npm ci }
Invoke-PageForgeCheck 'check' { npm run check }
# Install full Playwright Chromium; explicitly select its chrome.exe, not headless-shell.
Invoke-PageForgeCheck 'install-chromium' { npx playwright install chromium }
$env:PAGEFORGE_CHROMIUM_PATH = (node --input-type=module -e "import { chromium } from 'playwright'; console.log(chromium.executablePath())").Trim()
if (-not (Test-Path $env:PAGEFORGE_CHROMIUM_PATH)) { throw 'Full Chromium executable missing.' }
$env:PAGEFORGE_CHROMIUM_PATH | Set-Content (Join-Path $Evidence 'automated-browser.txt')
Invoke-PageForgeCheck 'engine-browser' { npm run test:engine-browser }
Invoke-PageForgeCheck 'memory' { npm run test:memory }
Invoke-PageForgeCheck 'preview' { npm run test:preview }
Invoke-PageForgeCheck 'extension-e2e' { npm run test:e2e }
Invoke-PageForgeCheck 'package' { npm run package }
foreach ($name in @('artifacts', 'test-results', 'playwright-report')) {
  if (Test-Path $name) { Copy-Item $name (Join-Path $Evidence "current-$name") -Recurse }
}
Remove-Item Env:PAGEFORGE_CHROMIUM_PATH
```

Run suites **sequentially**. Stop your own manual fixture terminals with Ctrl+C
before automated suites; never stop a port owner you do not recognize. If a command
fails, keep its log/results and mark that run FAIL or BLOCKED with the actual error.
Do not proceed as though it passed. A later retry needs a new evidence name/directory.
No test runner result can fill a manual Chrome/Edge PASS field. Packaged E2E uses a
disposable copy with fixture/API grants; actual permission prompts require manual tests.

## 2. Start only the two manual servers

In terminal A, from the project directory:

```powershell
npm run fixtures:range
```

In terminal B, from the same project directory:

```powershell
npm run dev -- --port 5175 --strictPort
```

Keep these terminals open. The Range server owns 4180; Vite owns 5175. The automated
engine suite starts its own servers and must not run now. Do not change ports silently.
Check `http://127.0.0.1:4180/health` and
`http://127.0.0.1:5175/tests/fixtures/blocker-manual.html` in the disposable browser.
A requested fixture restart means Ctrl+C in **terminal A only**, then the same command.
It resets in-memory one-time-file, ETag and request-stat state. Test one browser at a
time so its observations and cookies do not mix with another run.

## 3. Launch separate installed browsers

In the original PowerShell session (or restore `$Project` and `$Run` to the exact
recorded paths; do not generate a new Run when testing restart recovery):

```powershell
$Chrome = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
$Edge = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $Chrome -or -not $Edge) { throw 'Record the missing browser as BLOCKED; set its verified install path before testing it.' }
$ChromeProfile = Join-Path $Run 'chrome-profile'
$EdgeProfile = Join-Path $Run 'edge-profile'
$Dist = Join-Path $Project 'dist'
(Get-Item $Chrome).VersionInfo.ProductVersion
(Get-Item $Edge).VersionInfo.ProductVersion
Start-Process -FilePath $Chrome -ArgumentList @("--user-data-dir=`"$ChromeProfile`"", '--no-first-run', '--no-default-browser-check', 'chrome://version')
# Run Edge after completing/stopping the Chrome test session:
# Start-Process -FilePath $Edge -ArgumentList @("--user-data-dir=`"$EdgeProfile`"", '--no-first-run', '--no-default-browser-check', 'edge://version')
```

On the version page, verify **Profile Path is beneath the exact test profile above**.
If it is not, stop testing in that window. Record browser version, OS version and
extension version/commit in the tracker header; redact your Windows username from
screenshots. Do not sign in, import browser data, or choose a normal profile directory.
Set this test profile's Downloads location to a new folder below `$Run` and enable
“Ask where to save each file.” Use a separate empty folder below `$Run` for folder
exports. Do not open generated ZIP/program/media data in external applications.

1. In that verified Chrome window open `chrome://extensions` (Edge: `edge://extensions`).
2. Enable Developer mode, Load unpacked, select `$Dist`. Confirm PageForge 0.4.0.
3. Pin PageForge. Use its **toolbar icon** for activeTab, Grab all links and Zapper.
   Loading popup.html in a normal tab does not grant activeTab.
4. Open Downloads, Settings and Blocker through PageForge. Keep the browser's own
   `chrome://downloads` / `edge://downloads` page available to inspect originals.
5. Copy the tracker to `$Run` and enter results there. Do P3-01–24 then P4-01–23;
   follow each case's preconditions, remove its test rules/exclusions afterward.
6. For a case requiring a **fresh permission prompt**, use a second disposable
   profile path, e.g. `$Run\chrome-permissions-02`, launched with the same command.
   Reset blocker does **not** revoke host/API grants. Granting 127.0.0.1 for downloads
   also grants that scheme/hostname across ports; it is not a fresh cosmetic prompt.
7. To reload PageForge, use Reload on this profile's extension card, then reload
   its manager/dashboard/fixture tabs. Keep existing OPFS data for recovery cases.

## 4. Restart, crash and service-worker tests safely

For a graceful restart, close **only** windows belonging to the disposable user-data
directory. Use this read-only check; it prints only PIDs whose command line contains
that exact test directory, never other browser command lines:

```powershell
# Select the browser/profile under test. For Edge use $EdgeProfile and $Edge.
$ProfileUnderTest = $ChromeProfile
$ExecutableUnderTest = $Chrome
$TestProcesses = @(Get-CimInstance Win32_Process | Where-Object {
  $_.ExecutablePath -eq $ExecutableUnderTest -and
  $_.CommandLine -and $_.CommandLine.Contains($ProfileUnderTest)
})
$TestProcesses | Select-Object ProcessId, ParentProcessId, Name
```

If the test browser stays alive, the full-restart case has not run. Do not change
machine-wide startup settings or use `taskkill /IM`, `Stop-Process -Name`, or any
command affecting all Chrome/Edge processes. Relaunch with the **same** executable
and user-data-dir only after confirming that test instance exited.

For P3-12's **abrupt crash** subcase, after saving all other test evidence, identify
the test browser process using the filtered output and Task Manager. Only if the
PID and disposable directory are unambiguous, run `Stop-Process -Id <VERIFIED-TEST-PID> -Force`.
Never substitute a guessed PID or a process name. If you cannot establish ownership
or remaining child processes, mark that subcase BLOCKED and perform the extension
reload subcase separately. A graceful exit is not evidence of crash recovery.

For worker sleep, close its DevTools inspector (it keeps the worker alive), wait at
least 45 seconds, inspect whether the extension card reports it inactive, then invoke
the toolbar. If it never became inactive, record the sleep subcase NOT TESTED.

## 5. Evidence, diagnostics and reporting

Keep screenshots cropped to fixture tabs and test extension UI. Copy short errors
rather than full HAR/profile dumps. Do not export normal browsing history, cookies,
headers, form/password values, private URL queries or signed downloads. These tests
use generated loopback data and `fixture-secret` only.

Open service-worker DevTools through **this profile's PageForge extension card**.
Safe diagnostic reads (API grants may be absent; record the error rather than regranting
without a test step):

```javascript
await chrome.permissions.getAll();
await chrome.alarms.getAll();
await chrome.declarativeNetRequest.getEnabledRulesets();
await chrome.declarativeNetRequest.getDynamicRules();
await chrome.declarativeNetRequest.getSessionRules();
await chrome.scripting.getRegisteredContentScripts();
```

For handoff evidence, inspect only fixture records and non-URL fields:

```javascript
(await chrome.downloads.search({}))
  .filter((d) => d.finalUrl.startsWith('http://127.0.0.1:4180/'))
  .map((d) => ({
    id: d.id,
    state: d.state,
    received: d.bytesReceived,
    total: d.totalBytes,
    error: d.error,
  }));
```

Manager DevTools → Application → IndexedDB → pageforge-downloads-v1 → jobs shows
checkpoint records. Inspect only generated fixture jobs. The manager console can
access OPFS; a case's single-file deletion is **only** for the specified paused test
job. Never clear an entire profile/storage directory for recovery tests.

Check the large exported fixture from PowerShell, choosing its exact test path:

```powershell
Get-FileHash -LiteralPath 'C:\REPLACE-WITH-TEST-EXPORT\fixture-file' -Algorithm SHA256
```

Expected 500 MiB version-1 hash:
`2367ed532df33721ba8894ba5f5e85ffd59bb2bd0fb261d95558d30afefc4fa5`.

For each failure send: case ID, Chrome/Edge version, Windows version, commit,
preconditions/grants, exact generated fixture URL, expected vs actual behavior,
status, sanitized error, and screenshot/log filename. Include which substeps did
not run. For P3-16 explicitly state whether a successful takeover occurred or only
the browser-wins fallback. Keep both phase gates pending until both complete sets
and outstanding real-extension checks pass. No need to send profile directories.
