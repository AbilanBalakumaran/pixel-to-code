// High-Craft Self-Sufficient SVG Composer & Modifier
// Produces richly detailed, cel-shaded, multi-layered 1920x1080 animated SVGs with 12-principles CSS choreography.

import { parseSvgDocument, parseCssText } from './svgParser.js';
import { serializeParsedCss, upsertAnimationRule, buildAnimationRecipe } from './cssGenerator.js';
import {
  getPaletteFromPrompt,
  buildArchitectureDefs,
  buildSamuraiRigDefs,
  buildWarriorRigDefs,
  buildMageRigDefs,
  buildWukongRigDefs,
  buildShinobiRigDefs,
  buildConcentricMandalaRingsDefs,
  buildColossalHanumanDefs,
  buildSunWukongForegroundTurnDefs
} from './proceduralRigs.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function analyzePrompt(prompt) {
  const low = (prompt || '').toLowerCase();

  // 1. Arch count
  let archCount = 1;
  if (low.includes('triptyque') || low.includes('3 arches') || low.includes('trois arches') || low.includes('3 personnages') || low.includes('trois personnages')) {
    archCount = 3;
  } else if (low.includes('diptyque') || low.includes('2 arches') || low.includes('deux arches') || low.includes('duel') || low.includes('face à face') || /\bvs\b/.test(low)) {
    archCount = 2;
  }

  // 2. Character roster detection in order of appearance
  const rosterRules = [
    { type: 'warrior', keys: ['guerrier', 'goku', 'saiyan', 'aura', 'martial', 'bâton', 'baton', 'téléport'] },
    { type: 'samurai', keys: ['samourai', 'samouraï', 'ronin', 'katana', 'sabre', 'lame', 'épée', 'epee'] },
    { type: 'wukong', keys: ['wukong', 'singe', 'nuage', 'armure', 'roi'] },
    { type: 'shinobi', keys: ['ninja', 'shinobi', 'kunai', 'écharpe', 'furtif', 'ombre'] },
    { type: 'mage', keys: ['mage', 'sorcier', 'magicien', 'orbe', 'divinité', 'mystique', 'lévitation', 'sceptre'] }
  ];

  const found = [];
  for (const r of rosterRules) {
    let bestIdx = Infinity;
    for (const k of r.keys) {
      const idx = low.indexOf(k);
      if (idx >= 0 && idx < bestIdx) bestIdx = idx;
    }
    if (bestIdx < Infinity) found.push({ type: r.type, idx: bestIdx });
  }
  found.sort((a, b) => a.idx - b.idx);

  let characters = found.map(f => f.type);
  if (characters.length >= 3) archCount = 3;
  else if (characters.length === 2 && archCount === 1) archCount = 2;

  const fallbackPool = ['samurai', 'wukong', 'warrior', 'shinobi', 'mage'];
  while (characters.length < archCount) {
    const next = fallbackPool.find(c => !characters.includes(c)) || 'samurai';
    characters.push(next);
  }
  if (characters.length === 0) characters = ['samurai'];

  // 3. FX detection
  const fx = {
    petals: low.includes('pétale') || low.includes('petale') || low.includes('sakura') || low.includes('cerisier') || low.includes('fleur') || characters.includes('samurai'),
    sparks: low.includes('étincelle') || low.includes('etincelle') || low.includes('braise') || low.includes('feu') || low.includes('énergie') || low.includes('energie') || low.includes('magie') || characters.includes('mage'),
    shockwave: low.includes('onde') || low.includes('choc') || low.includes('impact') || characters.includes('wukong') || characters.includes('samurai')
  };

  return { archCount, characters: characters.slice(0, archCount), fx };
}

