# Optional PageForge Native Helper (Phase 5G)

PageForge works completely standalone inside the browser without installing any native host.
This optional Node.js companion helper (`native-host/host.mjs`) demonstrates scoped Chromium Native Messaging with strict allowlisted commands:

- `ping`: Verifies local helper connectivity and Node runtime version.
- `capabilities`: Lists allowed actions and verifies `arbitraryExec: false`.
- `hashFile`: Computes a local SHA-256 checksum for files up to 64 MiB.

No shell commands, `eval`, or arbitrary process spawning are permitted.

## Windows Install (Current User only, no admin required)

```powershell
powershell -ExecutionPolicy Bypass -File .\native-host\install-windows.ps1 -ExtensionId <YOUR_32_CHAR_EXTENSION_ID>
```

## Windows Uninstall

```powershell
powershell -ExecutionPolicy Bypass -File .\native-host\uninstall-windows.ps1
```
