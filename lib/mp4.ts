/** Duration in seconds from an mp4/mov mvhd box, when the header is present. */
export function mp4DurationSeconds(bytes: Uint8Array): number | null {
  const needle = [0x6d, 0x76, 0x68, 0x64];
  for (let index = 0; index <= bytes.length - 24; index += 1) {
    if (needle.some((byte, offset) => bytes[index + offset] !== byte)) continue;
    const version = bytes[index + 4];
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (version === 0 && index + 24 <= bytes.length) {
      const timescale = view.getUint32(index + 16);
      const duration = view.getUint32(index + 20);
      if (timescale > 0) return duration / timescale;
    }
    if (version === 1 && index + 36 <= bytes.length) {
      const timescale = view.getUint32(index + 24);
      const duration = Number(view.getBigUint64(index + 28));
      if (timescale > 0) return duration / timescale;
    }
  }
  return null;
}
