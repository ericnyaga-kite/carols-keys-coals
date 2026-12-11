/*
 * A small streaming ZIP writer: files are stored (no compression: photos and videos are already compressed),
 * each followed by a data descriptor, so nothing has to be held in memory. Under 4 GB in total (no ZIP64).
 *   zipStream([{name, date, open: async () => ReadableStream|null}]) -> ReadableStream<Uint8Array>
 */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(crc, buf) { crc = ~crc >>> 0; for (let i = 0; i < buf.length; i++) crc = CRC[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8); return ~crc >>> 0; }
function dosTime(d) {
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}
function bytes(n) { return new Uint8Array(n); }
export function zipStream(files) {
  const enc = new TextEncoder();
  const central = []; let offset = 0, i = 0;
  return new ReadableStream({
    async pull(ctl) {
      if (i < files.length) {
        const f = files[i++], name = enc.encode(f.name), t = dosTime(f.date || new Date());
        const body = await f.open(); if (!body) return;
        const h = bytes(30 + name.length), v = new DataView(h.buffer);
        v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0808, true); v.setUint16(8, 0, true);
        v.setUint16(10, t.time, true); v.setUint16(12, t.date, true); v.setUint16(26, name.length, true); h.set(name, 30);
        ctl.enqueue(h);
        let crc = 0, size = 0; const reader = body.getReader();
        for (;;) { const { done, value } = await reader.read(); if (done) break; const u = value instanceof Uint8Array ? value : new Uint8Array(value); crc = crc32(crc, u); size += u.length; ctl.enqueue(u); }
        const d = bytes(16), dv = new DataView(d.buffer);
        dv.setUint32(0, 0x08074b50, true); dv.setUint32(4, crc, true); dv.setUint32(8, size, true); dv.setUint32(12, size, true);
        ctl.enqueue(d);
        central.push({ name, t, crc, size, offset });
        offset += h.length + size + 16;
        return;
      }
      let cd = 0;
      for (const c of central) {
        const e = bytes(46 + c.name.length), v = new DataView(e.buffer);
        v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); v.setUint16(6, 20, true); v.setUint16(8, 0x0808, true);
        v.setUint16(12, c.t.time, true); v.setUint16(14, c.t.date, true); v.setUint32(16, c.crc, true); v.setUint32(20, c.size, true); v.setUint32(24, c.size, true);
        v.setUint16(28, c.name.length, true); v.setUint32(42, c.offset, true); e.set(c.name, 46);
        ctl.enqueue(e); cd += e.length;
      }
      const end = bytes(22), ev = new DataView(end.buffer);
      ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, central.length, true); ev.setUint16(10, central.length, true); ev.setUint32(12, cd, true); ev.setUint32(16, offset, true);
      ctl.enqueue(end); ctl.close();
    },
  });
}
