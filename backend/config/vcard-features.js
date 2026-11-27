const VCARD_FEATURES = Object.freeze([
  { key: "basic-details", label: "Basic Details" },
  { key: "business-hours", label: "Business Hours" },
  { key: "qrcode-customize", label: "Customize QR Code" },
  // This is an add-on to QR customisation, not a separate public section.
  // Keeping it as an entitlement lets plans grant logo branding selectively.
  { key: "qrcode-logo", label: "QR Code Logo" },
  { key: "services", label: "Services" },
  { key: "products", label: "Products" },
  { key: "instagram-embed", label: "InstaEmbed" },
  { key: "galleries", label: "Galleries" },
  { key: "blogs", label: "Blogs" },
  { key: "testimonials", label: "Testimonials" },
  { key: "iframes", label: "Iframes" },
  { key: "appointments", label: "Appointments" },
  { key: "social-links", label: "Social links - Website" },
  { key: "custom-links", label: "Custom Links" },
  { key: "banners", label: "Banner" },
  { key: "advanced", label: "Advanced" },
  { key: "custom-fonts", label: "Fonts" },
  { key: "seo", label: "SEO" },
  { key: "privacy-policy", label: "Privacy Policy" },
  { key: "term-condition", label: "Terms & Conditions" },
  { key: "manage-section", label: "Manage Section" },
]);

const VCARD_FEATURE_KEYS = new Set(VCARD_FEATURES.map((feature) => feature.key));
const VCARD_ITEM_LIMIT_KEYS = new Set(['social-links', 'blogs', 'services', 'products', 'galleries', 'testimonials']);

function normalizePlanFeatures(value) {
  if (Array.isArray(value)) {
    return { benefits: value.map(String), vcardFeatures: ["basic-details"], templateIds: [], itemLimits: {}, isPublic: true };
  }
  const input = value && typeof value === "object" ? value : {};
  const itemLimits = {};
  const rawLimits = input.itemLimits && typeof input.itemLimits === 'object' && !Array.isArray(input.itemLimits) ? input.itemLimits : {};
  for (const key of VCARD_ITEM_LIMIT_KEYS) {
    const limit = Number(rawLimits[key]);
    if (rawLimits[key] !== '' && rawLimits[key] !== null && rawLimits[key] !== undefined && Number.isInteger(limit) && limit >= 0 && limit <= 1000) itemLimits[key] = limit;
  }
  return {
    benefits: Array.isArray(input.benefits) ? input.benefits.map(String) : [],
    vcardFeatures: Array.isArray(input.vcardFeatures)
      ? Array.from(new Set(input.vcardFeatures.map(String).filter((key) => VCARD_FEATURE_KEYS.has(key))))
      : ["basic-details"],
    templateIds: Array.isArray(input.templateIds)
      ? Array.from(new Set(input.templateIds.map(Number).filter((id) => Number.isInteger(id) && id > 0)))
      : [],
    itemLimits,
    isPublic: input.isPublic !== false,
  };
}

module.exports = { VCARD_FEATURES, VCARD_FEATURE_KEYS, VCARD_ITEM_LIMIT_KEYS, normalizePlanFeatures };
