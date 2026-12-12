export type CameraClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function readString(view: DataView, offset: number, length: number) {
  let text = "";
  for (let index = 0; index < length && offset + index < view.byteLength; index += 1) {
    const code = view.getUint8(offset + index);
    if (code === 0) break;
    text += String.fromCharCode(code);
  }
  return text;
}

function parseClock(value: string): CameraClock | null {
  const match = value.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!match) return null;
  const clock = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: Number(match[6]),
  };
  if (clock.month < 1 || clock.month > 12 || clock.day < 1 || clock.day > 31 || clock.hour > 23) return null;
  return clock;
}

function readTiffDate(view: DataView, tiffStart: number): CameraClock | null {
  if (tiffStart + 8 > view.byteLength) return null;
  const little = view.getUint16(tiffStart) === 0x4949;
  const read16 = (offset: number) => view.getUint16(offset, little);
  const read32 = (offset: number) => view.getUint32(offset, little);
  if (read16(tiffStart + 2) !== 42) return null;
  let ifd = tiffStart + read32(tiffStart + 4);
  for (let depth = 0; depth < 6 && ifd + 2 < view.byteLength; depth += 1) {
    const count = read16(ifd);
    for (let entry = 0; entry < count; entry += 1) {
      const at = ifd + 2 + entry * 12;
      if (at + 12 > view.byteLength) break;
      const tag = read16(at);
      const type = read16(at + 2);
      const values = read32(at + 4);
      if ((tag === 0x9003 || tag === 0x0132) && type === 2 && values >= 19) {
        const offset = values > 4 ? tiffStart + read32(at + 8) : at + 8;
        const clock = parseClock(readString(view, offset, values));
        if (clock) return clock;
      }
    }
    const next = read32(ifd + 2 + count * 12);
    if (!next) break;
    ifd = tiffStart + next;
  }
  return null;
}

/** DateTimeOriginal from a JPEG APP1 segment, as the camera clock wrote it. */
export function readJpegClock(buffer: ArrayBuffer): CameraClock | null {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null;
  let offset = 2;
  while (offset + 4 < view.byteLength) {
    const marker = view.getUint16(offset);
    if (marker === 0xffda || marker === 0xffd9) break;
    if ((marker & 0xff00) !== 0xff00) break;
    const size = view.getUint16(offset + 2);
    if (size < 2 || offset + 2 + size > view.byteLength) break;
    if (marker === 0xffe1 && size > 8) {
      const header = readString(view, offset + 4, 4);
      if (header === "Exif") return readTiffDate(view, offset + 10);
    }
    offset += 2 + size;
  }
  return null;
}
