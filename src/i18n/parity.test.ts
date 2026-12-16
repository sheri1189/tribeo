import en from './en.json';
import es from './es.json';
import fr from './fr.json';
import de from './de.json';
import ar from './ar.json';

function flatten(o: object, prefix = ''): Record<string, string> {
  return Object.entries(o).reduce<Record<string, string>>(
    (acc, [k, v]) => (typeof v === 'object' ? { ...acc, ...flatten(v as object, `${prefix}${k}.`) } : { ...acc, [prefix + k]: String(v) }),
    {},
  );
}
const vars = (s: string) => (s.match(/{{\w+}}/g) ?? []).sort();

it.each(Object.entries({ es, fr, de, ar }))('%s has every string with the same placeholders', (_, other) => {
  const a = flatten(en);
  const b = flatten(other);
  expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort());
  for (const k of Object.keys(a)) expect([k, vars(b[k]!)]).toEqual([k, vars(a[k]!)]);
});
