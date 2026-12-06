# Run locally and build

[简体中文](BUILD.md) · English

## Browser version

Run `node scripts/serve.mjs` from the repository root. The server listens on the loopback address and prints the page URL. Node.js serves the static files, and the browser runs the interface and planner.

## Tests

Run `node --test` from the repository root. The tests cover emblem inventory, duplicate emblems, K/DA star levels, occupied item slots, and boards that require a champion from the shop.

## Windows x64 executable

Use Windows 10 or 11 x64 with PowerShell, the .NET Framework C# compiler, and the system WebView2 Runtime. The first build downloads a pinned WebView2 SDK package from NuGet and verifies its SHA-256 checksum.

```powershell
.\windows\build.ps1
```

The build produces `build/windows/SmeechPlanner-win-x64.exe`. The EXE contains the web assets and WebView2 SDK components. On first run, it extracts resources to the current user's `%LOCALAPPDATA%\SmeechPlanner`, which also holds the match settings.

- `web/` contains the champion and trait data, Collab matching, solver, and interface.
- `test/` contains solver regression tests.
- `windows/` contains the WinForms host, app icon, and build script.
- `scripts/serve.mjs` serves the browser preview.

For instructions and supported game data, see the user guide. [English README](README.en.md)