function buildRoleCssAndBody({ slotIdx, totalSlots, xCenter, archDelay, roleType, pal, fx }) {
  const s = `s${slotIdx}`;
  const clipId = totalSlots === 1 ? 'arch-clip-mid' : totalSlots === 3 ? ['arch-clip-left', 'arch-clip-mid', 'arch-clip-right'][slotIdx] : `arch-clip-duo-${slotIdx}`;
  const archTranslateX = xCenter - 395;

  let css = `
    .${s}-arch-group {
      transform-origin: ${xCenter}px 930px;
      transform: scale(0);
      animation: archScaleUp 0.7s cubic-bezier(0.22, 1, 0.36, 1) ${archDelay.toFixed(2)}s forwards;
    }`;

  let innerBody = `
    <g transform="translate(${xCenter}, 455)">
      <g class="halo-spin">
        <use href="#mandala-halo"/>
      </g>
    </g>`;

  const t0 = archDelay + 0.40;

  if (roleType === 'warrior') {
    css += `
    .${s}-speedlines { opacity: 0; animation: speedLinesFade 0.68s ease-out ${t0.toFixed(2)}s forwards; }
    .${s}-ghost { opacity: 0; animation: ghostPhaseShift 0.56s ease-in-out ${(t0 + 0.02).toFixed(2)}s forwards; }
    .${s}-tele { opacity: 0; animation: teleFlicker 0.56s linear ${(t0 + 0.02).toFixed(2)}s forwards; }
    .${s}-final { opacity: 0; animation: finalSolidify 0.16s ease-out ${(t0 + 0.56).toFixed(2)}s forwards; }`;

    innerBody += `
      <g class="${s}-speedlines" stroke-linecap="round">
        <line class="vline-fast" x1="${xCenter - 170}" y1="160" x2="${xCenter - 170}" y2="930" stroke="${pal.ink}" stroke-width="3.5"/>
        <line class="vline-med" x1="${xCenter - 135}" y1="160" x2="${xCenter - 135}" y2="930" stroke="${pal.cream}" stroke-width="5"/>
        <line class="vline-fast" x1="${xCenter - 90}" y1="160" x2="${xCenter - 90}" y2="930" stroke="${pal.gold}" stroke-width="4"/>
        <line class="vline-med" x1="${xCenter - 40}" y1="160" x2="${xCenter - 40}" y2="930" stroke="${pal.cream}" stroke-width="6"/>
        <line class="vline-fast" x1="${xCenter + 40}" y1="160" x2="${xCenter + 40}" y2="930" stroke="${pal.cream}" stroke-width="6"/>
        <line class="vline-med" x1="${xCenter + 90}" y1="160" x2="${xCenter + 90}" y2="930" stroke="${pal.gold}" stroke-width="4"/>
        <line class="vline-fast" x1="${xCenter + 135}" y1="160" x2="${xCenter + 135}" y2="930" stroke="${pal.cream}" stroke-width="5"/>
        <line class="vline-med" x1="${xCenter + 170}" y1="160" x2="${xCenter + 170}" y2="930" stroke="${pal.ink}" stroke-width="3.5"/>
      </g>
      <g class="${s}-ghost"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#warrior-teleport-pose"/></g></g>
      <g class="${s}-tele"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#warrior-teleport-pose"/></g></g>
      <g class="${s}-final"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#warrior-final-pose"/></g></g>`;
  } else if (roleType === 'wukong') {
    const p1 = t0;
    const p2 = p1 + 0.67;
    const p3 = p2 + 0.18;
    const p4 = p3 + 0.50;
    const p5 = p4 + 0.15;

    css += `
    .${s}-cloud { opacity: 0; transform: translate(110px, -420px); animation: wukongCloudMove 1.45s cubic-bezier(0.22, 1, 0.36, 1) ${p1.toFixed(2)}s forwards; }
    .${s}-p1 { opacity: 0; transform: translate(110px, -420px); animation: stepShow 0.68s steps(1, end) ${p1.toFixed(2)}s forwards, wukongEntry 0.68s cubic-bezier(0.22, 1, 0.36, 1) ${p1.toFixed(2)}s forwards; }
    .${s}-p2 { opacity: 0; transform: translate(0px, -55px); animation: stepShow 0.19s steps(1, end) ${p2.toFixed(2)}s forwards, wukongAntic 0.19s ease-in-out ${p2.toFixed(2)}s forwards; }
    .${s}-p3 { opacity: 0; transform: translate(0px, -55px); animation: stepShow 0.51s steps(1, end) ${p3.toFixed(2)}s forwards, wukongArc 0.51s linear ${p3.toFixed(2)}s forwards; }
    .${s}-p4 { opacity: 0; animation: stepShow 0.16s steps(1, end) ${p4.toFixed(2)}s forwards; }
    .${s}-p5 { opacity: 0; animation: stepHold 0.01s steps(1, start) ${p5.toFixed(2)}s forwards; }
    .${s}-shock { transform-origin: ${xCenter}px 922px; transform: scale(0); opacity: 0; animation: impactWave 0.9s ease-out ${p4.toFixed(2)}s forwards; }`;

    innerBody += `
      <ellipse class="${s}-shock" cx="${xCenter}" cy="922" rx="74" ry="14" fill="none" stroke="${pal.primary}" stroke-width="4"/>
      <g class="${s}-cloud"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#flying-cloud"/></g></g>
      <g class="${s}-p1"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#wukong-stand-pose"/></g></g>
      <g class="${s}-p2"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#wukong-antic-pose"/></g></g>
      <g class="${s}-p3"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#wukong-jump-pose"/></g></g>
      <g class="${s}-p4"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#wukong-squash-pose"/></g></g>
      <g class="${s}-p5"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#wukong-stand-pose"/></g></g>`;
  } else if (roleType === 'samurai') {
    const p1 = t0;
    const p2 = p1 + 0.50;
    const p3 = p2 + 0.22;
    const p4 = p3 + 0.42;

    css += `
    .${s}-p1 { opacity: 0; transform: translateY(360px); animation: stepShow 0.51s steps(1, end) ${p1.toFixed(2)}s forwards, leapRise 0.51s cubic-bezier(0.22, 1, 0.36, 1) ${p1.toFixed(2)}s forwards; }
    .${s}-p2 { opacity: 0; animation: stepShow 0.23s steps(1, end) ${p2.toFixed(2)}s forwards; }
    .${s}-p3 { opacity: 0; animation: stepShow 0.43s steps(1, end) ${p3.toFixed(2)}s forwards, slashThrust 0.42s cubic-bezier(0.22, 1, 0.36, 1) ${p3.toFixed(2)}s forwards; }
    .${s}-p4 { opacity: 0; animation: stepHold 0.01s steps(1, start) ${p4.toFixed(2)}s forwards; }
    .${s}-shock { transform-origin: ${xCenter}px 922px; transform: scale(0); opacity: 0; animation: impactWave 0.85s ease-out ${p3.toFixed(2)}s forwards; }`;

    innerBody += `
      <ellipse class="${s}-shock" cx="${xCenter}" cy="922" rx="74" ry="14" fill="none" stroke="${pal.primary}" stroke-width="4"/>
      <g class="${s}-p1"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#samurai-crouch-pose"/></g></g>
      <g class="${s}-p2"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#samurai-crouch-pose"/></g></g>
      <g class="${s}-p3"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#samurai-slash-pose"/></g></g>
      <g class="${s}-p4"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#samurai-stand-pose"/></g></g>`;
  } else if (roleType === 'shinobi') {
    const p1 = t0;
    const p2 = p1 + 0.42;
    const p3 = p2 + 0.36;

    css += `
    .${s}-speedlines { opacity: 0; animation: speedLinesFade 0.65s ease-out ${p1.toFixed(2)}s forwards; }
    .${s}-p1 { opacity: 0; animation: stepShow 0.43s steps(1, end) ${p1.toFixed(2)}s forwards, dashIn 0.42s cubic-bezier(0.22, 1, 0.36, 1) ${p1.toFixed(2)}s forwards; }
    .${s}-p2 { opacity: 0; animation: stepShow 0.37s steps(1, end) ${p2.toFixed(2)}s forwards; }
    .${s}-p3 { opacity: 0; animation: stepHold 0.01s steps(1, start) ${p3.toFixed(2)}s forwards; }`;

    innerBody += `
      <g class="${s}-speedlines" stroke-linecap="round">
        <line class="vline-fast" x1="${xCenter - 140}" y1="160" x2="${xCenter - 140}" y2="930" stroke="${pal.ink}" stroke-width="3.5"/>
        <line class="vline-med" x1="${xCenter - 60}" y1="160" x2="${xCenter - 60}" y2="930" stroke="${pal.cream}" stroke-width="5"/>
        <line class="vline-fast" x1="${xCenter + 60}" y1="160" x2="${xCenter + 60}" y2="930" stroke="${pal.cream}" stroke-width="5"/>
        <line class="vline-med" x1="${xCenter + 140}" y1="160" x2="${xCenter + 140}" y2="930" stroke="${pal.gold}" stroke-width="4"/>
      </g>
      <g class="${s}-p1"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#shinobi-dash-pose"/></g></g>
      <g class="${s}-p2"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#shinobi-dash-pose"/></g></g>
      <g class="${s}-p3"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#shinobi-stand-pose"/></g></g>`;
  } else {
    // mage
    const p1 = t0;
    const p2 = p1 + 0.60;
    css += `
    .${s}-p1 { opacity: 0; animation: stepShow 0.61s steps(1, end) ${p1.toFixed(2)}s forwards, levitateIn 0.60s cubic-bezier(0.22, 1, 0.36, 1) ${p1.toFixed(2)}s forwards; }
    .${s}-p2 { opacity: 0; animation: stepHold 0.01s steps(1, start) ${p2.toFixed(2)}s forwards, mageHover 2.8s ease-in-out ${p2.toFixed(2)}s infinite; }`;

    innerBody += `
      <g class="${s}-p1"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#mage-cast-pose"/></g></g>
      <g class="${s}-p2"><g transform="translate(${xCenter}, 775) scale(1.34)"><use href="#mage-float-pose"/></g></g>`;
  }

  // Atmospheric Particles inside Arch
  if (fx.petals) {
    innerBody += `
      <g class="petal-fall-a" fill="${pal.primary}" stroke="${pal.ink}" stroke-width="1.5" opacity="0.85">
        <ellipse cx="${xCenter - 130}" cy="180" rx="8" ry="4" transform="rotate(28 ${xCenter - 130} 180)"/>
        <ellipse cx="${xCenter + 90}" cy="240" rx="7" ry="3.5" transform="rotate(-22 ${xCenter + 90} 240)"/>
      </g>
      <g class="petal-fall-b" fill="${pal.cream}" stroke="${pal.ink}" stroke-width="1.5" opacity="0.85">
        <ellipse cx="${xCenter + 20}" cy="190" rx="8" ry="4" transform="rotate(42 ${xCenter + 20} 190)"/>
        <ellipse cx="${xCenter - 80}" cy="290" rx="7" ry="3.5" transform="rotate(-35 ${xCenter - 80} 290)"/>
      </g>`;
  }
  if (fx.sparks) {
    innerBody += `
      <g class="spark-rise-a" fill="${pal.gold}" stroke="${pal.ink}" stroke-width="1.2">
        <circle cx="${xCenter - 110}" cy="870" r="4.5"/>
        <circle cx="${xCenter + 125}" cy="890" r="3.5"/>
        <circle cx="${xCenter - 25}" cy="860" r="4"/>
      </g>
      <g class="spark-rise-b" fill="${pal.cream}">
        <circle cx="${xCenter + 65}" cy="880" r="3.5"/>
        <circle cx="${xCenter - 145}" cy="850" r="3"/>
      </g>`;
  }

  const archSvg = `
  <g class="${s}-arch-group">
    <g transform="translate(${archTranslateX}, 0)">
      <use href="#arch-shape" fill="${pal.cardBg}" stroke="${pal.primary}" stroke-width="14"/>
      <use href="#arch-shape" fill="none" stroke="${pal.ink}" stroke-width="3.5"/>
    </g>
    <g clip-path="url(#${clipId})">
      ${innerBody}
    </g>
    <rect x="${xCenter - 240}" y="925" width="480" height="22" fill="${pal.primary}" stroke="${pal.ink}" stroke-width="3"/>
  </g>`;

  return { css, archSvg };
}

