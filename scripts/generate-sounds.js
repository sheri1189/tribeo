const fs = require('fs');
const path = require('path');

const SAMPLE_RATE = 44100;
const SOUNDS = {
  chime: [
    [1318.5, 0.16],
    [1760, 0.34],
  ],
  pop: [[620, 0.12]],
  bell: [
    [1567.98, 0.5],
    [2093, 0.35],
  ],
  gentle: [
    [659.25, 0.28],
    [880, 0.42],
  ],
};

function render(notes) {
  const totalSeconds = notes.reduce((sum, note) => sum + note[1], 0) + 0.08;
  const frames = Math.ceil(totalSeconds * SAMPLE_RATE);
  const samples = new Float32Array(frames);
  let offset = 0;
  for (const [frequency, seconds] of notes) {
    const count = Math.floor(seconds * SAMPLE_RATE);
    for (let i = 0; i < count && offset + i < frames; i++) {
      const t = i / SAMPLE_RATE;
      const envelope = Math.min(1, i / (0.008 * SAMPLE_RATE)) * Math.exp(-3.2 * (i / count));
      samples[offset + i] +=
        envelope *
        (Math.sin(2 * Math.PI * frequency * t) * 0.72 +
          Math.sin(2 * Math.PI * frequency * 2 * t) * 0.18 +
          Math.sin(2 * Math.PI * frequency * 3 * t) * 0.06);
    }
    offset += Math.floor(count * 0.72);
  }
  const data = Buffer.alloc(frames * 2);
  for (let i = 0; i < frames; i++) {
    const value = Math.max(-1, Math.min(1, samples[i]));
    data.writeInt16LE(Math.round(value * 32767 * 0.8), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const outDir = path.join(__dirname, '..', 'assets', 'sounds');
fs.mkdirSync(outDir, { recursive: true });
for (const [name, notes] of Object.entries(SOUNDS)) {
  fs.writeFileSync(path.join(outDir, `${name}.wav`), render(notes));
}
