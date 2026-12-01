// Generates and updates embedded CSS @keyframes and animation rules non-destructively

import { parseCssText, splitTopLevelCommas } from './svgParser.js';

export function formatSingleAnimation(anim) {
  const parts = [anim.name];
  parts.push(`${Number(anim.duration || 0).toFixed(2)}s`);
  if (anim.timing) parts.push(anim.timing);
  if (anim.delay && Number(anim.delay) !== 0) parts.push(`${Number(anim.delay).toFixed(2)}s`);
  if (anim.iterationCount && anim.iterationCount !== '1') parts.push(anim.iterationCount);
  if (anim.direction && anim.direction !== 'normal') parts.push(anim.direction);
  if (anim.fillMode && anim.fillMode !== 'none') parts.push(anim.fillMode);
  return parts.join(' ');
}

export function serializeParsedCss(parsedCss) {
  const lines = [];

  for (const rule of parsedCss.rules) {
    lines.push(`${rule.selector} {`);
    for (const [prop, val] of Object.entries(rule.declarations)) {
      if (prop === 'animation' && rule.animations && rule.animations.length > 0) {
        const animStr = rule.animations.map(formatSingleAnimation).join(',\n        ');
        lines.push(`  animation: ${animStr};`);
      } else {
        lines.push(`  ${prop}: ${val};`);
      }
    }
    lines.push('}\n');
  }

  for (const kf of parsedCss.keyframes.values()) {
    lines.push(`@keyframes ${kf.name} {`);
    for (const stop of kf.stops) {
      const decls = Object.entries(stop.declarations)
        .map(([k, v]) => `${k}: ${v};`)
        .join(' ');
      lines.push(`  ${stop.selector} { ${decls} }`);
    }
    lines.push('}\n');
  }

  return lines.join('\n');
}

/**
 * Update a specific track's timing/delay/duration/fill/iteration/transformOrigin in the SVG `<style>`
 */
export function updateTrackInCss(cssText, trackSelector, animIndex, updates) {
  const parsed = parseCssText(cssText);
  const rule = parsed.rules.find(r => r.selector === trackSelector);
  if (!rule || !rule.animations[animIndex]) return cssText;

  const anim = rule.animations[animIndex];
  if (updates.duration !== undefined) anim.duration = Math.max(0.01, Number(updates.duration));
  if (updates.delay !== undefined) anim.delay = Math.max(0, Number(updates.delay));
  if (updates.timing !== undefined) anim.timing = updates.timing;
  if (updates.iterationCount !== undefined) anim.iterationCount = updates.iterationCount;
  if (updates.fillMode !== undefined) anim.fillMode = updates.fillMode;

  if (updates.transformOrigin !== undefined) {
    if (updates.transformOrigin.trim()) {
      rule.declarations['transform-origin'] = updates.transformOrigin.trim();
    } else {
      delete rule.declarations['transform-origin'];
    }
  }

  rule.declarations.animation = rule.animations.map(formatSingleAnimation).join(', ');
  return serializeParsedCss(parsed);
}

/**
 * Update or replace a `@keyframes` stop list in CSS text
 */
export function updateKeyframeStopsInCss(cssText, kfName, stops) {
  const parsed = parseCssText(cssText);
  if (parsed.keyframes.has(kfName)) {
    parsed.keyframes.get(kfName).stops = stops;
  } else {
    parsed.keyframes.set(kfName, { name: kfName, stops });
  }
  return serializeParsedCss(parsed);
}

/**
 * Append or merge a CSS rule + optional keyframes into CSS text
 */
export function upsertAnimationRule(cssText, selector, declarations, newKeyframes = []) {
  const parsed = parseCssText(cssText);
  let rule = parsed.rules.find(r => r.selector === selector);

  if (!rule) {
    rule = { selector, declarations: {}, animations: [] };
    parsed.rules.push(rule);
  }

  for (const [prop, val] of Object.entries(declarations)) {
    if (prop === 'animation') {
      const items = splitTopLevelCommas(val).map(s => {
        // Re-parse using same token logic via temporary rule
        const tmp = parseCssText(`._ { animation: ${s}; }`);
        return tmp.rules[0]?.animations[0];
      }).filter(Boolean);

      for (const item of items) {
        const existingIdx = rule.animations.findIndex(a => a.name === item.name);
        if (existingIdx >= 0) {
          rule.animations[existingIdx] = item;
        } else {
          rule.animations.push(item);
        }
      }
      rule.declarations.animation = rule.animations.map(formatSingleAnimation).join(', ');
    } else {
      rule.declarations[prop] = val;
    }
  }

  for (const kf of newKeyframes) {
    parsed.keyframes.set(kf.name, kf);
  }

  return serializeParsedCss(parsed);
}

