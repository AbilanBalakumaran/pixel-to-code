const MAX_OPENING_LENGTH = 600;

export function normalizeOpeningVariants(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const variants = [];
  for (const item of value) {
    const text = String(item || '').replace(/\s+/gu, ' ').trim().slice(0, MAX_OPENING_LENGTH);
    const key = text.toLocaleLowerCase('en-US').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (!text || !key || seen.has(key)) continue;
    seen.add(key);
    variants.push(text);
    if (variants.length === 5) break;
  }
  return variants;
}

export function applyOpeningVariant(script, openingVariants, selectedIndex) {
  const text = String(script || '').trim();
  const variants = normalizeOpeningVariants(openingVariants);
  const replacement = variants[Number(selectedIndex)];
  const currentIndex = variants.findIndex((_variant, index) => isOpeningVariantSelected(text, variants, index));
  const currentOpening = variants[currentIndex];
  if (!text || !replacement || !currentOpening) return text;
  if (replacement === currentOpening) return text;
  const flexiblePrefix = currentOpening.split(/\s+/u).map((word) => word.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')).join('\\s+');
  return text.replace(new RegExp(`^${flexiblePrefix}`, 'u'), () => replacement).trim();
}

export function isOpeningVariantSelected(script, openingVariants, selectedIndex) {
  const variants = normalizeOpeningVariants(openingVariants);
  const opening = variants[Number(selectedIndex)];
  const text = String(script || '').replace(/\s+/gu, ' ').trim();
  return Boolean(opening && text.startsWith(opening));
}
