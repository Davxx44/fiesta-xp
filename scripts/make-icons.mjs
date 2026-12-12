import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

function crc32(buffer) {
  let crc = ~0;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

function encodePng(width, height, pixels) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const start = y * (width * 4 + 1);
    raw[start] = 0;
    Buffer.from(pixels.buffer, pixels.byteOffset + y * width * 4, width * 4).copy(raw, start + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const bolt = [
  [0.12, -0.72],
  [-0.32, -0.02],
  [-0.04, -0.02],
  [-0.16, 0.74],
  [0.32, 0.04],
  [0.04, 0.04],
];

function insideBolt(x, y) {
  let inside = false;
  for (let i = 0, j = bolt.length - 1; i < bolt.length; j = i, i += 1) {
    const [xi, yi] = bolt[i];
    const [xj, yj] = bolt[j];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.00001) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function draw(size, radiusRatio) {
  const pixels = new Uint8Array(size * size * 4);
  const background = [18, 9, 13, 255];
  const magenta = [255, 61, 134, 255];
  const acid = [226, 255, 77, 255];
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * radiusRatio;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      let color = background;
      if (dx * dx + dy * dy <= radius * radius) color = magenta;
      if (insideBolt(dx / radius, dy / radius)) color = acid;
      const index = (y * size + x) * 4;
      pixels[index] = color[0];
      pixels[index + 1] = color[1];
      pixels[index + 2] = color[2];
      pixels[index + 3] = color[3];
    }
  }
  return encodePng(size, size, pixels);
}

mkdirSync("public/icons", { recursive: true });
mkdirSync("app", { recursive: true });
writeFileSync("public/icons/icon-192.png", draw(192, 0.36));
writeFileSync("public/icons/icon-512.png", draw(512, 0.36));
writeFileSync("public/icons/icon-maskable-512.png", draw(512, 0.28));
writeFileSync("public/icons/apple-touch-icon.png", draw(180, 0.36));
writeFileSync("app/icon.png", draw(512, 0.36));
writeFileSync("app/apple-icon.png", draw(180, 0.36));
console.log("icons ok");
