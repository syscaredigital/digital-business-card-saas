// Website-only integration. Never accept a place ID or API key from visitors.
module.exports = async function websiteReviews(req, res) {
  res.set('Cache-Control', 'no-store');
  const key = process.env.GOOGLE_PLACES_API_KEY;
  const placeId = process.env.GOOGLE_REVIEWS_PLACE_ID;
  if (!key || !placeId) return res.json({ configured: false });
  try {
    const response = await fetch('https://places.googleapis.com/v1/places/' + encodeURIComponent(placeId), {
      headers: {
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'displayName,rating,userRatingCount,googleMapsUri,reviews,attributions'
      },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('Places request failed');
    const place = await response.json();
    return res.json({ configured: true, name: place.displayName?.text || '',
      rating: place.rating, count: place.userRatingCount || 0, url: place.googleMapsUri,
      reviews: Array.isArray(place.reviews) ? place.reviews.slice(0, 5) : [],
      attributions: place.attributions || [] });
  } catch (_) {
    // Do not expose provider responses or credentials to visitors or logs.
    return res.status(503).json({ message: 'Google reviews are temporarily unavailable.' });
  }
};
