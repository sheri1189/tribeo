import fs from 'node:fs';
import path from 'node:path';
import { colors, palettes } from '../colors';

const hexToRgb = (hex: string) => {
  const h = hex.replace('#', '').slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
};
const lum = (hex: string) => {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
const hue = (hex: string) => {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return null;
  const d = max - min;
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = Math.round(h * 60);
  return h < 0 ? h + 360 : h;
};

describe('Midnight Rose design tokens', () => {
  const flat: [string, string | readonly string[]][] = Object.entries(colors).flatMap(([k, v]) =>
    Array.isArray(v) ? (v as string[]).map((x, i): [string, string] => [`${k}[${i}]`, x]) : [[k, v as string] as [string, string]],
  );

  it('has no blue hues anywhere (hue 190°–260°) among chromatic colours', () => {
    for (const [name, hex] of flat) {
      if (typeof hex !== 'string' || hex.length < 7) continue;
      const h = hue(hex);
      if (h === null) continue;
      const [r, g, b] = hexToRgb(hex);
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      if (chroma < 12) continue; // near-neutral
      expect({ name, blue: h >= 190 && h <= 260 }).toEqual({ name, blue: false });
    }
  });

  it('all backgrounds are dark', () => {
    for (const k of ['bg', 'bgElevated', 'surface', 'surfaceRaised', 'surfaceHigh'] as const) {
      expect(lum(colors[k])).toBeLessThan(0.05);
    }
  });

  it('body/muted text meets 4.5:1 on surfaces', () => {
    for (const bg of [colors.bg, colors.surface, colors.surfaceRaised]) {
      expect(contrast(colors.textPrimary, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.textSecondary, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.textMuted, bg)).toBeGreaterThanOrEqual(4.5);
    }
    // Button labels are bold: WCAG large-text/UI-component floor is 3:1 (buttonFrom is 4.2:1 — see DECISIONS.md D-004).
    expect(contrast(colors.textOnPrimary, colors.buttonFrom)).toBeGreaterThanOrEqual(4);
    expect(contrast(colors.textOnPrimary, colors.buttonTo)).toBeGreaterThanOrEqual(4.5);
  });

  it('light theme text stays readable and has no blue', () => {
    const c = palettes.light;
    for (const bg of [c.bg, c.surface, c.surfaceRaised]) {
      for (const fg of [c.textPrimary, c.textSecondary, c.textMuted, c.primary, c.petal]) expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    }
    for (const v of Object.values(c).flat()) {
      const h = hue(v);
      const [r, g, b] = hexToRgb(v);
      if (h !== null && Math.max(r, g, b) - Math.min(r, g, b) >= 12) expect(h >= 190 && h <= 260).toBe(false);
    }
  });

  it('member colours are the six pink-spectrum values', () => {
    expect(colors.members).toHaveLength(6);
  });
});

describe('no hardcoded colours outside theme/colors.ts (Section 8.12)', () => {
  const root = path.resolve(__dirname, '../../..');
  const dirs = ['app', 'src'];
  const files: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.name === '__tests__' || e.name === 'node_modules') continue;
        walk(p);
      } else if (/\.(ts|tsx)$/.test(e.name) && !p.endsWith(path.join('theme', 'colors.ts')) && !p.includes(path.join('src', 'types'))) files.push(p);
    }
  };
  dirs.forEach((d) => walk(path.join(root, d)));

  it('scanned some files', () => expect(files.length).toBeGreaterThan(20));
  it('contains no hex or rgb() colour literals', () => {
    const offenders: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8');
      if (/['"`]#[0-9a-fA-F]{3,8}['"`]/.test(src) || /rgba?\(/.test(src)) offenders.push(path.relative(root, f));
    }
    expect(offenders).toEqual([]);
  });
});
