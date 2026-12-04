const router = require('express').Router();
const { origin, pages } = require('../config/website-seo.json');

router.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(`User-agent: *
Allow: /
Disallow: /api/
Disallow: /pages/user/
Disallow: /pages/super-admin/
Disallow: /pages/company-admin/
Disallow: /pages/auth/

Sitemap: ${origin}/sitemap.xml
`);
});
router.get('/sitemap.xml', (req, res) => {
  // Only public marketing pages; customer VCards are outside this sitemap's scope.
  const urls = Object.keys(pages).map(slug => `  <url><loc>${origin}/pages/website/${slug}.html</loc></url>`).join('\n');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
});
module.exports = router;

