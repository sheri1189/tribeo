import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { MemoryBook } from './api';

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Printable version of the book. Photos are left out so no private signed link ends up in a shared file. */
export function memoryBookHtml(book: MemoryBook, headings: { answers: string; jokes: string; meetups: string }): string {
  const section = (title: string, rows: string[]) => (rows.length ? `<h2>${escapeHtml(title)}</h2>${rows.join('')}` : '');
  return `<!doctype html><html><head><meta charset="utf-8"></head><body style="font-family:sans-serif" dir="auto">
<h1>${escapeHtml(book.name)}</h1>
${section(headings.answers, book.answers.map((a) => `<p><b>${escapeHtml(a.name)}</b> — ${escapeHtml(a.prompt)}<br>${escapeHtml(a.body)}</p>`))}
${section(headings.jokes, book.items.filter((i) => i.kind === 'joke' && i.body).map((i) => `<p>${escapeHtml(i.body!)} <i>— ${escapeHtml(i.name)}</i></p>`))}
${section(headings.meetups, book.meetups.map((m) => `<p>${m.week}. ${escapeHtml(m.theme)}${m.cafe ? ` · ${escapeHtml(m.cafe)}` : ''}</p>`))}
</body></html>`;
}

export async function shareMemoryBook(book: MemoryBook, headings: { answers: string; jokes: string; meetups: string }): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html: memoryBookHtml(book, headings) });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}
