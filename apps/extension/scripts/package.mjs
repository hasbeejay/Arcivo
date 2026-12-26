// Packages the built extension (apps/extension/dist) into a zip served by the
// web app at /downloads/arcivo-extension.zip. Uses only Node built-ins so it
// works on macOS, Linux and Windows without an external zip binary.
import { deflateRawSync } from 'node:zlib';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const extensionRoot = resolve(scriptDir, '..');
const distDir = join(extensionRoot, 'dist');
const webRoot = resolve(extensionRoot, '../web');
const outputDir = join(webRoot, 'public', 'downloads');
const outputFile = join(outputDir, 'arcivo-extension.zip');

if (!existsSync(join(distDir, 'manifest.json'))) {
  console.error('Extension build not found at apps/extension/dist. Run `npm run build:extension` first.');
  process.exit(1);
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = crcTable[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDate(date) {
  const year = Math.max(1980, date.getFullYear());
  const day = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  return { day, time };
}

function collectFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir).sort()) {
    if (entry === '.DS_Store') continue;
    const fullPath = join(dir, entry);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      files.push(...collectFiles(fullPath));
    } else if (stats.isFile()) {
      files.push({ fullPath, mtime: stats.mtime });
    }
  }
  return files;
}

const files = collectFiles(distDir);
const localParts = [];
const centralParts = [];
let offset = 0;

for (const { fullPath, mtime } of files) {
  const name = relative(distDir, fullPath).split(sep).join('/');
  const nameBuffer = Buffer.from(name, 'utf8');
  const data = readFileSync(fullPath);
  const compressed = deflateRawSync(data, { level: 9 });
  const useStore = compressed.length >= data.length;
  const payload = useStore ? data : compressed;
  const method = useStore ? 0 : 8;
  const crc = crc32(data);
  const { day, time } = dosDate(mtime);
  const flags = 0x0800; // UTF-8 filenames

  const localHeader = Buffer.alloc(30);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(flags, 6);
  localHeader.writeUInt16LE(method, 8);
  localHeader.writeUInt16LE(time, 10);
  localHeader.writeUInt16LE(day, 12);
  localHeader.writeUInt32LE(crc, 14);
  localHeader.writeUInt32LE(payload.length, 18);
  localHeader.writeUInt32LE(data.length, 22);
  localHeader.writeUInt16LE(nameBuffer.length, 26);
  localHeader.writeUInt16LE(0, 28);
  localParts.push(localHeader, nameBuffer, payload);

  const centralHeader = Buffer.alloc(46);
  centralHeader.writeUInt32LE(0x02014b50, 0);
  centralHeader.writeUInt16LE(20, 4);
  centralHeader.writeUInt16LE(20, 6);
  centralHeader.writeUInt16LE(flags, 8);
  centralHeader.writeUInt16LE(method, 10);
  centralHeader.writeUInt16LE(time, 12);
  centralHeader.writeUInt16LE(day, 14);
  centralHeader.writeUInt32LE(crc, 16);
  centralHeader.writeUInt32LE(payload.length, 20);
  centralHeader.writeUInt32LE(data.length, 24);
  centralHeader.writeUInt16LE(nameBuffer.length, 28);
  centralHeader.writeUInt16LE(0, 30);
  centralHeader.writeUInt16LE(0, 32);
  centralHeader.writeUInt16LE(0, 34);
  centralHeader.writeUInt16LE(0, 36);
  centralHeader.writeUInt32LE(0, 38);
  centralHeader.writeUInt32LE(offset, 42);
  centralParts.push(centralHeader, nameBuffer);

  offset += localHeader.length + nameBuffer.length + payload.length;
}

const centralDirectory = Buffer.concat(centralParts);
const endRecord = Buffer.alloc(22);
endRecord.writeUInt32LE(0x06054b50, 0);
endRecord.writeUInt16LE(0, 4);
endRecord.writeUInt16LE(0, 6);
endRecord.writeUInt16LE(files.length, 8);
endRecord.writeUInt16LE(files.length, 10);
endRecord.writeUInt32LE(centralDirectory.length, 12);
endRecord.writeUInt32LE(offset, 16);
endRecord.writeUInt16LE(0, 20);

const zip = Buffer.concat([...localParts, centralDirectory, endRecord]);
mkdirSync(outputDir, { recursive: true });
writeFileSync(outputFile, zip);

const manifest = JSON.parse(readFileSync(join(distDir, 'manifest.json'), 'utf8'));
const sizeKb = (zip.length / 1024).toFixed(1);
console.log(
  `Packaged Arcivo extension v${manifest.version} (${files.length} files, ${sizeKb} KB) → ${relative(resolve(webRoot, '..'), outputFile)}`,
);
