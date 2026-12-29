// Packs src.html and the plates into one file you can open by double-clicking.
// Usage: node build.mjs   (needs ffmpeg)
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const here = import.meta.dirname, tmp = mkdtempSync(join(tmpdir(), 'plates-'));
const plates = Object.fromEntries(['arm', 'eye', 'ant', 'skyline'].map(name => {
  const out = join(tmp, name + '.jpg');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(here, '../plates', name + '.png'), '-vf', 'scale=820:820:flags=lanczos', '-q:v', '3', out]);
  return [name, 'data:image/jpeg;base64,' + readFileSync(out).toString('base64')];
}));
const html = readFileSync(join(here, 'src.html'), 'utf8')
  .replace(/const PLATES = \{.*\};/, () => 'const PLATES = ' + JSON.stringify(plates) + ';');
const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<style>[hidden]{display:none!important}</style>
${html.replace('<canvas id="sky"', '</head><body>\n<canvas id="sky"')}</body></html>
`;
writeFileSync(join(here, 'line-of-sight.html'), page);
if (process.argv[2]) writeFileSync(process.argv[2], html); // bare version for hosts that add their own <head>
console.log('line-of-sight.html', (html.length / 1024 | 0) + ' KB');
