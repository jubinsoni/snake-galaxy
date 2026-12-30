import { createWriteStream, existsSync, readdirSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

// Pure zero-dependency ZIP writer (STORE/DEFLATE via zlib.deflateRawSync)
import { deflateRawSync } from 'node:zlib';

const ROOT = resolve(process.cwd());
const DIST_DIR = join(ROOT, 'dist');
const ZIP_PATH = join(ROOT, 'dist.zip');

if (!existsSync(DIST_DIR)) {
  console.error('dist/ does not exist. Run vite build first.');
  process.exit(1);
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

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

const files = collectFiles(DIST_DIR);
const chunks = [];
const centralRecords = [];
let offset = 0;

for (const file of files) {
  const relName = relative(DIST_DIR, file).replace(/\\/g, '/');
  const nameBuf = Buffer.from(relName, 'utf8');
  const raw = readFileSync(file);
  const compressed = deflateRawSync(raw);
  const useDeflate = compressed.length < raw.length;
  const data = useDeflate ? compressed : raw;
  const method = useDeflate ? 8 : 0;
  const crc = crc32(raw);

  const localHeader = Buffer.alloc(30);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(0x0800, 6); // UTF-8
  localHeader.writeUInt16LE(method, 8);
  localHeader.writeUInt16LE(0, 10);
  localHeader.writeUInt16LE(0, 12);
  localHeader.writeUInt32LE(crc, 14);
  localHeader.writeUInt32LE(data.length, 18);
  localHeader.writeUInt32LE(raw.length, 22);
  localHeader.writeUInt16LE(nameBuf.length, 26);
  localHeader.writeUInt16LE(0, 28);

  chunks.push(localHeader, nameBuf, data);

  const centralHeader = Buffer.alloc(46);
  centralHeader.writeUInt32LE(0x02014b50, 0);
  centralHeader.writeUInt16LE(20, 4);
  centralHeader.writeUInt16LE(20, 6);
  centralHeader.writeUInt16LE(0x0800, 8);
  centralHeader.writeUInt16LE(method, 10);
  centralHeader.writeUInt16LE(0, 12);
  centralHeader.writeUInt16LE(0, 14);
  centralHeader.writeUInt32LE(crc, 16);
  centralHeader.writeUInt32LE(data.length, 20);
  centralHeader.writeUInt32LE(raw.length, 24);
  centralHeader.writeUInt16LE(nameBuf.length, 28);
  centralHeader.writeUInt16LE(0, 30);
  centralHeader.writeUInt16LE(0, 32);
  centralHeader.writeUInt16LE(0, 34);
  centralHeader.writeUInt16LE(0, 36);
  centralHeader.writeUInt32LE(0, 38);
  centralHeader.writeUInt32LE(offset, 42);

  centralRecords.push(centralHeader, nameBuf);
  offset += localHeader.length + nameBuf.length + data.length;
}

const centralSize = centralRecords.reduce((acc, b) => acc + b.length, 0);
const endRecord = Buffer.alloc(22);
endRecord.writeUInt32LE(0x06054b50, 0);
endRecord.writeUInt16LE(0, 4);
endRecord.writeUInt16LE(0, 6);
endRecord.writeUInt16LE(files.length, 8);
endRecord.writeUInt16LE(files.length, 10);
endRecord.writeUInt32LE(centralSize, 12);
endRecord.writeUInt32LE(offset, 16);
endRecord.writeUInt16LE(0, 20);

if (existsSync(ZIP_PATH)) {
  unlinkSync(ZIP_PATH);
}

const out = createWriteStream(ZIP_PATH);
for (const part of [...chunks, ...centralRecords, endRecord]) {
  out.write(part);
}
out.end(() => {
  const sizeKb = (statSync(ZIP_PATH).size / 1024).toFixed(1);
  console.log(`Created dist.zip (${files.length} files, ${sizeKb} KiB)`);
});