function isColossalRevealPrompt(prompt) {
  const low = (prompt || '').toLowerCase();
  return (
    low.includes('hanuman') ||
    low.includes('colossal') ||
    low.includes('hindu') ||
    low.includes('hindou') ||
    low.includes('boudh') ||
    low.includes('buddh') ||
    (low.includes('behind') && (low.includes('rises') || low.includes('rise') || low.includes('profile') || low.includes('head'))) ||
    (low.includes('derrière') && (low.includes('élève') || low.includes('eleve') || low.includes('profil') || low.includes('tête')))
  );
}

function buildColossalRevealScene({ prompt, pal }) {
  const low = (prompt || '').toLowerCase();
  const hasWukong = low.includes('wukong') || low.includes('monkey king') || low.includes('singe');
  const hasSamurai = low.includes('samoura') || low.includes('ronin');
  const hasWarrior = low.includes('goku') || low.includes('guerrier') || low.includes('saiyan');

  let fgDefs = buildSunWukongForegroundTurnDefs(pal);
  let fgUse = '<use href="#wukong-fg-body"/>';
  if (!hasWukong && hasSamurai) {
    fgDefs = buildSamuraiRigDefs(pal);
    fgUse = '<use href="#samurai-stand-pose"/>';
  } else if (!hasWukong && hasWarrior) {
    fgDefs = buildWarriorRigDefs(pal);
    fgUse = '<use href="#warrior-final-pose"/>';
  }

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="100%" height="100%">
  <defs>
    ${buildConcentricMandalaRingsDefs(pal)}
    ${buildColossalHanumanDefs(pal)}
    ${fgDefs}

    <!-- Clip area so colossal Hanuman rises smoothly from behind the mandala horizon -->
    <clipPath id="hanuman-rise-clip">
      <circle cx="1140" cy="490" r="458"/>
    </clipPath>
  </defs>

  <style>
    /* 1. Concentric geometric mandala rings draw radially via stroke-dashoffset (0s -> 2.4s) */
    .mandala-ring-draw-1 {
      stroke-dasharray: 1000;
      stroke-dashoffset: 1000;
      animation: drawRadial 1.6s cubic-bezier(0.22, 1, 0.36, 1) 0.1s forwards;
    }
    .mandala-ring-draw-2 {
      stroke-dasharray: 1000;
      stroke-dashoffset: 1000;
      animation: drawRadial 1.7s cubic-bezier(0.22, 1, 0.36, 1) 0.3s forwards;
    }
    .mandala-ring-draw-3 {
      stroke-dasharray: 1000;
      stroke-dashoffset: 1000;
      animation: drawRadial 1.5s cubic-bezier(0.22, 1, 0.36, 1) 0.55s forwards;
    }
    .mandala-ring-draw-4 {
      stroke-dasharray: 1000;
      stroke-dashoffset: 1000;
      animation: drawRadial 1.4s cubic-bezier(0.22, 1, 0.36, 1) 0.8s forwards;
    }
    .mandala-star-draw {
      stroke-dasharray: 1000;
      stroke-dashoffset: 1000;
      animation: drawRadial 1.6s cubic-bezier(0.22, 1, 0.36, 1) 0.7s forwards;
    }
    .mandala-spokes-draw {
      stroke-dasharray: 1000;
      stroke-dashoffset: 1000;
      animation: drawRadial 1.2s ease-out 0.9s forwards;
    }
    .mandala-geom-fade {
      opacity: 0;
      animation: fadeReveal 1.0s ease-out 1.1s forwards;
    }
    @keyframes drawRadial {
      to { stroke-dashoffset: 0; }
    }
    @keyframes fadeReveal {
      to { opacity: 1; }
    }

    /* Ultra-slow continuous living rotation of the outer sacred geometry after draw-in */
    .mandala-living-spin {
      transform-origin: 0px 0px;
      animation: mandalaSlowRotate 64s linear 1.8s infinite;
    }
    @keyframes mandalaSlowRotate {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    /* 2. Colossal Adult Hanuman translates upward into view inside the mandala rings (1.3s -> 3.6s) */
    .hanuman-rise-anim {
      opacity: 0;
      transform: translate(1140px, 1140px) scale(1.22);
      animation: hanumanRiseUp 2.3s cubic-bezier(0.22, 1, 0.36, 1) 1.3s forwards;
    }
    @keyframes hanumanRiseUp {
      0% { opacity: 0; transform: translate(1140px, 1120px) scale(1.18); }
      18% { opacity: 1; }
      100% { opacity: 1; transform: translate(1140px, 600px) scale(1.22); }
    }

    .hanuman-living-hover {
      animation: hanumanBreath 4.5s ease-in-out 3.6s infinite;
    }
    @keyframes hanumanBreath {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-6px); }
    }

    /* 3. Foreground Sun Wukong enters and rotates his head back in profile surprise (2.4s -> 3.8s) */
    .wukong-fg-enter {
      opacity: 0;
      transform: translate(430px, 875px) scale(1.48);
      animation: fgReveal 0.8s cubic-bezier(0.22, 1, 0.36, 1) 0.3s forwards;
    }
    @keyframes fgReveal {
      0% { opacity: 0; transform: translate(390px, 905px) scale(1.48); }
      100% { opacity: 1; transform: translate(430px, 875px) scale(1.48); }
    }

    .wukong-head-turn-anim {
      transform-origin: 0px -210px;
      transform: rotate(8deg);
      animation: wukongHeadSurpriseTurn 1.35s cubic-bezier(0.22, 1, 0.36, 1) 2.35s forwards;
    }
    @keyframes wukongHeadSurpriseTurn {
      0% { transform: rotate(8deg); }
      22% { transform: rotate(13deg); }
      78% { transform: rotate(-28deg); }
      100% { transform: rotate(-24deg); }
    }

    .wukong-surprise-eyes {
      transform-origin: 0px -6px;
      animation: surpriseEyeWiden 0.7s ease-out 2.75s forwards;
    }
    @keyframes surpriseEyeWiden {
      0% { transform: scale(1, 0.85); }
      50% { transform: scale(1.14, 1.22); }
      100% { transform: scale(1.08, 1.12); }
    }

    /* 4. Continuous wind secondary motion on hair and cape without looping the main sequence */
    .hair-wind-sway {
      transform-origin: 0px -24px;
      animation: hairWind 2.6s ease-in-out infinite;
    }
    @keyframes hairWind {
      0%, 100% { transform: rotate(0deg) skewX(0deg); }
      40% { transform: rotate(2.4deg) skewX(2deg); }
      75% { transform: rotate(-1.5deg) skewX(-1.8deg); }
    }

    .cape-wind-sway {
      transform-origin: -38px -186px;
      animation: capeBillow 2.2s ease-in-out infinite;
    }
    @keyframes capeBillow {
      0%, 100% { transform: rotate(0deg) skewY(0deg); }
      50% { transform: rotate(-4deg) skewY(-2.5deg); }
    }
  </style>

  <!-- Solid Ochre Background (#e6d5b8) -->
  <rect width="1920" height="1080" fill="${pal.bg}"/>

  <!-- Concentric Geometric Mandala Rings behind Sun Wukong -->
  <g transform="translate(1140, 490)">
    <g class="mandala-living-spin">
      <use href="#sacred-concentric-mandala"/>
    </g>
  </g>

  <!-- Colossal Adult Hanuman Rising Inside the Mandala Rings -->
  <g clip-path="url(#hanuman-rise-clip)">
    <g class="hanuman-rise-anim">
      <g class="hanuman-living-hover">
        <use href="#colossal-adult-hanuman"/>
      </g>
    </g>
  </g>

  <!-- Sun Wukong in Foreground Looking Back in Profile Surprise -->
  <g class="wukong-fg-enter">
    ${fgUse}
  </g>
</svg>`;

  return {
    svg,
    summary: {
      paletteName: pal.name,
      archCount: 0,
      mode: 'colossal-reveal',
      characters: ['hanuman-colossal', hasWukong ? 'wukong-profile-turn' : 'foreground-hero'],
      fx: { mandalaStrokeDraw: true, headTurnSurprise: true }
    }
  };
}

export function generateDetailedProceduralSvg({ prompt, memoryRules = [] }) {
  const pal = getPaletteFromPrompt(prompt, memoryRules);
  if (isColossalRevealPrompt(prompt)) {
    return buildColossalRevealScene({ prompt, pal });
  }
  const { archCount, characters, fx } = analyzePrompt(prompt);

  const centers = archCount === 3
    ? [395, 960, 1525]
    : archCount === 2
      ? [640, 1280]
      : [960];

  const archDelays = archCount === 3
    ? [1.5, 3.4, 5.3]
    : archCount === 2
      ? [1.5, 3.2]
      : [1.4];

  // Extra clipPaths if 2 arches
  let duoClips = '';
  if (archCount === 2) {
    duoClips = `
    <clipPath id="arch-clip-duo-0"><g transform="translate(${640 - 395}, 0)"><use href="#arch-shape"/></g></clipPath>
    <clipPath id="arch-clip-duo-1"><g transform="translate(${1280 - 395}, 0)"><use href="#arch-shape"/></g></clipPath>`;
  }

  // Only emit rig defs actually used (keeps SVG fast and well-structured)
  const usedTypes = new Set(characters);
  let rigDefs = '';
  if (usedTypes.has('samurai')) rigDefs += buildSamuraiRigDefs(pal);
  if (usedTypes.has('warrior')) rigDefs += buildWarriorRigDefs(pal);
  if (usedTypes.has('mage')) rigDefs += buildMageRigDefs(pal);
  if (usedTypes.has('wukong')) rigDefs += buildWukongRigDefs(pal);
  if (usedTypes.has('shinobi')) rigDefs += buildShinobiRigDefs(pal);

  const slots = characters.map((roleType, idx) =>
    buildRoleCssAndBody({
      slotIdx: idx,
      totalSlots: archCount,
      xCenter: centers[idx],
      archDelay: archDelays[idx],
      roleType,
      pal,
      fx
    })
  );

  const slotCss = slots.map(s => s.css).join('\n');
  const slotBodies = slots.map(s => s.archSvg).join('\n');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="100%" height="100%">
  <defs>
    ${buildArchitectureDefs(pal)}
    ${duoClips}
    ${rigDefs}
  </defs>

  <style>
    /* 1. Dessin des bordures Jali via stroke-dashoffset */
    .jali-draw {
      stroke-dasharray: 5600;
      stroke-dashoffset: 5600;
      animation: drawFrame 1.8s cubic-bezier(0.25, 1, 0.5, 1) forwards;
    }
    .jali-inner-draw {
      stroke-dasharray: 5300;
      stroke-dashoffset: 5300;
      animation: drawFrame 1.8s cubic-bezier(0.25, 1, 0.5, 1) 0.2s forwards;
    }
    .jali-fill-fade {
      opacity: 0;
      animation: fadeIn 1s ease-out 1.2s forwards;
    }
    @keyframes drawFrame { to { stroke-dashoffset: 0; } }
    @keyframes fadeIn { to { opacity: 1; } }

    /* 2. Entrees des arches et Rotation des Halos */
    @keyframes archScaleUp {
      0% { transform: scale(0); }
      80% { transform: scale(1.02); }
      100% { transform: scale(1); }
    }
    .halo-spin { animation: rotateHalo 28s linear infinite; }
    @keyframes rotateHalo { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

    /* 3. Primitives de mouvement 12 principes */
    @keyframes stepShow { 0%, 99% { opacity: 1; } 100% { opacity: 0; } }
    @keyframes stepHold { 0%, 100% { opacity: 1; } }

    @keyframes speedLinesFade {
      0% { opacity: 0; } 15% { opacity: 1; } 70% { opacity: 0.9; } 100% { opacity: 0; }
    }
    .vline-fast {
      stroke-dasharray: 210 140 95 160;
      stroke-dashoffset: 605;
      animation: verticalStreakDown 0.24s linear infinite;
    }
    .vline-med {
      stroke-dasharray: 160 190 120 140;
      stroke-dashoffset: 610;
      animation: verticalStreakDown 0.30s linear infinite;
    }
    @keyframes verticalStreakDown { 0% { stroke-dashoffset: 605; } 100% { stroke-dashoffset: 0; } }

    @keyframes ghostPhaseShift {
      0% { opacity: 0; transform: translateY(-28px); }
      20% { opacity: 0.55; transform: translateY(14px); }
      45% { opacity: 0.18; transform: translateY(-10px); }
      70% { opacity: 0.45; transform: translateY(5px); }
      100% { opacity: 0; transform: translateY(0px); }
    }
    @keyframes teleFlicker {
      0% { opacity: 0; } 14% { opacity: 0.85; } 28% { opacity: 0.25; }
      48% { opacity: 0.95; } 74% { opacity: 1; } 98% { opacity: 1; } 100% { opacity: 0; }
    }
    @keyframes finalSolidify { 0% { opacity: 0.35; } 100% { opacity: 1; } }

    @keyframes wukongCloudMove {
      0% { opacity: 0; transform: translate(110px, -420px); }
      12% { opacity: 1; }
      46% { opacity: 1; transform: translate(0px, -55px); }
      60% { opacity: 1; transform: translate(0px, -47px); }
      82% { opacity: 0.6; transform: translate(-30px, -35px); }
      100% { opacity: 0; transform: translate(-75px, -20px); }
    }
    @keyframes wukongEntry { 0% { transform: translate(110px, -420px); } 100% { transform: translate(0px, -55px); } }
    @keyframes wukongAntic { 0% { transform: translate(0px, -55px); } 65% { transform: translate(0px, -47px); } 100% { transform: translate(0px, -52px); } }
    @keyframes wukongArc {
      0% { transform: translate(0px, -55px); }
      48% { transform: translate(0px, -138px); }
      85% { transform: translate(0px, -52px); }
      100% { transform: translate(0px, 0px); }
    }

    @keyframes leapRise { 0% { transform: translateY(360px); } 75% { transform: translateY(-28px); } 100% { transform: translateY(0px); } }
    @keyframes slashThrust { 0% { transform: translate(-24px, 0px); } 45% { transform: translate(18px, -14px); } 100% { transform: translate(0px, 0px); } }
    @keyframes dashIn { 0% { transform: translate(-180px, 40px); } 100% { transform: translate(0px, 0px); } }
    @keyframes levitateIn { 0% { transform: translateY(180px) scale(0.88); } 100% { transform: translateY(0px) scale(1); } }
    @keyframes mageHover { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-14px); } }

    @keyframes impactWave {
      0% { transform: scale(0.2); opacity: 0.9; }
      100% { transform: scale(1.65); opacity: 0; }
    }

    /* 4. Mouvements secondaires continus (Vent, Respiration, Clignement, Particules) */
    .hero-upper-breathe { transform-origin: 0px -78px; animation: heroBreathe 2.3s ease-in-out infinite; }
    @keyframes heroBreathe { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-3px); } }

    .hair-wind-sway { transform-origin: 0px -24px; animation: hairWind 2.4s ease-in-out infinite; }
    @keyframes hairWind { 0%, 100% { transform: rotate(0deg) skewX(0deg); } 35% { transform: rotate(2.6deg) skewX(2.5deg); } 70% { transform: rotate(-1.6deg) skewX(-2deg); } }

    .cape-wind-sway { transform-origin: -28px -186px; animation: capeBillow 1.9s ease-in-out infinite; }
    @keyframes capeBillow { 0%, 100% { transform: rotate(0deg) skewY(0deg); } 50% { transform: rotate(-4.5deg) skewY(-3deg); } }

    .cloth-wind-sway { transform-origin: 0px -76px; animation: clothRipple 2.2s ease-in-out infinite; }
    @keyframes clothRipple { 0%, 100% { transform: skewX(0deg); } 40% { transform: skewX(-2.2deg); } 75% { transform: skewX(1.8deg); } }

    .eyes-blink-natural { transform-origin: 0px -1px; animation: eyeBlink 3.6s ease-in-out infinite; }
    @keyframes eyeBlink { 0%, 44%, 50%, 92%, 98%, 100% { transform: scaleY(1); } 47%, 95% { transform: scaleY(0.08); } }

    .petal-fall-a { animation: petalFallA 5.5s linear infinite; }
    .petal-fall-b { animation: petalFallB 6.8s linear 1.4s infinite; }
    @keyframes petalFallA {
      0% { transform: translate(-20px, -40px) rotate(0deg); opacity: 0; }
      15% { opacity: 0.9; }
      85% { opacity: 0.8; }
      100% { transform: translate(65px, 720px) rotate(160deg); opacity: 0; }
    }
    @keyframes petalFallB {
      0% { transform: translate(20px, -50px) rotate(0deg); opacity: 0; }
      15% { opacity: 0.85; }
      85% { opacity: 0.75; }
      100% { transform: translate(-75px, 710px) rotate(-140deg); opacity: 0; }
    }

    .spark-rise-a { animation: sparkRise 3.2s ease-out infinite; }
    .spark-rise-b { animation: sparkRise 4.1s ease-out 1.1s infinite; }
    @keyframes sparkRise {
      0% { transform: translateY(0px) scale(0.8); opacity: 0; }
      20% { opacity: 0.95; }
      100% { transform: translateY(-480px) scale(1.2); opacity: 0; }
    }

    /* 5. Chorégraphie des arches */
    ${slotCss}
  </style>

  <rect width="1920" height="1080" fill="${pal.bg}"/>

  <g id="jali-border">
    <path class="jali-fill-fade" d="M 35 35 H 1885 V 1045 H 35 Z M 105 105 V 975 H 1815 V 105 Z" fill="url(#jali-pattern)" fill-rule="evenodd"/>
    <rect class="jali-draw" x="35" y="35" width="1850" height="1010" fill="none" stroke="${pal.primary}" stroke-width="6"/>
    <rect class="jali-draw" x="48" y="48" width="1824" height="984" fill="none" stroke="${pal.ink}" stroke-width="2.5"/>
    <rect class="jali-inner-draw" x="105" y="105" width="1710" height="870" fill="none" stroke="${pal.primary}" stroke-width="6"/>
    <rect class="jali-inner-draw" x="115" y="115" width="1690" height="850" fill="none" stroke="${pal.ink}" stroke-width="2.5"/>

    <g class="jali-fill-fade" stroke="${pal.ink}" stroke-width="2.5">
      <rect x="35" y="35" width="70" height="70" fill="${pal.bg}"/>
      <polygon points="70,42 98,70 70,98 42,70" fill="${pal.primary}"/>
      <circle cx="70" cy="70" r="10" fill="${pal.gold}"/>

      <rect x="1815" y="35" width="70" height="70" fill="${pal.bg}"/>
      <polygon points="1850,42 1878,70 1850,98 1822,70" fill="${pal.primary}"/>
      <circle cx="1850" cy="70" r="10" fill="${pal.gold}"/>

      <rect x="35" y="975" width="70" height="70" fill="${pal.bg}"/>
      <polygon points="70,982 98,1010 70,1038 42,1010" fill="${pal.primary}"/>
      <circle cx="70" cy="1010" r="10" fill="${pal.gold}"/>

      <rect x="1815" y="975" width="70" height="70" fill="${pal.bg}"/>
      <polygon points="1850,982 1878,1010 1850,1038 1822,1010" fill="${pal.primary}"/>
      <circle cx="1850" cy="1010" r="10" fill="${pal.gold}"/>
    </g>
  </g>

  ${slotBodies}
</svg>`;

  return {
    svg,
    summary: {
      paletteName: pal.name,
      archCount,
      characters,
      fx
    }
  };
}

