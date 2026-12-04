// Generate crawlable metadata in the source HTML; no browser JavaScript required.
const fs = require('fs');
const path = require('path');
const { origin, pages } = require('../backend/config/website-seo.json');
const root = path.resolve(__dirname, '..');
const escape = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const home = origin + '/pages/website/home.html';
for (const [slug, page] of Object.entries(pages)) {
  const file = path.join(root, 'frontend/pages/website', slug + '.html');
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/\s*<!-- Website SEO:start -->[\s\S]*?<!-- Website SEO:end -->\s*/g, '')
    .replace(/\s*<title>[\s\S]*?<\/title>/gi, '')
    .replace(/\s*<meta\s+name="description"[^>]*>/gi, '');
  const url = origin + '/pages/website/' + slug + '.html';
  const graph = [
    { '@type': 'Organization', '@id': origin + '/#organization', name: 'Sync E-Card', url: home,
      logo: origin + '/public/assets/images/logos/sync-e-logo-red-web.png' },
    { '@type': 'WebSite', '@id': origin + '/#website', name: 'Sync E-Card', url: home,
      publisher: { '@id': origin + '/#organization' } },
    { '@type': slug === 'about' ? 'AboutPage' : slug === 'contact' ? 'ContactPage' : 'WebPage',
      '@id': url + '#webpage', url, name: page.title, description: page.description,
      isPartOf: { '@id': origin + '/#website' }, inLanguage: 'en' }
  ];
  const block = `
  <!-- Website SEO:start -->
  <title>${escape(page.title)}</title>
  <meta name="description" content="${escape(page.description)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Sync E-Card">
  <meta property="og:title" content="${escape(page.title)}">
  <meta property="og:description" content="${escape(page.description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${origin}/public/assets/images/logos/sync-e-logo-red-web.png">
  <meta property="og:image:alt" content="Sync E-Card">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${escape(page.title)}">
  <meta name="twitter:description" content="${escape(page.description)}">
  <meta name="twitter:image" content="${origin}/public/assets/images/logos/sync-e-logo-red-web.png">
  <script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>
  <!-- Website SEO:end -->
`;
  html = html.replace('</head>', block + '</head>');
  fs.writeFileSync(file, html);
}
console.log('Generated SEO metadata for ' + Object.keys(pages).length + ' website pages.');

