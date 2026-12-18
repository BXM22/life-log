// Lists every hook between the markup and the code, so a restyle cannot drop one.
//   node scripts/ui-contract.mjs --write   before the restyle: saves scripts/ui-contract.json
//   node scripts/ui-contract.mjs --check   after every stage: exits 1 if a file lost a hook
// It reads the source, so a hook built at run time (data-action="${...}") is counted by its template text.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const FILE = 'scripts/ui-contract.json';
const RULES = {
  action: /data-action="([^"]+)"/g,
  data: /\b(data-(?!action)[a-z][a-z0-9-]*)=/g,
  id: /\sid="([^"]+)"/g,
  for: /\sfor="([^"]+)"/g,
  read: /(?:inputValue|getElementById)\('([^']+)'\)/g,
  confirm: /(window\.confirm)\(/g,
  aria: /\b(aria-(?:label|pressed|checked|current|expanded|live)|role)=/g,
};
const now = {};
for (const dir of ['src/ui', 'src/logic', 'src/dropbox']) {
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.js')).sort()) {
    const src = readFileSync(`${dir}/${f}`, 'utf8');
    for (const [kind, re] of Object.entries(RULES)) for (const m of src.matchAll(re)) {
      const k = `${dir}/${f} ${kind} ${m[1]}`; now[k] = (now[k] || 0) + 1;
    }
  }
}
if (process.argv.includes('--write')) {
  writeFileSync(FILE, `${JSON.stringify(now, null, 1)}\n`);
  console.log(`${Object.keys(now).length} hooks saved`);
} else {
  const was = JSON.parse(readFileSync(FILE, 'utf8'));
  const lost = Object.keys(was).filter((k) => (now[k] || 0) < was[k]);
  for (const k of lost) console.error(`LOST ${k}: was ${was[k]}, now ${now[k] || 0}`);
  console.log(lost.length ? `${lost.length} hooks lost` : 'All hooks are still there');
  process.exit(lost.length ? 1 : 0);
}
