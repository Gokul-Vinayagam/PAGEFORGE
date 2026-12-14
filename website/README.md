# PageForge Download Website (`https://pageforge-extension.web.app`)

Static zero-telemetry download page hosted on Firebase Hosting (`projectId: pageforge-289e8`, site `pageforge-extension`).

## Structure

- `public/index.html` — self-contained static site with strict inline SHA-256 CSP (`connect-src 'none'`, zero external trackers/requests)
- `firebase.json` — enforces security headers plus `Content-Type: application/zip` and `Content-Disposition: attachment` for `/downloads/**/*.zip`
- `.firebaserc` — maps target `pageforge` to Firebase Hosting site `pageforge-extension`

## Deploying updates

Copy the verified packages from `../downloads/` (or `../release/v0.5.0/`) into `public/downloads/` before deploying so both ZIPs are served with `attachment` headers:

```powershell
mkdir -Force public\downloads | Out-Null
Copy-Item -Force ..\downloads\pageforge-chrome-v0.5.0.zip public\downloads\pageforge-chrome-v0.5.0.zip
Copy-Item -Force ..\downloads\pageforge-edge-v0.5.0.zip public\downloads\pageforge-edge-v0.5.0.zip
firebase deploy --only hosting:pageforge --project pageforge-289e8 --non-interactive
```
