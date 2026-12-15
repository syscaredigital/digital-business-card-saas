(function () {
  'use strict';
  var trainerPhotos = {
    'photo-1556761175-b413da4baf72': true,
    'photo-1544716278-ca5e3f4abd8c': true,
    'photo-1524178232363-1fb2b075b655': true,
    'photo-1456324504439-367cee3b3c32': true,
    'photo-1567427017947-545c5f8d16ad': true,
    'photo-1517048676732-d65bc937f952': true,
    'photo-1544531586-fde5298cdd40': true,
    'photo-1500648767791-00dcc994a43e': true
  };
  function photo(id) {
    var folder = trainerPhotos[id] ? 'trainer-classic' : 'creative-classic';
    return '../../public/assets/images/' + folder + '/' + id + '.jpg';
  }
  var c = window.SyncVCardTemplateConfig;
  if (!c) return;
  c.theme = 'teachers-tutors';
  c.demo = Object.assign({}, c.demo, {
    title: 'Chathuranga Perera', companyName: 'Nexora Education', description: 'Passionate tutor helping you learn, grow and achieve your goals with practical knowledge.', email: 'abc@email.com', phone: '077 123 4567', websiteUrl: 'https://mywebsite.com', address: '123, a road, city',
    avatarUrl: photo('photo-1500648767791-00dcc994a43e'), coverImageUrl: photo('photo-1556761175-b413da4baf72'),
    socialLinks: [{label:'Facebook',url:'https://facebook.com'},{label:'X',url:'https://x.com'},{label:'Instagram',url:'https://instagram.com'},{label:'YouTube',url:'https://youtube.com'}],
    sections: Object.assign({}, c.demo.sections, {
      'basic-details':'B.Sc. (Hons)\nTutor',
      services:'Study Materials | '+photo('photo-1544716278-ca5e3f4abd8c')+'\nVideo Courses | '+photo('photo-1524178232363-1fb2b075b655')+'\nE-Books Library | '+photo('photo-1456324504439-367cee3b3c32')+'\nPractise & Tests | '+photo('photo-1567427017947-545c5f8d16ad'),
      products:'Tab | 45$ | '+photo('photo-1561154464-82e9adf32764')+'\nModem | 50$ | '+photo('photo-1550745165-9bc0b252726f')+'\nHeadset | 25$ | '+photo('photo-1574717024653-61fd2cf4d44d')+'\nPointer | 10$ | '+photo('photo-1611162617474-5b21e879e113'),
      galleries:'Classroom | '+photo('photo-1517048676732-d65bc937f952')+'\nComputer lab | '+photo('photo-1550745165-9bc0b252726f')+'\nTeaching session | '+photo('photo-1524178232363-1fb2b075b655')+'\nTutor portrait | '+photo('photo-1494790108377-be9c29b29330')+'\nLearning technology | '+photo('photo-1561070791-2526d30994b5')+'\nOnline study | '+photo('photo-1574717024653-61fd2cf4d44d')+'\nLecture hall | '+photo('photo-1544531586-fde5298cdd40')+'\nEducation campus | '+photo('photo-1531058020387-3be344556be6'),
      appointments:'Consultation | 30\nPrivate lesson | 60\nOnline tutoring | 45',
      testimonials:'Excellent | Sample Student | Student | '+photo('photo-1507003211169-0a1dd7228f2d')+'\nInformative | Sample Parent | Parent | '+photo('photo-1494790108377-be9c29b29330')+'\nSkillful | Sample Learner | Student | '+photo('photo-1500640767791-00dcc994a43e'),
      'business-hours':'Monday | 10:30 AM - 07:00 PM\nTuesday | 10:30 AM - 07:00 PM\nWednesday | 10:30 AM - 02:30 PM\nThursday | 10:30 AM - 07:00 PM\nFriday | 10:30 AM - 02:30 PM\nSaturday | Closed\nSunday | Closed',
      blogs:'Core Banking System Upgrade | '+photo('photo-1544716278-ca5e3f4abd8c')+'\nMonthly Board Meeting | '+photo('photo-1524178232363-1fb2b075b655')+'\nInsurance Solutions Presentation | '+photo('photo-1567427017947-545c5f8d16ad')
    })
  });
  c.decorate = function (root, card, isDemo) {
    // Normalize any legacy/demo avatar URLs supplied by cached or saved VCard data.
    root.querySelectorAll('img[src*="photo-1500648767791-00dcc994a43e.jpg"]').forEach(function (image) {
      image.src = photo('photo-1500648767791-00dcc994a43e');
    });
    var footer=root.querySelector('.final-footer'), sections=Array.from(root.querySelectorAll(':scope > .final-section'));
    ['Contact','Our Services','Gallery','Products','Make an Appointment','Testimonials','Business Hours','QR Code','Enquiries'].forEach(function (title) {
      var section=sections.find(function (node) { return node.querySelector('h2').textContent===title; });
      if(section) { section.dataset.classicSection=title.toLowerCase().replace(/ /g,'-'); root.insertBefore(section,footer); }
    });
    var blogs=root.querySelector('[data-feature-key="blogs"]');
    if(blogs) {
      blogs.dataset.classicSection='blogs'; blogs.querySelector('h2').textContent='Blogs';
      blogs.querySelectorAll('.final-extra-item').forEach(function(item){var image=item.querySelector('img'),title=item.querySelector('p');if(title&&image)image.alt=title.textContent;});
      blogs.querySelectorAll('.final-extra-item').forEach(function(item){var p=item.querySelector('p');if(!p)return;var arrow=document.createElement('span');arrow.className='teachers-blog-arrow';arrow.textContent='›';item.appendChild(arrow);});
    }
    var address=root.querySelector('div.final-contact-item');
    if(address && card.address) { var link=document.createElement('a'); link.className=address.className; link.href='https://maps.google.com/?q='+encodeURIComponent(card.address); link.target='_blank'; link.rel='noopener noreferrer'; link.append.apply(link,Array.from(address.childNodes)); address.replaceWith(link); }
    var hours=root.querySelector('.final-hours');
    if(hours) hours.querySelectorAll('div').forEach(function (row) { if(/closed/i.test(row.textContent)) row.classList.add('is-closed'); });
    root.querySelectorAll('.trainer-pagination').forEach(function (controls) { controls.remove(); });
    root.querySelectorAll('.final-gallery figure[hidden],.final-quote[hidden]').forEach(function (item) { item.hidden=false; });
    var qr=root.querySelector('.final-qr-panel'), avatar=root.querySelector('.final-avatar img');
    if(avatar) { var portrait=avatar.cloneNode(); portrait.className='teachers-qr-avatar'; portrait.alt='Profile photo'; qr.prepend(portrait); }
    var save=document.createElement('button'); save.type='button'; save.className='classic-save'; save.textContent='Save contact';
    var status=document.createElement('p'); status.className='classic-save-status'; status.setAttribute('role','status');
    save.addEventListener('click',function () { var trigger=document.querySelector('.vcard-save-trigger'); if(!isDemo && trigger) trigger.click(); else status.textContent='Contact saving becomes available when this VCard is published.'; });
    qr.append(save,status);
    var enquiry=root.querySelector('[data-classic-section="enquiries"]'), intro=document.createElement('p');
    intro.className='teachers-enquiry-intro'; intro.textContent='Have a question or need a quote? Fill out the form below, and let’s get started.'; enquiry.querySelector('h2').after(intro);
    root.querySelectorAll('.final-form input,.final-form select,.final-form textarea').forEach(function(input,index){
      if(input.closest('label')) return;
      var label=document.createElement('label'),caption=document.createElement('span');
      caption.textContent=({date:'Pick A Date',time:'Time',serviceName:'Service',meetingMode:'Meeting type',name:'Your name',email:'Email address',phone:'Phone number',notes:'Message / notes'}[input.name])||input.placeholder||input.name;
      input.id='teachers-field-'+index; label.htmlFor=input.id; input.before(label); label.append(caption,input);
    });
    var booking=root.querySelector('[data-vcard-appointment-form]'), date=booking&&booking.querySelector('input[name="date"]'), time=booking&&booking.querySelector('input[name="time"]');
    if(booking&&date&&time){
      var slotGroup=document.createElement('div'); slotGroup.className='teachers-time-slots'; slotGroup.setAttribute('role','group'); slotGroup.setAttribute('aria-label','Available appointment times');
      ['08:10','11:10','14:10','17:10'].forEach(function(value,index){var button=document.createElement('button');button.type='button';button.className='teachers-time-slot';button.textContent=['8:10 - 10:10','11:10 - 01:10','02:10 - 04:10','05:10 - 06:10'][index];button.addEventListener('click',function(){time.value=value;slotGroup.querySelectorAll('button').forEach(function(item){item.setAttribute('aria-pressed',String(item===button));});});slotGroup.appendChild(button);});
      date.before(slotGroup);
    }
    if(isDemo) footer.textContent='Template preview · Sample education profile · Sync E-Card';
  };
}());
