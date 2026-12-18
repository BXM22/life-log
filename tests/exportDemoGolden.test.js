// Golden export for the demo data at a fixed time: the restyle must not change a byte of the Markdown.
process.env.TZ = 'UTC'; // demo dates follow local time, so pin it before any Date is made
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { demoEntries } from '../src/logic/demo.js';
import { buildExport } from '../src/logic/exportBuilder.js';

const NOW = Date.UTC(2026, 10, 13, 12, 0);

test('demo entries export byte-identical Markdown', () => {
  const r = buildExport(demoEntries(NOW), { now: NOW });
  assert.equal(r.markdown, readFileSync(new URL('./golden/demo-export.md', import.meta.url), 'utf8'));
});
