import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { zipSync } from 'fflate';

const ROOT = resolve('.');
const DIST_DIR = resolve('dist');
const PKG = JSON.parse(await readFile(resolve('package.json'), 'utf8'));
const VERSION = PKG.version;
const RELEASE_DIR = resolve('release', `v${VERSION}`);
const STORE_DIR = resolve(RELEASE_DIR, 'store-submission');

function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function stripFfmpegNotices(rawText) {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let skippingGplBlock = false;
  for (const line of lines) {
    if (line.startsWith('--- @ffmpeg/core ')) {
      skippingGplBlock = true;
      continue;
    }
    if (skippingGplBlock && line.startsWith('--- ')) {
      skippingGplBlock = false;
    }
    if (skippingGplBlock) continue;
    if (line.startsWith('Distributing artifacts containing @ffmpeg/core WASM')) {
      out.push(
        'This store-safe build omits @ffmpeg/core WASM; local FFmpeg container remuxing is disabled.',
      );
      continue;
    }
    out.push(line);
  }
  const result = out.join('\n').trimEnd() + '\n';
  if (/GNU GENERAL PUBLIC LICENSE|--- @ffmpeg\/core /i.test(result)) {
    throw new Error('Store THIRD-PARTY-NOTICES cleanup failed: GPL block still present.');
  }
  return result;
}

async function collectFiles(dir, { excludeDirs = [] } = {}) {
  const files = {};
  async function walk(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const fullPath = join(current, entry.name);
      const rel = relative(dir, fullPath).replaceAll('\\', '/');
      if (entry.isDirectory()) {
        if (excludeDirs.includes(entry.name) || excludeDirs.includes(rel)) continue;
        await walk(fullPath);
      } else {
        files[rel] = new Uint8Array(await readFile(fullPath));
      }
    }
  }
  await walk(dir);
  return files;
}

function buildStoreManifest(baseManifest, targetBrowser) {
  const manifest = JSON.parse(JSON.stringify(baseManifest));
  manifest.content_security_policy = {
    extension_pages:
      "script-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'self' http: https:",
  };
  if (targetBrowser === 'edge') {
    manifest.commands = {
      ...manifest.commands,
      'command-palette': {
        suggested_key: { default: 'Alt+Shift+K' },
        description:
          manifest.commands?.['command-palette']?.description ?? 'Open PageForge command palette',
      },
    };
  }
  return JSON.stringify(manifest, null, 2) + '\n';
}

function buildStoreBundle(distFiles, targetBrowser) {
  const encoder = new TextEncoder();
  const bundle = {};
  for (const [rel, data] of Object.entries(distFiles)) {
    bundle[rel] = data;
  }
  const baseManifest = JSON.parse(new TextDecoder().decode(bundle['manifest.json']));
  bundle['manifest.json'] = encoder.encode(buildStoreManifest(baseManifest, targetBrowser));
  bundle['ffmpeg-status.json'] = encoder.encode(JSON.stringify({ bundled: false }, null, 2) + '\n');

  const rawNotices = new TextDecoder().decode(bundle['THIRD-PARTY-NOTICES.txt']);
  const cleanNotices = encoder.encode(stripFfmpegNotices(rawNotices));
  bundle['THIRD-PARTY-NOTICES.txt'] = cleanNotices;
  bundle['THIRD_PARTY_NOTICES.txt'] = cleanNotices;

  for (const key of Object.keys(bundle)) {
    if (key.startsWith('ffmpeg/') || key.startsWith('_metadata/')) {
      throw new Error(`Forbidden entry "${key}" leaked into ${targetBrowser} store package.`);
    }
  }
  return { zipBytes: zipSync(bundle, { level: 9 }), noticesText: cleanNotices };
}