/**
 * Remove a single animation track from a selector
 */
export function removeTrackFromCss(cssText, selector, animIndex) {
  const parsed = parseCssText(cssText);
  const idx = parsed.rules.findIndex(r => r.selector === selector);
  if (idx < 0) return cssText;

  const rule = parsed.rules[idx];
  rule.animations.splice(animIndex, 1);
  if (rule.animations.length === 0) {
    delete rule.declarations.animation;
    if (Object.keys(rule.declarations).length === 0) {
      parsed.rules.splice(idx, 1);
    }
  } else {
    rule.declarations.animation = rule.animations.map(formatSingleAnimation).join(', ');
  }
  return serializeParsedCss(parsed);
}

/**
 * Build a complete animation preset recipe for a class selector
 */
export function buildAnimationRecipe(type, opts) {
  const {
    className,
    delay = 0,
    duration = 1.0,
    timing = 'cubic-bezier(0.22, 1, 0.36, 1)',
    origin = 'center center',
    strokeLength = 1000,
    tx = 0,
    ty = -140,
    rot = 12,
    scale = 1.15
  } = opts;

  const cleanCls = className.replace(/^\./, '');
  const kfName = `kf_${cleanCls}_${type}_${Math.floor(Math.random() * 900 + 100)}`;

  switch (type) {
    case 'stroke-draw': {
      const len = Math.max(10, Math.round(strokeLength));
      return {
        declarations: {
          'stroke-dasharray': `${len}`,
          'stroke-dashoffset': `${len}`,
          animation: `${kfName} ${duration.toFixed(2)}s ${timing} ${delay.toFixed(2)}s forwards`
        },
        keyframes: [{
          name: kfName,
          stops: [{ selector: 'to', declarations: { 'stroke-dashoffset': '0' } }]
        }]
      };
    }

    case 'pop-overshoot':
      return {
        declarations: {
          'transform-origin': origin,
          transform: 'scale(0)',
          animation: `${kfName} ${duration.toFixed(2)}s ${timing} ${delay.toFixed(2)}s forwards`
        },
        keyframes: [{
          name: kfName,
          stops: [
            { selector: '0%', declarations: { transform: 'scale(0)', opacity: '0' } },
            { selector: '80%', declarations: { transform: `scale(${Math.max(1.03, scale)})`, opacity: '1' } },
            { selector: '100%', declarations: { transform: 'scale(1)', opacity: '1' } }
          ]
        }]
      };

    case 'fade-in':
      return {
        declarations: {
          opacity: '0',
          animation: `${kfName} ${duration.toFixed(2)}s ${timing} ${delay.toFixed(2)}s forwards`
        },
        keyframes: [{
          name: kfName,
          stops: [{ selector: 'to', declarations: { opacity: '1' } }]
        }]
      };

    case 'move-arc':
      return {
        declarations: {
          'transform-origin': origin,
          animation: `${kfName} ${duration.toFixed(2)}s ${timing} ${delay.toFixed(2)}s forwards`
        },
        keyframes: [{
          name: kfName,
          stops: [
            { selector: '0%', declarations: { transform: 'translate(0px, 0px)' } },
            { selector: '48%', declarations: { transform: `translate(${Math.round(tx * 0.5)}px, ${ty}px)` } },
            { selector: '100%', declarations: { transform: `translate(${tx}px, 0px)` } }
          ]
        }]
      };

    case 'spin-infinite':
      return {
        declarations: {
          'transform-origin': origin,
          animation: `${kfName} ${Math.max(0.5, duration).toFixed(2)}s linear ${delay.toFixed(2)}s infinite`
        },
        keyframes: [{
          name: kfName,
          stops: [
            { selector: 'from', declarations: { transform: 'rotate(0deg)' } },
            { selector: 'to', declarations: { transform: 'rotate(360deg)' } }
          ]
        }]
      };

    case 'wind-sway':
      return {
        declarations: {
          'transform-origin': origin,
          animation: `${kfName} ${Math.max(0.5, duration).toFixed(2)}s ease-in-out ${delay.toFixed(2)}s infinite`
        },
        keyframes: [{
          name: kfName,
          stops: [
            { selector: '0%, 100%', declarations: { transform: 'rotate(0deg) skewX(0deg)' } },
            { selector: '35%', declarations: { transform: `rotate(${rot}deg) skewX(${Math.round(rot * 0.6)}deg)` } },
            { selector: '70%', declarations: { transform: `rotate(${-Math.round(rot * 0.6)}deg) skewX(${-Math.round(rot * 0.4)}deg)` } }
          ]
        }]
      };

    case 'breathe-infinite':
      return {
        declarations: {
          'transform-origin': origin,
          animation: `${kfName} ${Math.max(0.5, duration).toFixed(2)}s ease-in-out ${delay.toFixed(2)}s infinite`
        },
        keyframes: [{
          name: kfName,
          stops: [
            { selector: '0%, 100%', declarations: { transform: 'translateY(0px)' } },
            { selector: '50%', declarations: { transform: `translateY(${ty < 0 ? ty : -6}px)` } }
          ]
        }]
      };

    case 'blink-infinite':
      return {
        declarations: {
          'transform-origin': origin,
          animation: `${kfName} ${Math.max(1.5, duration).toFixed(2)}s ease-in-out ${delay.toFixed(2)}s infinite`
        },
        keyframes: [{
          name: kfName,
          stops: [
            { selector: '0%, 44%, 50%, 92%, 98%, 100%', declarations: { transform: 'scaleY(1)' } },
            { selector: '47%, 95%', declarations: { transform: 'scaleY(0.08)' } }
          ]
        }]
      };

    case 'shockwave':
      return {
        declarations: {
          'transform-origin': origin,
          transform: 'scale(0.2)',
          opacity: '0',
          animation: `${kfName} ${duration.toFixed(2)}s ease-out ${delay.toFixed(2)}s forwards`
        },
        keyframes: [{
          name: kfName,
          stops: [
            { selector: '0%', declarations: { transform: 'scale(0.2)', opacity: '0.9' } },
            { selector: '100%', declarations: { transform: `scale(${scale})`, opacity: '0' } }
          ]
        }]
      };

    default:
      return { declarations: {}, keyframes: [] };
  }
}

