const SVG_PALETTE = Object.freeze({ black: '#090909', dark: '#121214', white: '#f7f3ed', yellow: '#f4cf40', red: '#ef4658' });

export function fallbackVideoTitle(anime = '') {
  const series = String(anime || '').trim();
  return series ? `Why Fans Can't Agree About ${series}` : "The Video That Will Make You Love Anime";
}

function escapeXml(value) {
  return String(value || '').replace(/[<>&"']/g, (character) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[character]);
}

function wrapTitle(value, limit = 32) {
  const words = String(value || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && next.length > limit) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.length ? lines : ['Anime story'];
}

function safeImageDataUrl(value) {
  const url = String(value || '');
  if (!/^data:image\/(?:jpeg|jpg|png|webp);base64,[a-z\d+/=]+$/i.test(url)) {
    throw new TypeError('Les calques de miniature doivent être des images intégrées en base64.');
  }
  return url;
}

export function buildThumbnailSvg(images, { title, anime = '', brand = 'SukiAMV' } = {}) {
  const layers = Array.isArray(images) ? images.slice(0, 3).map(safeImageDataUrl) : [];
  if (!layers.length) throw new TypeError('Aucune image disponible pour la miniature.');
  const titleLines = wrapTitle(title || fallbackVideoTitle(anime));
  const titleMarkup = titleLines.map((line, index) => `<text x="72" y="${500 + index * 56}" class="headline" font-size="48" fill="${SVG_PALETTE.white}" font-family="Arial, Helvetica, sans-serif" font-weight="800">${escapeXml(line)}</text>`).join('');
  const imageMarkup = [
    `<image href="${layers[0]}" x="0" y="0" width="1280" height="720" preserveAspectRatio="xMidYMid slice"/>`,
    layers[1] ? `<image href="${layers[1]}" x="590" y="0" width="690" height="720" clip-path="url(#rightPanel)" preserveAspectRatio="xMidYMid slice"/>` : '',
    layers[2] ? `<image href="${layers[2]}" x="818" y="320" width="445" height="330" clip-path="url(#insetPanel)" preserveAspectRatio="xMidYMid slice"/>` : '',
  ].filter(Boolean).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720" role="img" aria-label="${escapeXml(title || fallbackVideoTitle(anime))}">
<defs>
  <linearGradient id="shade" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#090909" stop-opacity=".28"/><stop offset=".48" stop-color="#090909" stop-opacity=".12"/><stop offset="1" stop-color="#090909" stop-opacity=".94"/></linearGradient>
  <linearGradient id="headlineWash" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#090909" stop-opacity=".94"/><stop offset=".76" stop-color="#090909" stop-opacity=".58"/><stop offset="1" stop-color="#090909" stop-opacity="0"/></linearGradient>
  <linearGradient id="brand" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f4cf40"/><stop offset="1" stop-color="#ef4658"/></linearGradient>
  <clipPath id="rightPanel"><path d="M720 0H1280V720H600L765 410L690 170Z"/></clipPath>
  <clipPath id="insetPanel"><path d="M850 340H1245V625H850Z"/></clipPath>
  <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="5"/><feOffset dy="3"/><feComponentTransfer><feFuncA type="linear" slope=".78"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>
<rect width="1280" height="720" fill="${SVG_PALETTE.black}"/>
${imageMarkup}
<rect width="1280" height="720" fill="url(#shade)"/>
  <path d="M720 0L690 170L765 410L600 720" fill="none" stroke="${SVG_PALETTE.black}" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M720 0L690 170L765 410L600 720" fill="none" stroke="${SVG_PALETTE.yellow}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M720 0L690 170L765 410L600 720" fill="none" stroke="${SVG_PALETTE.red}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  ${layers[2] ? '<path d="M850 340H1245V625H850Z" fill="none" stroke="#090909" stroke-width="20"/><path d="M850 340H1245V625H850Z" fill="none" stroke="#f4cf40" stroke-width="9"/>' : ''}
<rect x="0" y="365" width="940" height="355" fill="url(#headlineWash)"/>
<rect x="72" y="436" width="95" height="8" rx="4" fill="url(#brand)"/>
<text x="72" y="407" fill="${SVG_PALETTE.yellow}" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="700" letter-spacing="3">${escapeXml(anime || 'ANIME STORY').toUpperCase()}</text>
<g filter="url(#shadow)">${titleMarkup}</g>
<g transform="translate(1000 38)">
  <rect width="232" height="58" rx="9" fill="#090909" fill-opacity=".86" stroke="url(#brand)" stroke-width="3"/>
  <circle cx="27" cy="29" r="10" fill="${SVG_PALETTE.yellow}"/><circle cx="27" cy="29" r="4" fill="${SVG_PALETTE.red}"/>
  <text x="48" y="38" fill="${SVG_PALETTE.white}" font-family="Arial, Helvetica, sans-serif" font-size="24" font-weight="800" letter-spacing="1">${escapeXml(brand)}</text>
</g>
</svg>`;
}
