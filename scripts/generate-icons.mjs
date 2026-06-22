import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const size = 1024;
const pixels = Buffer.alloc(size * (1 + size * 4));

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
    for (const byte of buffer) {
        crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
    const typeBuffer = Buffer.from(type);
    const length = Buffer.alloc(4);
    const checksum = Buffer.alloc(4);
    length.writeUInt32BE(data.length, 0);
    checksum.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
    return Buffer.concat([length, typeBuffer, data, checksum]);
}

function setPixel(x, y, r, g, b, a = 255) {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const offset = y * (1 + size * 4) + 1 + x * 4;
    pixels[offset] = r;
    pixels[offset + 1] = g;
    pixels[offset + 2] = b;
    pixels[offset + 3] = a;
}

function fillRect(x, y, width, height, color) {
    for (let row = y; row < y + height; row += 1) {
        for (let col = x; col < x + width; col += 1) {
            setPixel(col, row, ...color);
        }
    }
}

function fillRoundedRect(x, y, width, height, radius, color) {
    for (let row = y; row < y + height; row += 1) {
        for (let col = x; col < x + width; col += 1) {
            const dx = col < x + radius ? x + radius - col : col >= x + width - radius ? col - (x + width - radius - 1) : 0;
            const dy = row < y + radius ? y + radius - row : row >= y + height - radius ? row - (y + height - radius - 1) : 0;
            if (dx * dx + dy * dy <= radius * radius) {
                setPixel(col, row, ...color);
            }
        }
    }
}

function writePng(targetPath) {
    for (let y = 0; y < size; y += 1) {
        pixels[y * (1 + size * 4)] = 0;
        for (let x = 0; x < size; x += 1) {
            const t = (x + y) / (size * 2);
            setPixel(x, y, Math.round(14 + t * 18), Math.round(165 - t * 83), Math.round(233 - t * 95));
        }
    }

    fillRoundedRect(150, 118, 724, 788, 86, [255, 255, 255, 245]);
    fillRoundedRect(214, 188, 596, 112, 30, [30, 58, 138, 255]);
    fillRoundedRect(238, 364, 548, 42, 18, [14, 165, 233, 255]);
    fillRoundedRect(238, 464, 420, 34, 16, [148, 163, 184, 255]);
    fillRoundedRect(238, 542, 500, 34, 16, [148, 163, 184, 255]);
    fillRoundedRect(238, 620, 360, 34, 16, [148, 163, 184, 255]);

    // Block "C".
    fillRect(302, 706, 46, 150, [30, 58, 138, 255]);
    fillRect(302, 706, 154, 42, [30, 58, 138, 255]);
    fillRect(302, 814, 154, 42, [30, 58, 138, 255]);

    // Block "V".
    fillRect(520, 706, 44, 98, [30, 58, 138, 255]);
    fillRect(660, 706, 44, 98, [30, 58, 138, 255]);
    fillRect(564, 804, 42, 52, [30, 58, 138, 255]);
    fillRect(618, 804, 42, 52, [30, 58, 138, 255]);

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;

    const png = Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk("IHDR", ihdr),
        chunk("IDAT", zlib.deflateSync(pixels, { level: 9 })),
        chunk("IEND", Buffer.alloc(0))
    ]);

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, png);
    return png;
}

function writeIco(targetPath, png) {
    const header = Buffer.alloc(6);
    header.writeUInt16LE(0, 0);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(1, 4);

    const entry = Buffer.alloc(16);
    entry[0] = 0;
    entry[1] = 0;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(22, 12);

    fs.writeFileSync(targetPath, Buffer.concat([header, entry, png]));
}

const png = writePng(path.join(rootDir, "build", "icon.png"));
writeIco(path.join(rootDir, "build", "icon.ico"), png);
console.log("Desktop icons generated.");
