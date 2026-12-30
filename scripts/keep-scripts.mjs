// Copies this build's scripts and styles to the bucket, so a page from any build can still load them.
// Right after a deploy some cities serve the new page before they have its files, and a tab opened
// earlier asks for files the new build no longer has.
import { execFile } from 'node:child_process';
import { globSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const root = '.cloudflare/output/v1/workers/default/assets';
const bucket = ['--bucket-name', 'nptelprep-data', '-q'];
const cf = async (...args) =>
  (await promisify(execFile)('node_modules/.bin/cf', ['r2', 'objects', ...args, ...bucket])).stdout;

const files = globSync('_next/static/{chunks/*.js,css/*.css}', { cwd: root });
if (!files.length) throw new Error('No built scripts in ' + root);
const missing = [];
// File names carry a hash of their content, so a name that is there never needs sending again.
const kept = await cf('list', '--prefix', '_next/static/', '--per-page', '1000');
for (const file of files) if (!kept.includes('"' + file + '"')) missing.push(file);
const total = missing.length;
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let file = missing.pop(); file; file = missing.pop())
      await cf(
        'put',
        file,
        '--file',
        join(root, file),
        '--content-type',
        file.endsWith('.css') ? 'text/css' : 'text/javascript'
      );
  })
);
console.log('Kept ' + total + ' new of ' + files.length + ' scripts and styles');