/**
 * Generate a complete Pose-to-Pose CSS sequence (`steps(1, end)` + optional arc trajectory)
 */
export function buildPoseSequenceCss(poses) {
  const rules = [];
  const keyframes = [];

  poses.forEach((pose, idx) => {
    const isLast = idx === poses.length - 1;
    const cls = pose.className.replace(/^\./, '');
    const visName = `${cls}_show`;
    const dur = Math.max(0.02, pose.end - pose.start);

    const anims = [];
    if (isLast && pose.holdForever) {
      anims.push(`${visName} 0.01s steps(1, start) ${pose.start.toFixed(2)}s forwards`);
      keyframes.push({
        name: visName,
        stops: [{ selector: '0%, 100%', declarations: { opacity: '1' } }]
      });
    } else {
      anims.push(`${visName} ${dur.toFixed(2)}s steps(1, end) ${pose.start.toFixed(2)}s forwards`);
      keyframes.push({
        name: visName,
        stops: [
          { selector: '0%', declarations: { opacity: '1' } },
          { selector: '99%', declarations: { opacity: '1' } },
          { selector: '100%', declarations: { opacity: '0' } }
        ]
      });
    }

    if (pose.arcPeakY && pose.arcPeakY !== 0) {
      const moveName = `${cls}_arc`;
      anims.push(`${moveName} ${dur.toFixed(2)}s ${pose.easing || 'linear'} ${pose.start.toFixed(2)}s forwards`);
      keyframes.push({
        name: moveName,
        stops: [
          { selector: '0%', declarations: { transform: `translate(${pose.startX || 0}px, ${pose.startY || 0}px)` } },
          { selector: '50%', declarations: { transform: `translate(${Math.round(((pose.startX || 0) + (pose.endX || 0)) / 2)}px, ${pose.arcPeakY}px)` } },
          { selector: '100%', declarations: { transform: `translate(${pose.endX || 0}px, ${pose.endY || 0}px)` } }
        ]
      });
    }

    rules.push({
      selector: `.${cls}`,
      declarations: {
        opacity: '0',
        animation: anims.join(', ')
      }
    });
  });

  return { rules, keyframes };
}
