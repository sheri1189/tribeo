// Draws the mark (a group ring around a table pin) into assets/images. Run: node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const INDIGO = [91, 61, 245], TEAL = [45, 212, 191], SOFT = [190, 180, 255], PAPER = [255, 255, 255], WHITE = [255, 255, 255];

function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) raw.set(pixel(x, y), y * (size * 4 + 1) + 1 + x * 4);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const len = Buffer.alloc(4), crc = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 6], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function draw(file, size, { scale, bg, mono }) {
  const c = size / 2;
  const dots = Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    return { x: c + Math.cos(a) * size * scale, y: c + Math.sin(a) * size * scale, color: mono ? WHITE : i === 0 ? TEAL : i % 2 ? SOFT : INDIGO, r: size * scale * 0.3 };
  });
  dots.push({ x: c, y: c, color: mono ? WHITE : INDIGO, r: size * scale * 0.5 });
  writeFileSync(`assets/images/${file}`, png(size, (x, y) => {
    for (const d of dots) {
      const cover = Math.max(0, Math.min(1, d.r - Math.hypot(x + 0.5 - d.x, y + 0.5 - d.y) + 0.5));
      if (!cover) continue;
      if (!bg) return [...d.color, Math.round(cover * 255)];
      return [...d.color.map((v, i) => Math.round(v * cover + bg[i] * (1 - cover))), 255];
    }
    return bg ? [...bg, 255] : [0, 0, 0, 0];
  }));
}

draw('icon.png', 1024, { scale: 0.29, bg: PAPER });
draw('splash-icon.png', 512, { scale: 0.35 });
draw('android-icon-foreground.png', 1024, { scale: 0.22, mono: true });
draw('android-icon-monochrome.png', 1024, { scale: 0.22, mono: true });
draw('favicon.png', 48, { scale: 0.34, bg: PAPER });
