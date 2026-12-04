const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const express = require('express');
const { origin, pages } = require('../backend/config/website-seo.json');

async function check() {
  const titles = new Set(), descriptions = new Set();
  for (const [slug, page] of Object.entries(pages)) {
    const html = fs.readFileSync(path.join(__dirname, '../frontend/pages/website', slug + '.html'), 'utf8');
    for (const expression of [/<title>/g, /name="description"/g, /rel="canonical"/g, /<h1[ >]/g]) {
      assert.equal([...html.matchAll(expression)].length, 1, slug + ': duplicate or missing metadata/heading');
    }
    assert.ok(html.includes(`href="${origin}/pages/website/${slug}.html"`));
    assert.ok(page.focusKeyword);
    assert.ok(!titles.has(page.title)); titles.add(page.title);
    assert.ok(!descriptions.has(page.description)); descriptions.add(page.description);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(schema['@graph'][2].url, origin + '/pages/website/' + slug + '.html');
    assert.ok(!JSON.stringify(schema).includes('aggregateRating'));
    const image = html.match(/property="og:image" content="([^"]+)"/)[1];
    assert.ok(fs.existsSync(path.join(__dirname, '../frontend', new URL(image).pathname)));
  }
  const app = express(); app.use(require('../backend/routes/website-seo.routes'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const sitemap = await fetch(base + '/sitemap.xml');
    assert.match(sitemap.headers.get('content-type'), /xml/);
    const xml = await sitemap.text();
    assert.equal([...xml.matchAll(/<loc>/g)].length, Object.keys(pages).length);
    for (const slug of Object.keys(pages)) assert.ok(xml.includes(origin + '/pages/website/' + slug + '.html'));
    const robots = await (await fetch(base + '/robots.txt')).text();
    assert.ok(robots.includes('Sitemap: ' + origin + '/sitemap.xml'));
    assert.ok(!robots.includes('Disallow: /\n'));
    console.log('SEO checks passed: 8 pages, structured data, image assets, sitemap and robots endpoints.');
  } finally { await new Promise(resolve => server.close(resolve)); }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
