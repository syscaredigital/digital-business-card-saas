(function () {
  'use strict';
  var section = document.getElementById('testimonials');
  if (!section) return;
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }
  function safeUrl(value) {
    try { var url = new URL(value); return url.protocol === 'https:' ? url.href : ''; }
    catch (_) { return ''; }
  }
  function link(text, url) {
    var node = el('a', '', text), href = safeUrl(url);
    if (href) { node.href = href; node.target = '_blank'; node.rel = 'noopener noreferrer'; }
    return node;
  }
  async function load() {
    try {
      var response = await fetch((window.SyncVCardApiOrigin || '') + '/api/public/website-reviews', { cache: 'no-store' });
      if (!response.ok) return;
      var data = await response.json();
      if (!data.configured || !data.reviews || !data.reviews.length) return;
      var score = section.querySelector('.stories-score');
      if (typeof data.rating === 'number') score.append(el('strong', '', data.rating.toFixed(1)));
      score.append(el('small', '', data.count.toLocaleString() + ' reviews on Google Maps'));
      var layout = section.querySelector('.stories-layout');
      var stack = el('div', 'story-stack');
      data.reviews.forEach(function (review, index) {
        var card = el('article', index === 0 ? 'story-featured' : 'story-compact');
        if (typeof review.rating === 'number') card.append(el('div', 'story-stars', '\u2605 ' + review.rating + ' / 5'));
        card.append(el('blockquote', '', (review.text || review.originalText || {}).text || ''));
        var person = el('div', 'story-person'), author = review.authorAttribution || {};
        if (safeUrl(author.photoUri)) {
          var photo = el('img', 'story-avatar'); photo.src = safeUrl(author.photoUri);
          photo.alt = author.displayName || ''; photo.loading = 'lazy'; person.append(photo);
        }
        var details = el('div');
        details.append(link(author.displayName || 'Google reviewer', author.uri));
        details.append(el('small', '', review.relativePublishTimeDescription || ''));
        if (review.visitDate) details.append(el('small', '', 'Visited: ' + review.visitDate.year + '-' + review.visitDate.month));
        person.append(details); card.append(person);
        card.append(link('View review on Google Maps', review.googleMapsUri || data.url));
        if (index === 0) layout.append(card); else stack.append(card);
      });
      if (stack.childElementCount) layout.append(stack);
      var footer = section.querySelector('.stories-footer');
      footer.append(link('Read more reviews on Google Maps', data.url));
      (data.attributions || []).forEach(function (item) { footer.append(link(item.provider, item.providerUri)); });
      section.hidden = false;
    } catch (_) { /* Keep unavailable reviews hidden; never substitute sample reviews. */ }
  }
  // Fetch only when a visitor approaches the section, avoiding unnecessary paid requests.
  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      if (entries.some(function (entry) { return entry.isIntersecting; })) { observer.disconnect(); load(); }
    }, { rootMargin: '400px' });
    observer.observe(document.getElementById('website-reviews-anchor'));
  } else load();
})();
