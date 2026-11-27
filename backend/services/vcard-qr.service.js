const QRCode = require('qrcode');

function qrOptions(value) {
  let input = value;
  if (typeof input === 'string') { try { input = JSON.parse(input); } catch (_) { input = {}; } }
  input = input && typeof input === 'object' ? input : {};
  const color = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
  const logo = typeof input.logo === 'string' && input.logo.length <= 400000 &&
    /^data:image\/(?:png|jpe?g|webp);base64,[a-z0-9+/=\s]+$/i.test(input.logo) ? input.logo.replace(/\s/g, '') : null;
  return {
    size: [256, 384, 512, 768, 1024].includes(Number(input.size)) ? Number(input.size) : 512,
    foreground: color(input.foreground, '#111827'),
    background: color(input.background, '#ffffff'),
    style: ['square', 'rounded', 'dots'].includes(input.style) ? input.style : 'square',
    logo,
  };
}

function renderQr(destination, value) {
  const options = qrOptions(value);
  const { modules } = QRCode.create(destination, { errorCorrectionLevel: 'H' });
  const count = modules.size, extent = count + 8, shapes = [];
  for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) {
    if (!modules.get(y, x)) continue;
    // Keep finder patterns square so decorative modules remain easy to scan.
    const finder = (x < 8 && y < 8) || (x >= count - 8 && y < 8) || (x < 8 && y >= count - 8);
    const px = x + 4, py = y + 4;
    shapes.push(!finder && options.style === 'dots'
      ? `<circle cx="${px + .5}" cy="${py + .5}" r=".48"/>`
      : `<rect x="${px}" y="${py}" width="1" height="1"${!finder && options.style === 'rounded' ? ' rx=".25"' : ''}/>`);
  }
  // A small background plate preserves contrast and scan reliability around the logo.
  const logoSize = 7;
  const logoX = (extent - logoSize) / 2;
  const logo = options.logo
    ? `<rect x="${logoX - .75}" y="${logoX - .75}" width="${logoSize + 1.5}" height="${logoSize + 1.5}" rx="1" fill="${options.background}"/><image href="${options.logo}" x="${logoX}" y="${logoX}" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${options.size}" height="${options.size}" viewBox="0 0 ${extent} ${extent}"><rect width="${extent}" height="${extent}" fill="${options.background}"/><g fill="${options.foreground}">${shapes.join('')}</g>${logo}</svg>`;
}

async function renderQrPng(destination, value) {
  // Rasterize the same artwork so colors, module style and quiet zone match SVG.
  return require('sharp')(Buffer.from(renderQr(destination, value))).png().toBuffer();
}

module.exports = { qrOptions, renderQr, renderQrPng };
