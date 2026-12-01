// SVG & embedded CSS (@keyframes + animation) non-destructive parser

export function splitTopLevelCommas(str) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

export function splitTopLevelSpaces(str) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (/\s/.test(ch) && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

export function parseTimeSeconds(token) {
  if (!token) return null;
  const m = token.match(/^(-?\d*\.?\d+)(ms|s)$/i);
  if (!m) return null;
  const val = parseFloat(m[1]);
  return m[2].toLowerCase() === 'ms' ? val / 1000 : val;
}

/**
 * Parse a single CSS `animation` value item (e.g. `wukongPose3JumpShow 0.51s steps(1, end) 6.55s forwards`)
 */
export function parseSingleAnimation(raw) {
  const tokens = splitTopLevelSpaces(raw.trim());
  const result = {
    raw: raw.trim(),
    name: '',
    duration: 0,
    delay: 0,
    timing: 'ease',
    iterationCount: '1',
    direction: 'normal',
    fillMode: 'none'
  };

  const times = [];
  const fillModes = new Set(['none', 'forwards', 'backwards', 'both']);
  const directions = new Set(['normal', 'reverse', 'alternate', 'alternate-reverse']);
  const basicTimings = new Set(['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'step-start', 'step-end']);

  for (const tok of tokens) {
    const t = parseTimeSeconds(tok);
    if (t !== null) {
      times.push(t);
      continue;
    }
    const low = tok.toLowerCase();
    if (low === 'infinite' || /^\d+(\.\d+)?$/.test(tok)) {
      result.iterationCount = low;
      continue;
    }
    if (fillModes.has(low)) {
      result.fillMode = low;
      continue;
    }
    if (directions.has(low)) {
      result.direction = low;
      continue;
    }
    if (basicTimings.has(low) || low.startsWith('cubic-bezier(') || low.startsWith('steps(')) {
      result.timing = tok;
      continue;
    }
    if (!result.name && !['running', 'paused'].includes(low)) {
      result.name = tok;
    }
  }

  if (times.length >= 1) result.duration = times[0];
  if (times.length >= 2) result.delay = times[1];
  return result;
}

export function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/**
 * Parse CSS inside `<style>` into { keyframes: Map, rules: Array }
 */
export function parseCssText(cssText) {
  const clean = stripCssComments(cssText || '');
  const keyframes = new Map();
  const rules = [];

  let i = 0;
  const len = clean.length;

  function readUntilBrace() {
    let out = '';
    while (i < len && clean[i] !== '{') {
      out += clean[i++];
    }
    return out.trim();
  }

  function readBlock() {
    if (clean[i] !== '{') return '';
    i++; // skip '{'
    let depth = 1;
    let out = '';
    while (i < len && depth > 0) {
      if (clean[i] === '{') depth++;
      else if (clean[i] === '}') {
        depth--;
        if (depth === 0) {
          i++;
          break;
        }
      }
      out += clean[i++];
    }
    return out.trim();
  }

  function parseDeclarations(block) {
    const decls = {};
    let current = '';
    let depth = 0;
    for (let k = 0; k < block.length; k++) {
      const ch = block[k];
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ';' && depth === 0) {
        const colon = current.indexOf(':');
        if (colon > 0) {
          const prop = current.slice(0, colon).trim().toLowerCase();
          const val = current.slice(colon + 1).trim();
          decls[prop] = val;
        }
        current = '';
      } else {
        current += ch;
      }
    }
    if (current.trim()) {
      const colon = current.indexOf(':');
      if (colon > 0) {
        const prop = current.slice(0, colon).trim().toLowerCase();
        const val = current.slice(colon + 1).trim();
        decls[prop] = val;
      }
    }
    return decls;
  }

  function parseKeyframeStops(body) {
    const stops = [];
    let j = 0;
    while (j < body.length) {
      while (j < body.length && /\s/.test(body[j])) j++;
      if (j >= body.length) break;
      let sel = '';
      while (j < body.length && body[j] !== '{') sel += body[j++];
      if (body[j] !== '{') break;
      j++;
      let depth = 1;
      let inner = '';
      while (j < body.length && depth > 0) {
        if (body[j] === '{') depth++;
        else if (body[j] === '}') {
          depth--;
          if (depth === 0) { j++; break; }
        }
        inner += body[j++];
      }
      stops.push({
        selector: sel.trim(),
        declarations: parseDeclarations(inner)
      });
    }
    return stops;
  }

  while (i < len) {
    while (i < len && /\s/.test(clean[i])) i++;
    if (i >= len) break;
    const header = readUntilBrace();
    if (!header || i >= len) break;
    const body = readBlock();

    if (/^@keyframes\s+/i.test(header)) {
      const name = header.replace(/^@keyframes\s+/i, '').trim();
      keyframes.set(name, {
        name,
        stops: parseKeyframeStops(body)
      });
    } else if (!header.startsWith('@')) {
      const declarations = parseDeclarations(body);
      const animations = [];
      if (declarations.animation) {
        for (const item of splitTopLevelCommas(declarations.animation)) {
          animations.push(parseSingleAnimation(item));
        }
      }
      rules.push({
        selector: header,
        declarations,
        animations
      });
    }
  }

  return { keyframes, rules };
}

/**
 * Extract all timeline tracks from parsed CSS rules + SVG DOM
 */
export function extractTimelineTracks(parsedCss, svgEl) {
  const tracks = [];
  for (const rule of parsedCss.rules) {
    if (!rule.animations || rule.animations.length === 0) continue;
    let targetMatches = 0;
    if (svgEl) {
      try {
        targetMatches = svgEl.querySelectorAll(rule.selector).length;
      } catch {
        targetMatches = 0;
      }
    }
    rule.animations.forEach((anim, idx) => {
      const kf = parsedCss.keyframes.get(anim.name);
      tracks.push({
        id: `${rule.selector}__${anim.name}__${idx}`,
        selector: rule.selector,
        animIndex: idx,
        animName: anim.name,
        duration: anim.duration,
        delay: anim.delay,
        timing: anim.timing,
        iterationCount: anim.iterationCount,
        fillMode: anim.fillMode,
        transformOrigin: rule.declarations['transform-origin'] || '',
        targetMatches,
        keyframe: kf || null,
        rule
      });
    });
  }
  return tracks;
}

/**
 * Compute total duration of the composition (ignoring infinite loops when finite animations exist)
 */
export function estimateDuration(tracks) {
  let maxFinite = 0;
  for (const tr of tracks) {
    const isInf = tr.iterationCount === 'infinite';
    const count = isInf ? 1 : parseFloat(tr.iterationCount) || 1;
    const end = (tr.delay || 0) + (tr.duration || 0) * count;
    if (!isInf && end > maxFinite) {
      maxFinite = end;
    }
  }
  return Math.max(2, Math.ceil((maxFinite + 0.8) * 10) / 10);
}

/**
 * Extract unique hex/rgb colors used across the SVG
 */
export function extractPalette(svgEl) {
  const colors = new Set();
  const hexRe = /#[0-9a-fA-F]{3,8}\b/g;
  const xml = new XMLSerializer().serializeToString(svgEl);
  let m;
  while ((m = hexRe.exec(xml)) !== null) {
    colors.add(m[0].toLowerCase());
  }
  return Array.from(colors);
}

/**
 * Parse viewBox string into { x, y, width, height }
 */
export function parseViewBox(svgEl) {
  const vb = svgEl.getAttribute('viewBox');
  if (!vb) {
    const w = parseFloat(svgEl.getAttribute('width')) || 1920;
    const h = parseFloat(svgEl.getAttribute('height')) || 1080;
    return { x: 0, y: 0, width: w, height: h };
  }
  const nums = vb.trim().split(/[\s,]+/).map(Number);
  if (nums.length === 4 && nums.every(n => !Number.isNaN(n))) {
    return { x: nums[0], y: nums[1], width: nums[2], height: nums[3] };
  }
  return { x: 0, y: 0, width: 1920, height: 1080 };
}

/**
 * Parse raw SVG text safely
 */
export function parseSvgDocument(svgText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText.trim(), 'image/svg+xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error(parserError.textContent || 'XML SVG invalide');
  }
  const svgEl = doc.documentElement;
  if (!svgEl || svgEl.tagName.toLowerCase() !== 'svg') {
    throw new Error('Le document ne contient pas de balise racine <svg>.');
  }
  return svgEl;
}
