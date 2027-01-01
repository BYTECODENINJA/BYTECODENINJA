import fs from 'node:fs/promises';
import http from 'node:http';
const readme = await fs.readFile('README.md', 'utf8');
async function page(mode) {
  let html = readme.replace(/<source[^>]*>/g, '');
  for (const m of [...html.matchAll(/src="(profile\/cards\/[^"]+)-light\.svg"/g)]) {
    const svg = await fs.readFile(`${m[1]}-${mode}.svg`);
    html = html.replace(m[0], `src="data:image/svg+xml;base64,${svg.toString('base64')}"`);
  }
  return `<section style="background:${mode === 'dark' ? '#0d1117' : '#fff'};padding:24px 0"><div style="max-width:846px;margin:auto;padding:0 8px">${html}</div></section>`;
}
const out = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Profile preview</title><body style="margin:0">${await page('light')}${await page('dark')}`;
await fs.writeFile('preview.html', out);
if (process.argv.includes('--serve')) http.createServer((_, res) => res.setHeader('content-type', 'text/html').end(out))
  .listen(4173, () => console.log('Preview: http://localhost:4173'));
else console.log('Wrote preview.html');