/**
 * Modify an existing detailed SVG non-destructively when user asks for tweaks in the same conversation
 */
export function modifyExistingDetailedSvg(currentSvg, prompt) {
  try {
    const docRoot = parseSvgDocument(currentSvg);
    const ownerDoc = docRoot.ownerDocument;
    const styleEl = docRoot.querySelector('style') || docRoot.appendChild(ownerDoc.createElementNS(SVG_NS, 'style'));
    let css = styleEl.textContent || '';
    const low = (prompt || '').toLowerCase();
    const notes = [];

    // 1. Add shockwave
    if (low.includes('onde') || low.includes('choc') || low.includes('impact')) {
      const timeMatch = prompt.match(/(\d+(?:[.,]\d+)?)\s*s/);
      const delay = timeMatch ? parseFloat(timeMatch[1].replace(',', '.')) : 2.2;
      const cls = `fx-shockwave-${Math.floor(Math.random() * 900 + 100)}`;
      const ring = ownerDoc.createElementNS(SVG_NS, 'ellipse');
      ring.setAttribute('class', cls);
      ring.setAttribute('cx', '960');
      ring.setAttribute('cy', '922');
      ring.setAttribute('rx', '95');
      ring.setAttribute('ry', '16');
      ring.setAttribute('fill', 'none');
      ring.setAttribute('stroke', '#b84a27');
      ring.setAttribute('stroke-width', '4.5');
      docRoot.appendChild(ring);
      const rec = buildAnimationRecipe('shockwave', { className: cls, delay, duration: 0.9, origin: '960px 922px', scale: 1.85 });
      css = upsertAnimationRule(css, `.${cls}`, rec.declarations, rec.keyframes);
      notes.push(`• Onde de choc \`${cls}\` ajoutée à \`${delay}s\`.`);
    }

    // 2. Add animated falling sakura petals across the scene
    if (low.includes('pétale') || low.includes('petale') || low.includes('sakura')) {
      const clsA = `fx-petal-a-${Math.floor(Math.random() * 900 + 100)}`;
      const clsB = `fx-petal-b-${Math.floor(Math.random() * 900 + 100)}`;
      const g = ownerDoc.createElementNS(SVG_NS, 'g');
      g.setAttribute('id', `layer-petals-${Date.now()}`);
      [
        { cls: clsA, x: 350, y: 140, fill: '#b84a27' },
        { cls: clsB, x: 960, y: 150, fill: '#faf5eb' },
        { cls: clsA, x: 1520, y: 130, fill: '#d4a84f' }
      ].forEach(p => {
        const el = ownerDoc.createElementNS(SVG_NS, 'ellipse');
        el.setAttribute('class', p.cls);
        el.setAttribute('cx', String(p.x));
        el.setAttribute('cy', String(p.y));
        el.setAttribute('rx', '9');
        el.setAttribute('ry', '4.5');
        el.setAttribute('fill', p.fill);
        el.setAttribute('stroke', '#1f1c18');
        el.setAttribute('stroke-width', '1.5');
        g.appendChild(el);
      });
      docRoot.appendChild(g);
      css += `
.${clsA} { animation: fxPetalDriftA 5.4s linear infinite; }
.${clsB} { animation: fxPetalDriftB 6.6s linear 1.2s infinite; }
@keyframes fxPetalDriftA { 0% { transform: translate(-20px, 0px) rotate(0deg); opacity: 0; } 15% { opacity: 0.9; } 85% { opacity: 0.85; } 100% { transform: translate(80px, 820px) rotate(180deg); opacity: 0; } }
@keyframes fxPetalDriftB { 0% { transform: translate(20px, 0px) rotate(0deg); opacity: 0; } 15% { opacity: 0.9; } 85% { opacity: 0.85; } 100% { transform: translate(-80px, 820px) rotate(-160deg); opacity: 0; } }`;
      notes.push('• Pluie de pétales animée ajoutée en boucle infinie.');
    }

    // 3. Add rising energy sparks
    if (low.includes('étincelle') || low.includes('etincelle') || low.includes('particule') || low.includes('braise')) {
      const cls = `fx-sparks-${Math.floor(Math.random() * 900 + 100)}`;
      const g = ownerDoc.createElementNS(SVG_NS, 'g');
      g.setAttribute('class', cls);
      [340, 460, 910, 1020, 1480, 1590].forEach((cx, i) => {
        const c = ownerDoc.createElementNS(SVG_NS, 'circle');
        c.setAttribute('cx', String(cx));
        c.setAttribute('cy', String(880 + (i % 3) * 20));
        c.setAttribute('r', String(3.5 + (i % 2) * 1.5));
        c.setAttribute('fill', '#d4a84f');
        c.setAttribute('stroke', '#1f1c18');
        c.setAttribute('stroke-width', '1.2');
        g.appendChild(c);
      });
      docRoot.appendChild(g);
      css += `
.${cls} { animation: fxSparksUp 3.2s ease-out infinite; }
@keyframes fxSparksUp { 0% { transform: translateY(0px); opacity: 0; } 20% { opacity: 0.95; } 100% { transform: translateY(-560px); opacity: 0; } }`;
      notes.push('• Particules / étincelles dorées ascendantes ajoutées.');
    }

    // 4. Speed adjustment
    if (low.includes('ralent') || low.includes('plus lent') || low.includes('accél') || low.includes('accel') || low.includes('plus vite')) {
      const factor = (low.includes('ralent') || low.includes('plus lent')) ? 1.45 : 0.68;
      const parsed = parseCssText(css);
      for (const r of parsed.rules) {
        for (const a of r.animations) {
          a.duration = Math.max(0.05, Number((a.duration * factor).toFixed(2)));
          a.delay = Number((a.delay * factor).toFixed(2));
        }
        if (r.animations.length > 0) {
          r.declarations.animation = r.animations.map(a =>
            `${a.name} ${a.duration.toFixed(2)}s ${a.timing} ${a.delay ? a.delay.toFixed(2) + 's ' : ''}${a.iterationCount !== '1' ? a.iterationCount + ' ' : ''}${a.fillMode !== 'none' ? a.fillMode : ''}`.trim()
          ).join(', ');
        }
      }
      css = serializeParsedCss(parsed);
      notes.push(`• Rythme global ajusté (facteur ×${factor}).`);
    }

    // 5. Color overrides
    const hexes = prompt.match(/#[0-9a-fA-F]{6}\b/g);
    styleEl.textContent = '\n' + css + '\n';
    let outXml = new XMLSerializer().serializeToString(docRoot);
    if (hexes && hexes.length >= 1) {
      outXml = outXml.replace(/#e6d5b8/gi, hexes[0]);
      notes.push(`• Fond remplacé par \`${hexes[0]}\`.`);
      if (hexes[1]) {
        outXml = outXml.replace(/#b84a27/gi, hexes[1]);
        notes.push(`• Couleur principale remplacée par \`${hexes[1]}\`.`);
      }
    }

    if (notes.length === 0) return null;
    if (!outXml.startsWith('<?xml')) outXml = '<?xml version="1.0" encoding="UTF-8"?>\n' + outXml;
    return { svg: outXml, summary: notes.join('\n') };
  } catch {
    return null;
  }
}
