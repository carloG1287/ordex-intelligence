import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const template = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
const content = template
  .replace(/^#.*\n/, '')
  .replaceAll('example-only-never-use', () => randomBytes(32).toString('hex'));
writeFileSync(new URL('../.env', import.meta.url), content, { flag: 'wx', mode: 0o600 });