function safeGit(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

const commit = safeGit(['rev-parse', 'HEAD']) || 'unknown';
const dirty = safeGit(['status', '--short']).length > 0;

await mkdir(resolve('artifacts'), { recursive: true });
const fullFiles = await collectFiles(DIST_DIR, { excludeDirs: ['_metadata'] });
const fullZipBytes = zipSync(fullFiles, { level: 6 });
await writeFile(resolve('artifacts/pageforge-extension.zip'), fullZipBytes);

const artifactSums = [`${sha256Hex(fullZipBytes)}  pageforge-extension.zip`];
if (commit !== 'unknown') {
  execFileSync('git', ['archive', '--format=zip', '-o', 'artifacts/pageforge-source.zip', 'HEAD'], {
    cwd: ROOT,
    stdio: 'pipe',
  });
  const sourceBytes = new Uint8Array(await readFile(resolve('artifacts/pageforge-source.zip')));
  artifactSums.push(`${sha256Hex(sourceBytes)}  pageforge-source.zip`);
}
await writeFile(resolve('artifacts/SHA256SUMS.txt'), artifactSums.sort().join('\n') + '\n');

await rm(RELEASE_DIR, { recursive: true, force: true });
await mkdir(STORE_DIR, { recursive: true });
await mkdir(resolve(STORE_DIR, 'screenshots'), { recursive: true });

const storeFiles = await collectFiles(DIST_DIR, { excludeDirs: ['_metadata', 'ffmpeg'] });
const chromeBuild = buildStoreBundle(storeFiles, 'chrome');
const edgeBuild = buildStoreBundle(storeFiles, 'edge');

const chromeZipName = `pageforge-chrome-v${VERSION}.zip`;
const edgeZipName = `pageforge-edge-v${VERSION}.zip`;
await writeFile(resolve(RELEASE_DIR, chromeZipName), chromeBuild.zipBytes);
await writeFile(resolve(RELEASE_DIR, edgeZipName), edgeBuild.zipBytes);
await writeFile(resolve(RELEASE_DIR, 'THIRD-PARTY-NOTICES.txt'), chromeBuild.noticesText);

await copyFile(resolve('docs/INSTALL-ORDINARY-USERS.md'), resolve(RELEASE_DIR, 'INSTALL.md'));
await copyFile(resolve('docs/PRIVACY.md'), resolve(RELEASE_DIR, 'PRIVACY.md'));
await copyFile(resolve('docs/RELEASE-NOTES-v0.5.0.md'), resolve(RELEASE_DIR, 'CHANGELOG.md'));
await copyFile(
  resolve('docs/DISTRIBUTOR-COMPLIANCE.md'),
  resolve(RELEASE_DIR, 'LICENSING-AND-COMPLIANCE.md'),
);

await copyFile(
  resolve('docs/store-submission/chrome-web-store-listing.md'),
  resolve(STORE_DIR, 'chrome-web-store-listing.md'),
);
await copyFile(
  resolve('docs/store-submission/edge-addons-listing.md'),
  resolve(STORE_DIR, 'edge-addons-listing.md'),
);
await copyFile(resolve('public/icons/128.png'), resolve(STORE_DIR, 'icon-128.png'));

try {
  const shotDir = resolve('docs/store-submission/screenshots');
  const entries = await readdir(shotDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isFile() && entry.name.endsWith('.png')) {
      await copyFile(join(shotDir, entry.name), join(STORE_DIR, 'screenshots', entry.name));
    }
  }
} catch {
  // Store screenshots may be captured in a subsequent verification step before refreshing checksums.
}

const versionInfo = {
  name: 'PageForge',
  version: VERSION,
  minimumBrowserVersion: '120',
  gitCommit: commit,
  gitWorkingTreeClean: !dirty,
  builtAtIso: new Date().toISOString(),
  packages: {
    chromeStoreSafe: {
      file: chromeZipName,
      bytes: chromeBuild.zipBytes.byteLength,
      sha256: sha256Hex(chromeBuild.zipBytes),
      includesFfmpegWasm: false,
      suggestedCommandKey: 'Ctrl+Shift+K',
    },
    edgeStoreSafe: {
      file: edgeZipName,
      bytes: edgeBuild.zipBytes.byteLength,
      sha256: sha256Hex(edgeBuild.zipBytes),
      includesFfmpegWasm: false,
      suggestedCommandKey: 'Alt+Shift+K',
    },
  },
  excludedRestrictedComponents: [
    '@ffmpeg/core@0.12.10 (GNU GPL v2.0+ with --enable-gpl, libx264, libx265) — omitted from public store/release packages; build artifacts/pageforge-extension.zip locally via npm run package if local WASM remuxing is needed.',
  ],
};
await writeFile(resolve(RELEASE_DIR, 'VERSION.json'), JSON.stringify(versionInfo, null, 2) + '\n');
await writeFile(
  resolve(RELEASE_DIR, 'VERSION.txt'),
  [
    `PageForge v${VERSION}`,
    `Git commit: ${commit}`,
    `Minimum Chromium MV3: ${versionInfo.minimumBrowserVersion}`,
    `Chrome Store ZIP: ${chromeZipName} (${chromeBuild.zipBytes.byteLength} bytes)`,
    `Edge Add-ons ZIP: ${edgeZipName} (${edgeBuild.zipBytes.byteLength} bytes)`,
    `Public FFmpeg WASM included: NO (GPL-free store package)`,
    `Built UTC: ${versionInfo.builtAtIso}`,
  ].join('\n') + '\n',
);

const allReleaseFiles = await collectFiles(RELEASE_DIR);
const sumLines = Object.keys(allReleaseFiles)
  .filter((k) => k !== 'SHA256SUMS.txt')
  .sort()
  .map((rel) => `${sha256Hex(allReleaseFiles[rel])}  ${rel}`);
await writeFile(resolve(RELEASE_DIR, 'SHA256SUMS.txt'), sumLines.join('\n') + '\n');

console.log(`Built release/v${VERSION}/:`);
console.log(`  ${chromeZipName}: ${chromeBuild.zipBytes.byteLength} bytes`);
console.log(`  ${edgeZipName}: ${edgeBuild.zipBytes.byteLength} bytes`);
console.log(`  SHA256SUMS.txt: ${sumLines.length} entries`);
