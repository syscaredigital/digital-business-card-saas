(function () {
  'use strict';
  var config = window.SyncVCardTemplateConfig = {
    theme: 'syscare-classic',
    demo: {
      title: 'Alex Morgan', companyName: 'SysCare',
      description: 'Reliable technology support that keeps your business moving.',
      email: 'hello@syscare.lk', phone: '+94 77 645 6888',
      websiteUrl: 'https://example.com', address: 'Colombo, Sri Lanka',
      avatarUrl: '../../public/assets/images/corporate-classic/photo-1560250097-0b93528c311a.jpg',
      coverImageUrl: '../../public/assets/images/technology-classic/photo-1552664730-d307ca884978.jpg',
      socialLinks: [{label:'LinkedIn',url:'https://linkedin.com'},{label:'Facebook',url:'https://facebook.com'}],
      sections: {
        'basic-details': 'IT Services & Support',
        services: 'Managed IT Support | Proactive help for your business systems.\nCloud Solutions | Secure access to your work from anywhere.\nCybersecurity | Practical protection for your people and data.',
        appointments: 'IT Consultation | 30\nSupport Planning | 45',
        galleries: 'Service desk | ../../public/assets/images/technology-classic/photo-1522071820081-009f0129c71c.jpg\nSecure systems | ../../public/assets/images/technology-classic/photo-1516321318423-f06f85e504b3.jpg',
        products: 'Managed Support | Responsive technical assistance\nCloud Setup | Secure cloud migration and setup',
        testimonials: 'Fast, clear and dependable support. | Happy Client | Customer\\nProfessional advice and reliable ongoing support. | Business Owner | Customer',
        'business-hours': 'Monday | 09:00 AM - 05:00 PM\nTuesday | 09:00 AM - 05:00 PM\nWednesday | 09:00 AM - 05:00 PM\nThursday | 09:00 AM - 05:00 PM\nFriday | 09:00 AM - 05:00 PM\nSaturday | Closed\nSunday | Closed'
      }
    }
  };
  config.theme = 'syscare-classic';
  config.demo.title = 'Alex Morgan';
  config.demo.companyName = 'SysCare';
  config.demo.sections.blogs = 'Building a connected business | Practical ideas for better customer experiences | https://example.com/insights\nA smarter first impression | Make every introduction count | https://example.com/news';
  // The shared renderer calls decorate for every template; keep this hook explicit.
  config.decorate = function () {};
  config.afterRender = function (root, card, isDemo) {
    // The base renderer does not include these sections in every legacy demo
    // payload. Keep the SysCare demo's five carousel areas present without
    // fabricating content for live cards.
    if (isDemo) {
      var demoSections = config.demo.sections || {};
      function addDemoSection(selector, className, title, content, renderItem) {
        if (root.querySelector(selector) || !content) return;
        var section = document.createElement('section');
        section.className = 'final-section syscare-demo-section';
        section.innerHTML = '<h2 class="final-section-title">' + title + '</h2>';
        var track = document.createElement('div');
        track.className = className;
        content.split(/\\r?\\n/).map(function (line) { return line.trim(); }).filter(Boolean).forEach(function (line) {
          track.appendChild(renderItem(line));
        });
        section.appendChild(track);
        var footer = root.querySelector('.final-footer');
        root.insertBefore(section, footer || null);
      }
      addDemoSection('.final-gallery', 'final-gallery', 'Gallery', demoSections.galleries, function (line) {
        var figure = document.createElement('figure');
        figure.textContent = line.split('|')[0].trim();
        return figure;
      });
      addDemoSection('.final-testimonials', 'final-testimonials', 'Testimonials', demoSections.testimonials, function (line) {
        var values = line.split('|').map(function (value) { return value.trim(); });
        var quote = document.createElement('blockquote');
        quote.className = 'final-quote';
        var message = document.createElement('p');
        message.textContent = values[0] || '';
        var footer = document.createElement('footer');
        footer.textContent = [values[1], values[2]].filter(Boolean).join(' · ');
        quote.append(message, footer);
        return quote;
      });
    }
    // Give credentials and professional details the full card width instead of
    // squeezing them into the column reserved beside the portrait.
    var nameBlock = root.querySelector('.final-name-block');
    if (nameBlock) {
      var details = document.createElement('div');
      details.className = 'syscare-professional-details';
      ['.final-qualifications', '.final-role', '.final-company'].forEach(function (selector) {
        var item = nameBlock.querySelector(selector);
        if (item) details.appendChild(item);
      });
      if (details.children.length) nameBlock.after(details);
    }
    var icons = {
      Website: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a18 18 0 0 1 0 18 18 18 0 0 1 0-18Z"/>',
      Location: '<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>'
    };
    root.querySelectorAll('.final-contact-item').forEach(function (item) {
      var label = item.querySelector('small'), icon = item.querySelector('.final-contact-icon');
      if (label && icon && icons[label.textContent]) icon.innerHTML = '<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[label.textContent] + '</svg>';
    });
    root.querySelectorAll('.corporate-review-controls').forEach(function (node) { node.remove(); });
    root.querySelectorAll('.final-quote').forEach(function (node) { node.hidden = false; });
    var blog = root.querySelector('[data-feature-key="blogs"]');
    if (blog) {
      var track = document.createElement('div');
      track.className = 'syscare-blog-track';
      Array.from(blog.querySelectorAll('.final-extra-item')).forEach(function (item) { track.appendChild(item); });
      blog.appendChild(track);
    }
    // The base VCard renderer outputs Services and Products as the first
    // two .final-card-grid elements; it does not add data-classic-section
    // attributes to those sections.
    var cardGrids = root.querySelectorAll('.final-card-grid');
    var collections = [
      [cardGrids[0] || null, 'Services'],
      [cardGrids[1] || null, 'Products'],
      [root.querySelector('.final-gallery'), 'Gallery'],
      [root.querySelector('.final-testimonials'), 'Testimonials'],
      [root.querySelector('.syscare-blog-track'), 'Blogs']
    ];
    collections.forEach(function (collection, index) {
      var track = collection[0];
      if (!track || !track.children.length) return;
      var slides = Array.from(track.children);
      track.classList.add('syscare-carousel');
      track.id = 'syscare-carousel-' + index;
      track.tabIndex = 0;
      track.setAttribute('role', 'region');
      track.setAttribute('aria-roledescription', 'carousel');
      track.setAttribute('aria-label', collection[1]);
      track.removeAttribute('aria-live');
      slides.forEach(function (slide, i) {
        slide.setAttribute('role', 'group');
        slide.setAttribute('aria-roledescription', 'slide');
        slide.setAttribute('aria-label', (i + 1) + ' of ' + slides.length);
      });
      if (slides.length === 1) { track.classList.add('is-single'); return; }
      var controls = document.createElement('div'), counter = document.createElement('span');
      controls.className = 'syscare-carousel-controls';
      counter.setAttribute('aria-live', 'off');
      var current = 0;
      function go(index) {
        var slide = slides[Math.max(0, Math.min(slides.length - 1, index))];
        track.scrollTo({ left: slide.offsetLeft - slides[0].offsetLeft,
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
      var previous = document.createElement('button'), next = document.createElement('button');
      [previous, next].forEach(function (button, i) {
        button.type = 'button'; button.textContent = i ? '\u2192' : '\u2190';
        button.setAttribute('aria-label', (i ? 'Next ' : 'Previous ') + collection[1].toLowerCase());
        button.setAttribute('aria-controls', track.id);
        button.addEventListener('click', function () { go(current + (i ? 1 : -1)); });
      });
      function update() {
        var nearest = Infinity;
        slides.forEach(function (slide, i) {
          var distance = Math.abs(slide.offsetLeft - slides[0].offsetLeft - track.scrollLeft);
          if (distance < nearest) { nearest = distance; current = i; }
        });
        counter.textContent = (current + 1) + ' / ' + slides.length;
        previous.disabled = current === 0; next.disabled = current === slides.length - 1;
      }
      var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
      var paused = motion.matches, hovered = false, touching = false;
      var pause = document.createElement('button');
      pause.type = 'button'; pause.className = 'syscare-carousel-pause';
      pause.setAttribute('aria-controls', track.id);
      function showPlayback() {
        pause.textContent = paused ? 'Play' : 'Pause';
        pause.setAttribute('aria-label', (paused ? 'Play ' : 'Pause ') + collection[1].toLowerCase() + ' slideshow');
      }
      pause.addEventListener('click', function () { paused = !paused; showPlayback(); });
      motion.addEventListener('change', function (event) { if (event.matches) { paused = true; showPlayback(); } });
      controls.append(previous, counter, pause, next); track.after(controls);
      var section = track.parentElement;
      section.addEventListener('mouseenter', function () { hovered = true; });
      section.addEventListener('mouseleave', function () { hovered = false; });
      track.addEventListener('touchstart', function () { touching = true; }, { passive: true });
      track.addEventListener('touchend', function () { touching = false; }, { passive: true });
      track.addEventListener('touchcancel', function () { touching = false; }, { passive: true });
      var rotation = window.setInterval(function () {
        if (!track.isConnected) { window.clearInterval(rotation); return; }
        if (paused || hovered || touching || document.hidden || section.contains(document.activeElement)) return;
        go((current + 1) % slides.length);
      }, 5000);
      showPlayback();
      track.addEventListener('scroll', update, { passive: true });
      track.addEventListener('keydown', function (event) {
        if (event.target !== track) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault(); go(current + (event.key === 'ArrowRight' ? 1 : -1));
        }
      });
      update();
    });
  };
}());
