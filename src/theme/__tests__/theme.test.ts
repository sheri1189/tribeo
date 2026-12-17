import fs from 'node:fs';
import path from 'node:path';
import { palettes, type Palette } from '../colors';

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe.each(Object.entries(palettes) as [string, Palette][])('%s theme', (_, p) => {
  it('keeps body text readable on every surface', () => {
    for (const bg of [p.bg, p.bgSoft, p.surface, p.surfaceRaised]) {
      for (const fg of [p.textPrimary, p.textSecondary, p.textMuted]) expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('keeps white button labels readable', () => {
    expect(contrast(p.textOnPrimary, p.buttonFrom)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.textOnPrimary, p.buttonTo)).toBeGreaterThanOrEqual(4.5);
  });
});

it('has colour literals only in colors.ts', () => {
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== '__tests__') walk(file);
      } else if (/\.tsx?$/.test(e.name) && !file.endsWith(path.join('theme', 'colors.ts'))) {
        if (/['"`]#[0-9a-fA-F]{3,8}['"`]|rgba?\(/.test(fs.readFileSync(file, 'utf8'))) offenders.push(file);
      }
    }
  };
  walk(path.join(process.cwd(), 'src'));
  walk(path.join(process.cwd(), 'app'));
  expect(offenders).toEqual([]);
});
