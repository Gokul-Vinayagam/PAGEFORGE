# Architecture and persistence

![Local architecture](assets/architecture.svg)

```mermaid
flowchart TD
  UI["Visible manager / toolbar"] -->|"Gestures + commands"| SW["Service-worker broker"]
  Events["Download events / alarms"] --> SW
  SW -->|"Queue + handoff identifiers"| DB["IndexedDB"]
  SW -->|"Validated commands"| Host["Offscreen host"]
  Host --> Engine["Dedicated transfer worker"]
  Engine -->|"Range streams"| URL["Chosen download URL"]
  Engine -->|"Positional writes + flush"| OPFS["OPFS staging"]
  Engine -->|"Checkpoints"| DB
  Host -->|"State-transition wakeups"| SW
  Host -->|"Progress BroadcastChannel"| UI
  UI -->|"Gesture + streamed copy"| Output["Chosen output folder"]
```

The dedicated worker is required for `FileSystemSyncAccessHandle` positional OPFS
writes. Its offscreen host uses the `WORKERS` reason so closing the manager does
not itself stop transfers. A Web Lock excludes duplicate engines. The service
worker can sleep: queue entries, attempts, retry deadlines and handoff IDs are
persisted; completion/failure state transitions wake it. Progress uses BroadcastChannel,
not a keepalive heartbeat. `chrome.alarms` handles retry and schedule wakeups.

Checkpoints snapshot progress, flush bytes, then commit IndexedDB. Uncommitted
bytes may be downloaded again. Resume validates strong ETag/Last-Modified, size,
Range support and staging size; changed/evicted/unverifiable data restarts. Hashing
uses bundled `@noble/hashes` in an ordered disk pass with bounded buffers. Neither
the worker nor offscreen document is immortal.

| Data                                                                           | Storage and lifetime                                                     |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Preferences, optional feature toggles, schedule timestamps                     | `chrome.storage.local`                                                   |
| Queue states, attempts/deadlines, download/segment records, browser output IDs | IndexedDB                                                                |
| Download bytes                                                                 | OPFS until explicit cancellation/removal                                 |
| Full URL for a new default/session-only job                                    | Live worker memory; only its origin is stored in the job record          |
| Pending context-menu URL / grabbed resource list                               | Trusted `chrome.storage.session`, memory-only; consumed by the manager   |
| Interception request-method evidence                                           | Bounded service-worker memory, up to 512 entries with 60-second validity |
| Explicitly remembered public URL                                               | IndexedDB, only after the user confirms it contains no tokens/secrets    |
| Cookies/auth headers/request bodies                                            | Never extracted, logged, or stored by PageForge                          |

Session-only records retain file/segment metadata and staging but redact the full
URL and response validators before persistence. After worker loss, Resume is disabled
for these records; remove and add the URL again. Cookie-assisted requests must be
session-only and never auto-resume after restart. A completed private file can still
be exported. Filenames, byte counts and hashes remain local metadata, not encrypted
by PageForge. Existing Phase 2 records retain their earlier URL-storage behavior;
remove any old record containing a sensitive URL. Do not mark secret URLs durable.

| Path                                               | Responsibility                                                                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `src/downloads/`                                   | Probe/segments/flow control, OPFS/IDB, hashing and export                                                                 |
| `src/integration/`                                 | Handoff decisions, method evidence, queue, schedules, batch/link filtering                                                |
| `src/blocker/`                                     | Bounded ABP parser/compiler/worker, DNR quotas and Shadow DOM Element Zapper                                              |
| `src/editor/`, `src/userscripts/`, `src/oneclick/` | Visual Page Editor, CodeMirror CSS/JS diagnostics, `USER_SCRIPT` runner, One-Click tools                                  |
| `src/media/`, `src/modules/`, `src/powertools/`    | Observational monitor, HLS/DASH + FFmpeg WASM remux, opt-in site adapters, video/screenshots/PDF/tabs/URL/command palette |
| `src/background/`, `src/offscreen/`, `src/ui/`     | Service-worker routing, permissions/host guards, OPFS worker host, React workspace UI                                     |
| `native-host/`                                     | Optional allowlisted Node Native Messaging helper and HKCU Windows installer                                              |
| `tests/`                                           | Unit, integration, Chromium worker/OPFS/DOM fixtures and full MV3 E2E suites                                              |

### Blocker architecture

`src/blocker/` contains the bounded parser, compiler, policy, separate IndexedDB store,
worker and page controller. `src/background/blocker*.ts` serializes authorized changes
and restores persisted rules after worker wakes. It does not create or depend on the
download offscreen document. The acceptance audit fixes completion visibility in the engine and expired-stop ordering in queue startup; OPFS and transfer algorithms remain intact.

Static rules are compiled from the original starter lists at build time. Their existing MIT notice is preserved; the repository-wide proprietary notice does not replace it.
Custom/list rules use dynamic DNR updates; temporary exceptions use session DNR rules
and existing optional alarms. Quota errors leave prior rules in place. Cross-class
updates cannot be one Chrome transaction: static blocks are disabled while exceptions
are installed, and failures attempt rollback. A crash can briefly under-block until
reconciliation; no uninterrupted atomic swap is promised.

Blocker configuration/list text is in a separate `pageforge-blocker-v1` IndexedDB;
a small enabled/version timestamp signal uses `chrome.storage.local`. Temporary pauses
and requested diagnostics use trusted `chrome.storage.session`. Reset never touches
queue records, downloads, OPFS files or exported files; existing grants are retained.

Cosmetics use one isolated controller/MutationObserver, 100 ms coalescing, scoped
subtree queries and work budgets. There is no DOM text, password or form-value reading.
A once-per-second in-page URL comparison catches SPA navigation without patching
history APIs; only configuration messages leave the page, not the compared URL.
Hiding is reversible, form/main-content containers are guarded, and consent/overlay
cleanup is separately opt-in. These guards cannot prove arbitrary websites will work.

## Further boundaries

See [security architecture](SECURITY-ARCHITECTURE.md), [permissions](PERMISSIONS.md), [privacy](PRIVACY.md), and [media licensing](FFMPEG-LICENSING.md).
