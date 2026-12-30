import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const DIST_DIR = join(ROOT, 'dist');
const ZIP_PATH = join(ROOT, 'dist.zip');

const MAX_INITIAL_BUNDLE_BYTES = 15 * 1024 * 1024; // 15 MiB
const MAX_TOTAL_BUNDLE_BYTES = 250 * 1024 * 1024; // 250 MiB
const MAX_SINGLE_FILE_BYTES = 30 * 1024 * 1024; // 30 MiB

const EXPECTED_YT_SDK_URL = 'https://www.youtube.com/game_api/v1';

// Harmless XML/DOM namespace URIs embedded by Three.js / browser polyfills (not network fetches)
const ALLOWED_XML_NAMESPACE_URLS = new Set([
  'http://www.w3.org/1999/xhtml',
  'http://www.w3.org/2000/svg',
  'http://www.w3.org/1998/Math/MathML'
]);

const failures = [];
const info = [];

function fail(msg) {
  failures.push(msg);
}

function collectFiles(dir, list = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      collectFiles(full, list);
    } else {
      list.push(full);
    }
  }
  return list;
}

/**
 * Pure-Node ZIP central directory parser to validate top-level layout,
 * zero .map entries, and file sizes inside dist.zip.
 */
function parseZipEntries(zipPath) {
  const buf = readFileSync(zipPath);
  const entries = [];

  // Find End of Central Directory (EOCD) signature 0x06054b50 from end
  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('dist.zip is missing End of Central Directory record');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  let pos = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error(`Invalid central directory header at offset ${pos}`);
    }
    const compressedSize = buf.readUInt32LE(pos + 20);
    const uncompressedSize = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');

    // Sanity check local file header magic
    if (localHeaderOffset + 30 > buf.length || buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error(`Invalid local file header for "${name}" at offset ${localHeaderOffset}`);
    }

    entries.push({ name, compressedSize, uncompressedSize });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function formatMiB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(3)} MiB (${bytes} B)`;
}

function formatKiB(bytes) {
  return `${(bytes / 1024).toFixed(2)} KiB (${bytes} B)`;
}

// 1. Check dist/ and dist.zip existence
if (!existsSync(DIST_DIR)) {
  fail('dist/ directory does not exist. Run `npm run build` first.');
}
const indexHtmlPath = join(DIST_DIR, 'index.html');
if (!existsSync(indexHtmlPath)) {
  fail('dist/index.html does not exist at root of dist/.');
}
if (!existsSync(ZIP_PATH)) {
  fail('dist.zip does not exist. Run `npm run build` first.');
}

// 2. Inspect dist/ files, sizes, .map files, paths, and external URLs
let distFiles = [];
let totalDistBytes = 0;
let initialBundleBytes = 0;

if (existsSync(DIST_DIR)) {
  distFiles = collectFiles(DIST_DIR);
  for (const file of distFiles) {
    const rel = relative(DIST_DIR, file).replace(/\\/g, '/');
    const size = statSync(file).size;
    totalDistBytes += size;

    if (rel.endsWith('.map')) {
      fail(`Source map file forbidden in dist/: ${rel}`);
    }
    if (size >= MAX_SINGLE_FILE_BYTES) {
      fail(`File exceeds 30 MiB single-file limit: ${rel} is ${formatMiB(size)}`);
    }
  }

  if (totalDistBytes >= MAX_TOTAL_BUNDLE_BYTES) {
    fail(`Total dist/ size ${formatMiB(totalDistBytes)} exceeds 250 MiB limit`);
  }
}

// 3. Parse and validate dist/index.html
if (existsSync(indexHtmlPath)) {
  const html = readFileSync(indexHtmlPath, 'utf8');
  initialBundleBytes += Buffer.byteLength(html, 'utf8');

  const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  if (!headMatch) {
    fail('dist/index.html is missing a <head> section.');
  } else {
    const headContent = headMatch[1];
    const scriptTags = [...headContent.matchAll(/<script\b([^>]*)>/gi)];
    if (scriptTags.length === 0) {
      fail('dist/index.html <head> contains no <script> tags.');
    } else {
      const firstScriptAttrs = scriptTags[0][1];
      const srcMatch = firstScriptAttrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
      if (!srcMatch || srcMatch[1] !== EXPECTED_YT_SDK_URL) {
        fail(
          `First <script> in <head> must have src="${EXPECTED_YT_SDK_URL}", found: <script ${firstScriptAttrs.trim()}>`
        );
      } else {
        info.push(`First <script> in <head> verified: ${EXPECTED_YT_SDK_URL}`);
      }
    }
  }

  // Check initial bundle assets referenced in index.html
  const assetRefs = [
    ...html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)
  ].map((m) => m[1]);

  for (const ref of assetRefs) {
    if (ref === EXPECTED_YT_SDK_URL) continue;

    if (/^https?:\/\//i.test(ref) || ref.startsWith('//')) {
      fail(`External URL forbidden in dist/index.html attribute: ${ref}`);
      continue;
    }

    if (ref.startsWith('/')) {
      fail(`Root-absolute path forbidden in dist/index.html: ${ref}`);
      continue;
    }

    const cleanRef = ref.replace(/^\.\//, '').split(/[?#]/)[0];
    const targetPath = join(DIST_DIR, cleanRef);
    if (!existsSync(targetPath)) {
      fail(`Referenced asset in dist/index.html does not exist: ${ref}`);
    } else {
      initialBundleBytes += statSync(targetPath).size;
    }
  }

  if (initialBundleBytes >= MAX_INITIAL_BUNDLE_BYTES) {
    fail(`Initial bundle size ${formatMiB(initialBundleBytes)} exceeds 15 MiB limit`);
  }
}

// 4. Scan dist/index.html and all dist/assets/* text files (.js, .css, .html, .svg)
for (const file of distFiles) {
  const rel = relative(DIST_DIR, file).replace(/\\/g, '/');
  const ext = extname(file).toLowerCase();
  if (!['.html', '.js', '.mjs', '.css', '.svg'].includes(ext)) continue;

  const content = readFileSync(file, 'utf8');

  // Scan for root-absolute asset paths like "/assets/, '/assets/, "/src/, '/static/, or src="/..."
  const rootAbsMatches = [
    ...content.matchAll(/(['"`])\/(assets|src|static|public|node_modules|favicon[^'"`]*)\b[^'"`]*\1/g)
  ];
  for (const m of rootAbsMatches) {
    fail(`Root-absolute asset path found in ${rel}: ${m[0]}`);
  }

  if (ext === '.html' || ext === '.css') {
    const htmlCssRootRefs = [
      ...content.matchAll(/(?:src|href|url)\s*(?:=|\()\s*['"]?\/(?!\/)[^)'"\s>]+/gi)
    ];
    for (const m of htmlCssRootRefs) {
      fail(`Root-absolute reference found in ${rel}: ${m[0]}`);
    }
  }

  // Scan for http:// or https:// URLs
  const urlMatches = [
    ...content.matchAll(/https?:\/\/[A-Za-z0-9._~:/?#[\]@!$&'*+,;=%-]+/g)
  ].map((m) => m[0]);

  for (const url of new Set(urlMatches)) {
    if (url === EXPECTED_YT_SDK_URL && rel === 'index.html') {
      continue;
    }
    if (ALLOWED_XML_NAMESPACE_URLS.has(url)) {
      continue;
    }
    fail(`Unexpected external http(s) URL in ${rel}: ${url}`);
  }
}

// 5. Inspect dist.zip contents
let zipSizeBytes = 0;
if (existsSync(ZIP_PATH)) {
  zipSizeBytes = statSync(ZIP_PATH).size;
  if (zipSizeBytes >= MAX_TOTAL_BUNDLE_BYTES) {
    fail(`dist.zip size ${formatMiB(zipSizeBytes)} exceeds 250 MiB limit`);
  }

  try {
    const zipEntries = parseZipEntries(ZIP_PATH);
    const names = zipEntries.map((e) => e.name);
    if (!names.includes('index.html')) {
      fail('index.html is missing at top level of dist.zip.');
    }
    for (const entry of zipEntries) {
      if (entry.name.startsWith('/') || entry.name.includes('\\')) {
        fail(`Invalid ZIP entry path (must be relative forward-slash): ${entry.name}`);
      }
      if (entry.name.endsWith('.map')) {
        fail(`Source map file forbidden in dist.zip: ${entry.name}`);
      }
      if (entry.uncompressedSize >= MAX_SINGLE_FILE_BYTES) {
        fail(`ZIP entry exceeds 30 MiB single-file limit: ${entry.name}`);
      }
    }
    info.push(`dist.zip entries verified (${zipEntries.length} files, top-level index.html present)`);
  } catch (err) {
    fail(`Failed to parse dist.zip: ${err instanceof Error ? err.message : String(err)}`);
  }
}

// Report summary
console.log('=== YouTube Playables Packaging Verification ===');
console.log(`dist/ files       : ${distFiles.length}`);
console.log(`Initial bundle    : ${formatKiB(initialBundleBytes)} (limit: 15 MiB)`);
console.log(`Total dist/ size  : ${formatKiB(totalDistBytes)} (limit: 250 MiB)`);
console.log(`dist.zip size     : ${formatKiB(zipSizeBytes)} (limit: 250 MiB)`);
for (const line of info) {
  console.log(`OK: ${line}`);
}

if (failures.length > 0) {
  console.error(`\nFAILED (${failures.length} error${failures.length === 1 ? '' : 's'}):`);
  for (const err of failures) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log('\nPASS: All YouTube Playables packaging checks succeeded.');
