(function () {
  'use strict';
  var c = window.SyncVCardTemplateConfig;
  if (!c) return;
  c.theme = 'teachers-tutors';
  c.demo = Object.assign({}, c.demo, {
    title: 'Chathuranga Perera', companyName: 'Nexora Education', description: 'Passionate tutor helping you learn, grow and achieve your goals with practical knowledge.', email: 'abc@email.com', phone: '077 123 4567', websiteUrl: 'https://mywebsite.com', address: '123, a road, city'
  });
}());
