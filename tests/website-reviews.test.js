const { test } = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../backend/controllers/website-reviews.controller');

test('website reviews: disabled, successful and failed provider requests', async () => {
  const oldFetch = global.fetch;
  const oldKey = process.env.GOOGLE_PLACES_API_KEY;
  const oldId = process.env.GOOGLE_REVIEWS_PLACE_ID;
  function response() {
    return { headers: {}, code: 200, set(k,v) { this.headers[k]=v; },
      status(code) { this.code=code; return this; }, json(data) { this.body=data; return this; } };
  }
  try {
    delete process.env.GOOGLE_PLACES_API_KEY;
    let res = response();
    global.fetch = () => { throw new Error('Must not call Google when disabled'); };
    await handler({},res);
    assert.deepEqual(res.body, { configured: false });
    assert.equal(res.headers['Cache-Control'], 'no-store');
    process.env.GOOGLE_PLACES_API_KEY='test-private-key';
    process.env.GOOGLE_REVIEWS_PLACE_ID='test/place';
    global.fetch = async (url, options) => {
      assert.ok(url.endsWith('test%2Fplace'));
      assert.equal(options.headers['X-Goog-Api-Key'], 'test-private-key');
      return { ok: true, json: async () => ({rating:4.7,userRatingCount:24,reviews:Array(7).fill({text:{text:'Review'}})}) };
    };
    res=response(); await handler({},res);
    assert.equal(res.body.reviews.length,5);
    assert.equal(res.body.rating,4.7);
    assert.ok(!JSON.stringify(res.body).includes('test-private-key'));
    global.fetch=async()=>({ok:false});
    res=response(); await handler({},res); assert.equal(res.code,503);
    global.fetch=async()=>{throw new Error('sensitive provider error');};
    res=response(); await handler({},res); assert.equal(res.code,503);
    assert.ok(!JSON.stringify(res.body).includes('sensitive'));
  } finally {
    global.fetch=oldFetch;
    if(oldKey===undefined) delete process.env.GOOGLE_PLACES_API_KEY; else process.env.GOOGLE_PLACES_API_KEY=oldKey;
    if(oldId===undefined) delete process.env.GOOGLE_REVIEWS_PLACE_ID; else process.env.GOOGLE_REVIEWS_PLACE_ID=oldId;
  }
});
