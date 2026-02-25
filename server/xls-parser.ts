import CFB from "cfb";

interface XLSCell {
  r: number;
  c: number;
  v: string | number | boolean | null;
}

function readUInt16LE(buf: Uint8Array, offset: number): number {
  return buf[offset] | (buf[offset + 1] << 8);
}

function readUInt32LE(buf: Uint8Array, offset: number): number {
  return (buf[offset] | (buf[offset + 1] << 8) | (buf[offset + 2] << 16) | (buf[offset + 3] << 24)) >>> 0;
}

function readFloat64LE(buf: Uint8Array, offset: number): number {
  const ab = new ArrayBuffer(8);
  const view = new Uint8Array(ab);
  for (let i = 0; i < 8; i++) view[i] = buf[offset + i];
  return new DataView(ab).getFloat64(0, true);
}

function decodeRKValue(rk: number): number {
  const isDiv100 = (rk & 1) !== 0;
  const isInt = (rk & 2) !== 0;

  let val: number;
  if (isInt) {
    val = (rk >> 2);
  } else {
    const ab = new ArrayBuffer(8);
    const dv = new DataView(ab);
    dv.setUint32(0, 0, true);
    dv.setUint32(4, rk & 0xFFFFFFFC, true);
    val = dv.getFloat64(0, true);
  }

  if (isDiv100) val /= 100;
  return val;
}

function parseBiffString(buf: Uint8Array, offset: number): { str: string; bytesConsumed: number } {
  if (offset + 3 > buf.length) return { str: "", bytesConsumed: 0 };

  const charCount = readUInt16LE(buf, offset);
  const flags = buf[offset + 2];
  const isUTF16 = (flags & 0x01) !== 0;
  const hasRichText = (flags & 0x08) !== 0;
  const hasAsianPhonetic = (flags & 0x04) !== 0;

  let pos = offset + 3;
  let rtRuns = 0;
  let asianSize = 0;

  if (hasRichText) {
    rtRuns = readUInt16LE(buf, pos);
    pos += 2;
  }
  if (hasAsianPhonetic) {
    asianSize = readUInt32LE(buf, pos);
    pos += 4;
  }

  let str = "";
  if (isUTF16) {
    for (let i = 0; i < charCount && pos + 1 < buf.length; i++) {
      str += String.fromCharCode(readUInt16LE(buf, pos));
      pos += 2;
    }
  } else {
    for (let i = 0; i < charCount && pos < buf.length; i++) {
      str += String.fromCharCode(buf[pos]);
      pos++;
    }
  }

  pos += rtRuns * 4;
  pos += asianSize;

  return { str, bytesConsumed: pos - offset };
}

function parseSSTStrings(records: { type: number; data: Uint8Array }[]): string[] {
  const strings: string[] = [];

  const sstRecordIdx = records.findIndex(r => r.type === 0x00FC);
  if (sstRecordIdx === -1) return strings;

  const chunks: Uint8Array[] = [records[sstRecordIdx].data];
  for (let i = sstRecordIdx + 1; i < records.length; i++) {
    if (records[i].type === 0x003C) {
      chunks.push(records[i].data);
    } else {
      break;
    }
  }

  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  const fullData = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    fullData.set(c, pos);
    pos += c.length;
  }

  if (fullData.length < 8) return strings;

  const uniqueCount = readUInt32LE(fullData, 4);
  let offset = 8;

  for (let i = 0; i < uniqueCount && offset < fullData.length; i++) {
    try {
      const result = parseBiffString(fullData, offset);
      strings.push(result.str);
      offset += result.bytesConsumed;
    } catch {
      strings.push("");
      break;
    }
  }

  return strings;
}

export function parseXLSToRows(buffer: Buffer): any[][] {
  const cfb = CFB.read(buffer, { type: "buffer" });
  const entry = CFB.find(cfb, "/Workbook") || CFB.find(cfb, "/Book");
  if (!entry || !entry.content) {
    throw new Error("No Workbook stream found in XLS file");
  }

  const data = entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content as ArrayBuffer);
  const records: { type: number; data: Uint8Array }[] = [];
  let pos = 0;

  while (pos + 4 <= data.length) {
    const type = readUInt16LE(data, pos);
    const len = readUInt16LE(data, pos + 2);
    if (pos + 4 + len > data.length) break;
    records.push({ type, data: data.slice(pos + 4, pos + 4 + len) });
    pos += 4 + len;
  }

  const sst = parseSSTStrings(records);
  const cells: XLSCell[] = [];

  for (const rec of records) {
    const d = rec.data;
    switch (rec.type) {
      case 0x00FD: {
        if (d.length >= 10) {
          const row = readUInt16LE(d, 0);
          const col = readUInt16LE(d, 2);
          const sstIdx = readUInt32LE(d, 6);
          cells.push({ r: row, c: col, v: sstIdx < sst.length ? sst[sstIdx] : null });
        }
        break;
      }
      case 0x0203: {
        if (d.length >= 14) {
          const row = readUInt16LE(d, 0);
          const col = readUInt16LE(d, 2);
          const val = readFloat64LE(d, 6);
          cells.push({ r: row, c: col, v: val });
        }
        break;
      }
      case 0x027E: {
        if (d.length >= 10) {
          const row = readUInt16LE(d, 0);
          const col = readUInt16LE(d, 2);
          const rk = readUInt32LE(d, 6);
          cells.push({ r: row, c: col, v: decodeRKValue(rk) });
        }
        break;
      }
      case 0x00BD: {
        if (d.length >= 6) {
          const row = readUInt16LE(d, 0);
          const firstCol = readUInt16LE(d, 2);
          const lastCol = readUInt16LE(d, d.length - 2);
          let off = 4;
          for (let col = firstCol; col <= lastCol && off + 6 <= d.length - 2; col++) {
            off += 2;
            const rk = readUInt32LE(d, off);
            cells.push({ r: row, c: col, v: decodeRKValue(rk) });
            off += 4;
          }
        }
        break;
      }
      case 0x0204: {
        if (d.length >= 8) {
          const row = readUInt16LE(d, 0);
          const col = readUInt16LE(d, 2);
          const strLen = readUInt16LE(d, 6);
          let str = "";
          for (let i = 0; i < strLen && 8 + i < d.length; i++) {
            str += String.fromCharCode(d[8 + i]);
          }
          cells.push({ r: row, c: col, v: str });
        }
        break;
      }
      case 0x0006:
      case 0x0207: {
        if (d.length >= 14) {
          const row = readUInt16LE(d, 0);
          const col = readUInt16LE(d, 2);
          const val = readFloat64LE(d, 6);
          cells.push({ r: row, c: col, v: val });
        }
        break;
      }
    }
  }

  if (cells.length === 0) return [];

  let maxRow = 0;
  let maxCol = 0;
  for (const cell of cells) {
    if (cell.r > maxRow) maxRow = cell.r;
    if (cell.c > maxCol) maxCol = cell.c;
  }

  const rows: any[][] = [];
  for (let r = 0; r <= maxRow; r++) {
    rows.push(new Array(maxCol + 1).fill(null));
  }
  for (const cell of cells) {
    rows[cell.r][cell.c] = cell.v;
  }

  return rows;
}
