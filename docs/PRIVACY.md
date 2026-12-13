# Privacy Policy & Data Handling (`v0.5.0`)

PageForge is built strictly local-first. All extension code, styles, CodeMirror editors,
hashing (`@noble/hashes`), and WebAssembly media remuxing (`@ffmpeg/core`) ship inside
your local extension bundle.

## What PageForge Does Not Collect

- **No telemetry, analytics, crash reporting beacons, or remote config.**
- **No user accounts, API keys, or companion backend servers.**
- **No browsing history logs:** PageForge never stores visited page URLs across sessions
  as telemetry or history.
- **No cookies, auth headers, or form values:** Observational `webRequest` listeners check
  only request method, `Content-Type`, and `Content-Length` metadata in memory; cookie
  values, passwords, tokens, and request/response bodies are never extracted or persisted.

## Where User Data Lives Locally

All user state remains inside your local Chromium profile (zero Chrome Sync uploads):

| Feature                                        | Local Storage                         | Retention                                                                                                                       |
| ---------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Global settings, theme, `neverTouch` domains   | `chrome.storage.local`                | Until changed or extension removed                                                                                              |
| Downloads & segment checkpoints                | IndexedDB + OPFS                      | Private job URLs stay in memory only unless user explicitly checks _Remember URL for restart_; bytes stay in OPFS until removed |
| Blocker rules & lists                          | IndexedDB (`pageforge-blocker-v1`)    | User-configured only; list updates are manual                                                                                   |
| Page Editor CSS tweaks & rules                 | IndexedDB (`pageforge-editor-v1`)     | Per-origin only after user saves/grants access                                                                                  |
| Userscripts & CSS snippets                     | IndexedDB (`pageforge-scripts-v1`)    | Only on explicitly matched & trusted origins                                                                                    |
| Detected media URLs (when Media Monitor is ON) | `chrome.storage.session`              | Cleared on browser restart or user Clear                                                                                        |
| Tab sessions & per-site video speed/UA rules   | IndexedDB (`pageforge-powertools-v1`) | Local until user deletes                                                                                                        |

## Permissions & Network Requests

At installation, PageForge requests only `storage`, `activeTab`, `scripting`, `offscreen`,
and `declarativeNetRequest` (required by Chrome/Edge MV3 for disabled-by-default static
starter rulesets). Host permissions (`http://*/*`, `https://*/*`) and optional APIs
(`downloads`, `contextMenus`, `alarms`, `downloads.open`, `webRequest`,
`contentSettings`, `tabs`, `userScripts`, `nativeMessaging`) remain ungranted until you
explicitly enable features that require them.

Outbound network requests occur **only** to URLs you explicitly choose to download,
stream-inspect/remux, fetch as a filter list, or navigate to normally in your browser.
