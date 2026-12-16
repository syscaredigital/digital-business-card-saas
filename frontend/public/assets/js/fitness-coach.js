(function () {
  'use strict';
  var base = '../../public/assets/images/trainer-classic/';
  var image = function (name) { return base + name; };
  var c = window.SyncVCardTemplateConfig = {
    theme: 'fitness-coach',
    demo: {
      title: 'Samuel Rashford', companyName: 'Fitness trainer', description: 'Helping busy people build strength without living in the gym',
      email: 'abc@email.com', phone: '077 123 4567', websiteUrl: 'https://mywebsite.com', address: '123, a road, city',
      qualifications: 'NASM-CPT, ACE-CPT',
      avatarUrl: image('photo-1500648767791-00dcc994a43e.jpg'), coverImageUrl: image('photo-1556761175-b413da4baf72.jpg'),
      socialLinks: [{label:'Facebook',url:'https://facebook.com'},{label:'Instagram',url:'https://instagram.com'},{label:'X',url:'https://x.com'},{label:'LinkedIn',url:'https://linkedin.com'}],
      sections: {
        'basic-details':'Fitness trainer',
        services:'Core Training\nPersonal Training\nSmall Group Training\nFitness Assessments',
        products:'Kettlebell | 20$ | '+image('photo-1567427017947-545c5f8d16ad.jpg')+'\nStrength Set | 40$ | '+image('photo-1544716278-ca5e3f4abd8c.jpg')+'\nTreadmill | 500$ | '+image('photo-1551836022-d5d88e9218df.jpg')+'\nHome Gym | 400$ | '+image('photo-1517048676732-d65bc937f952.jpg')+'\nDumbbells | 25$ | '+image('photo-1524178232363-1fb2b075b655.jpg'),
        galleries:'Training session | '+image('photo-1517048676732-d65bc937f952.jpg')+'\nStrength coaching | '+image('photo-1551836022-d5d88e9218df.jpg')+'\nGroup workout | '+image('photo-1544531586-fde5298cdd40.jpg')+'\nGym floor | '+image('photo-1524178232363-1fb2b075b655.jpg')+'\nRunning session | '+image('photo-1544716278-ca5e3f4abd8c.jpg')+'\nPersonal coaching | '+image('photo-1517048676732-d65bc937f952.jpg')+'\nWeight training | '+image('photo-1551836022-d5d88e9218df.jpg')+'\nCoach portrait | '+image('photo-1500648767791-00dcc994a43e.jpg'),
        appointments:'Personal Training | 60\nFitness Assessment | 30\nSmall Group Training | 60',
        testimonials:'Samuel helped me build strength and stay consistent. The plan fits my busy schedule perfectly. | Shriyans Garg | Client | '+image('photo-1507003211169-0a1dd7228f2d.jpg'),
        'business-hours':'Monday | 06:30 AM - 08:30 PM\nTuesday | 06:30 AM - 08:30 PM\nWednesday | 06:30 AM - 08:30 PM\nThursday | 06:30 AM - 08:30 PM\nFriday | 06:30 AM - 08:30 PM\nSaturday | 06:30 AM - 08:30 PM\nSunday | 06:30 AM - 08:30 PM',
        blogs:'Full Body Workout Routine | '+image('photo-1551836022-d5d88e9218df.jpg')
      }
    }
  };
  c.decorate = function (root, card, isDemo) {
    var footer = root.querySelector('.final-footer');
    var wanted = ['Contact','Our Services','Products','Gallery','Make an Appointment','Blog','Testimonials','Business Hours','QR Code','Enquiries'];
    wanted.forEach(function (title) {
      var node = Array.from(root.querySelectorAll(':scope > .final-section, :scope > .final-extra-section')).find(function (section) {
        var h = section.querySelector('h2'); return h && h.textContent.trim() === title;
      });
      if (!node) return;
      node.dataset.classicSection = title.toLowerCase().replace(/ /g,'-');
      if (title === 'Blog') { node.dataset.classicSection = 'blogs'; node.querySelector('h2').textContent = 'Blogs'; }
      root.insertBefore(node, footer);
    });
    var blog = root.querySelector('[data-classic-section="blogs"]');
    if (blog) blog.querySelectorAll('.final-extra-item').forEach(function (item) { item.classList.add('fitness-blog-card'); });
    var gallery = root.querySelector('[data-classic-section="gallery"] .final-gallery');
    if (gallery) gallery.setAttribute('aria-label','Fitness training gallery');
    var hours = root.querySelector('[data-classic-section="business-hours"] .final-hours');
    if (hours) {
      var rows = Array.from(hours.querySelectorAll(':scope > div'));
      rows.forEach(function(row){var day=row.querySelector('strong'),range=row.querySelector('span');if(day){row.title=(day.textContent||'')+' '+(range&&range.textContent||'');row.setAttribute('aria-label',row.title);day.textContent=(day.textContent||'').slice(0,1);}});
      if (rows.length) {var rangeText=rows[0].querySelector('span');var line=document.createElement('p');line.className='fitness-opening-times';line.innerHTML='<span>From</span><strong>'+(rangeText?rangeText.textContent.split('-')[0].trim():'06:30 AM')+'</strong><span>To</span><strong>'+(rangeText?rangeText.textContent.split('-').slice(1).join('-').trim():'08:30 PM')+'</strong>';hours.after(line);}
    }
    var qr = root.querySelector('.final-qr-panel');
    var portrait = root.querySelector('.final-avatar img');
    if (qr && portrait) { var mini = portrait.cloneNode(); mini.className='fitness-qr-avatar'; mini.alt='Trainer portrait'; qr.prepend(mini); }
    if (qr) {
      var save = document.createElement('button'); save.type='button'; save.className='classic-save'; save.textContent='Save contact';
      var status = document.createElement('p'); status.className='classic-save-status'; status.setAttribute('role','status');
      save.addEventListener('click',function(){var trigger=document.querySelector('.vcard-save-trigger');if(!isDemo&&trigger)trigger.click();else status.textContent='Contact saving becomes available when this VCard is published.';});
      qr.append(save,status);
    }
    var booking = root.querySelector('[data-vcard-appointment-form]');
    var enquirySubmit = root.querySelector('[data-classic-section="enquiries"] .submit-button');
    if (enquirySubmit) enquirySubmit.textContent = 'Submit enquiry';
    var time = booking && booking.querySelector('input[name="time"]');
    if (booking && time) {
      var slots = document.createElement('div'); slots.className='fitness-time-slots'; slots.setAttribute('role','group'); slots.setAttribute('aria-label','Available appointment times');
      ['06:30','08:30','10:30','16:30','18:30','20:30'].forEach(function(value){
        var button=document.createElement('button');button.type='button';button.textContent=new Date('2000-01-01T'+value+':00').toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
        button.addEventListener('click',function(){time.value=value;time.dispatchEvent(new Event('change',{bubbles:true}));slots.querySelectorAll('button').forEach(function(b){b.setAttribute('aria-pressed',String(b===button));});});slots.append(button);
      });
      time.before(slots); time.classList.add('fitness-native-time');
    }
    root.querySelectorAll('.final-form input,.final-form textarea,.final-form select').forEach(function (field,index) {
      if (field.closest('label')) return;
      var label=document.createElement('label'),caption=document.createElement('span');caption.textContent=({date:'Select a date',time:'Choose a time',serviceName:'Training service',meetingMode:'Meeting type'}[field.name])||field.placeholder||field.name;
      field.id='fitness-field-'+index;label.htmlFor=field.id;field.before(label);label.append(caption,field);
    });
    var address = root.querySelector('[data-classic-section="contact"] div.final-contact-item');
    if (address && card.address) {var map=document.createElement('a');map.className=address.className;map.href='https://maps.google.com/?q='+encodeURIComponent(card.address);map.target='_blank';map.rel='noopener noreferrer';map.append.apply(map,Array.from(address.childNodes));address.replaceWith(map);}
    var contacts = root.querySelector('[data-classic-section="contact"] .final-contact-grid');
    if (contacts) {
      var contactItems = Array.from(contacts.children);
      contactItems.forEach(function(item){var href=item.getAttribute('href')||'';var kind=href.indexOf('tel:')===0?'phone':href.indexOf('mailto:')===0?'email':href.indexOf('maps.google.com')>0?'address':href.indexOf('http')===0?'website':'address';item.dataset.contactKind=kind;var icon=item.querySelector('.final-contact-icon');if(icon)icon.textContent='';});
      ['phone','website','email','address'].forEach(function(kind){var item=contactItems.find(function(node){return node.dataset.contactKind===kind;});if(item)contacts.appendChild(item);});
    }
    if (isDemo && footer) footer.textContent='Fitness Coach template preview · Sync E-Card';
  };
  c.afterRender = function (root) {
    var blog = root.querySelector('[data-feature-key="blogs"]');
    if (blog) {
      blog.dataset.classicSection = 'blogs';
      var heading = blog.querySelector('h2'); if (heading) heading.textContent = 'Blogs';
      blog.querySelectorAll('.final-extra-item').forEach(function(item){item.classList.add('fitness-blog-card');});
      var next = root.querySelector('[data-classic-section="testimonials"]') || root.querySelector('.final-footer');
      if (next) root.insertBefore(blog,next);
    }
  };
}());
