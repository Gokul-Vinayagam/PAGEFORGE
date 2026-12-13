# Permissions

Compare this table with [the unchanged manifest](../public/manifest.json). A declaration is not an optional host grant.

| Permission                               | Required or optional      | Why and latest request point                                                                                                                                                                                                                          |
| ---------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                                | Required                  | Local settings, trusted session state; no sync                                                                                                                                                                                                        |
| `activeTab`                              | Required                  | Toolbar gesture authorizes panel/link scan and current-tab blocker inspection/zapper                                                                                                                                                                  |
| `scripting`                              | Required                  | Existing page tools plus opt-in, registered isolated cosmetic script                                                                                                                                                                                  |
| `offscreen`                              | Required                  | Dedicated OPFS worker host using `WORKERS`                                                                                                                                                                                                            |
| `downloads`                              | Optional                  | Browser save/fallback or enabling interception; observe/cancel eligible originals, show saved output                                                                                                                                                  |
| `webRequest`                             | Optional                  | Requested for interception method evidence or opt-in media response metadata; no headers/body capture                                                                                                                                                 |
| `contextMenus`                           | Optional                  | Requested when enabling Download with PageForge                                                                                                                                                                                                       |
| `alarms`                                 | Optional                  | Download schedule/retries as before; additionally five-minute blocker pauses for automatic restoration                                                                                                                                                |
| `downloads.open`                         | Optional                  | Requested by Enable file opening; a separate Open file gesture invokes the OS                                                                                                                                                                         |
| `declarativeNetRequest`                  | **Required** (Chrome MV3) | Required by Chrome/Edge MV3 whenever static `declarative_net_request.rule_resources` are declared; starter rulesets stay disabled (`enabled: false`) until Global protection is saved on, without reading request bodies or requiring all-host access |
| `contentSettings`                        | Optional                  | Save enabled popup protection; only native popup settings on explicitly listed hosts                                                                                                                                                                  |
| `tabs`                                   | Optional (`v0.5.0`)       | Requested only on Tab Manager actions (suspend inactive tabs, close duplicates, local session save/restore)                                                                                                                                           |
| `userScripts`                            | Optional (`v0.5.0`)       | Enables strict isolated `USER_SCRIPT` execution for explicitly enabled userscripts; no `eval` or `MAIN` world fallback                                                                                                                                |
| `nativeMessaging`                        | Optional (`v0.5.0`)       | Connects only when user invokes the optional `com.pageforge.helper` local Node helper; zero native files required for core use                                                                                                                        |
| `http://*/*`, `https://*/*` declarations | Optional hosts            | Downloads, list fetches, enabled cosmetic/editor sites, userscripts, and explicitly enabled site modules                                                                                                                                              |

Chrome host grants cover all paths and ports of the scheme/hostname. No host is
granted at install; automatic cosmetic/editor/userscript/module injection occurs only
after explicitly enabling it and granting origin access. The coordinator rechecks grants
and `neverTouch` exclusions before starting queued or page actions. No `cookies`,
`unlimitedStorage`, `debugger`, or blocking `webRequestBlocking` permission is used.

No remote code, `eval()`, external fonts, or analytics ship in the extension.
`@ffmpeg/core` WebAssembly runs locally in a dedicated worker under MV3 CSP
`script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'` with bounded inputs
(`256 MiB` and `1,000` segments max).

Default fetch omits credentials and referrers and rejects redirects. The optional
session-cookie mode uses browser-managed `credentials: include` on the granted
host, subject to SameSite/partition/browser settings. It does not read cookie values
or reconstruct custom Authorization/CSRF headers or POST bodies. For a failed manual
job, Try browser download explicitly requests the browser's own GET flow; that is
not a guarantee that a one-time or POST request can be reconstructed. Native browser
history/security handling remains controlled by Chrome/Edge.
