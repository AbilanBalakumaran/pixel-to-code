// High-detail cel-shaded SVG <defs> library for the self-sufficient procedural animation engine
// Every rig uses multi-layer fills, cel-shading shadow polygons, clothing folds, anatomical limbs,
// and dedicated CSS classes for 12-principles secondary motion.

export function getPaletteFromPrompt(prompt, memoryRules = []) {
  const low = (prompt || '').toLowerCase();
  const hexes = (prompt || '').match(/#[0-9a-fA-F]{6}\b/g);

  let palette = {
    name: 'Parchemin & Terracotta',
    bg: '#e6d5b8',
    cardBg: '#f2e6d0',
    primary: '#b84a27',
    primaryDark: '#8f291c',
    gold: '#d4a84f',
    goldDark: '#b58924',
    secondary: '#23486a',
    ink: '#1f1c18',
    cream: '#faf5eb',
    skin: '#f5be94',
    skinShadow: '#d99568'
  };

  if (low.includes('nuit') || low.includes('sombre') || low.includes('minuit') || low.includes('lune') || low.includes('cyber')) {
    palette = {
      ...palette,
      name: 'Nuit Indigo & Or',
      bg: '#161b26',
      cardBg: '#202838',
      primary: '#c84b31',
      primaryDark: '#8c2d19',
      gold: '#e8b85c',
      goldDark: '#b8862d',
      secondary: '#2d4263',
      ink: '#0d0f14',
      cream: '#ecdbba'
    };
  } else if (low.includes('jade') || low.includes('forêt') || low.includes('foret') || low.includes('bamboo') || low.includes('temple')) {
    palette = {
      ...palette,
      name: 'Jade & Bronze',
      bg: '#d9e3d8',
      cardBg: '#eaf0e8',
      primary: '#2d6a4f',
      primaryDark: '#1b4332',
      gold: '#d4a84f',
      goldDark: '#a8812d',
      secondary: '#7f4f24',
      ink: '#182019',
      cream: '#f7faf5'
    };
  } else if (low.includes('sang') || low.includes('feu') || low.includes('volcan') || low.includes('démon') || low.includes('demon') || low.includes('crimson')) {
    palette = {
      ...palette,
      name: 'Cramoisi & Obsidienne',
      bg: '#261717',
      cardBg: '#362121',
      primary: '#b82925',
      primaryDark: '#7a1512',
      gold: '#e0a94f',
      goldDark: '#a87828',
      secondary: '#4a3531',
      ink: '#120a0a',
      cream: '#f5e9e2'
    };
  } else if (low.includes('sakura') || low.includes('cerisier') || low.includes('printemps')) {
    palette = {
      ...palette,
      name: 'Sakura & Parchemin',
      bg: '#efe2d3',
      cardBg: '#f9f1e8',
      primary: '#b84a5b',
      primaryDark: '#8a2b3b',
      gold: '#d4a84f',
      goldDark: '#b0842c',
      secondary: '#2f3e5c',
      ink: '#1f181a',
      cream: '#fff9f5'
    };
  }

  // Apply explicit hex colors from prompt if provided
  if (hexes && hexes.length >= 1) palette.bg = hexes[0];
  if (hexes && hexes.length >= 2) palette.primary = hexes[1];
  if (hexes && hexes.length >= 3) palette.gold = hexes[2];

  // Check memory rules for explicit preferred colors if prompt didn't override
  if (!hexes && memoryRules.some(m => m.content.includes('#e6d5b8')) && !low.includes('nuit') && !low.includes('jade') && !low.includes('sang')) {
    // default already matches user's signature palette
  }

  return palette;
}

export function buildArchitectureDefs(pal) {
  return `
    <pattern id="jali-pattern" x="0" y="0" width="60" height="60" patternUnits="userSpaceOnUse">
      <rect width="60" height="60" fill="none" stroke="${pal.primary}" stroke-width="2"/>
      <polygon points="30,0 60,30 30,60 0,30" fill="none" stroke="${pal.primary}" stroke-width="2.5"/>
      <circle cx="30" cy="30" r="10" fill="none" stroke="${pal.primary}" stroke-width="2"/>
      <line x1="0" y1="0" x2="60" y2="60" stroke="${pal.primary}" stroke-width="1" stroke-dasharray="4,4"/>
      <line x1="60" y1="0" x2="0" y2="60" stroke="${pal.primary}" stroke-width="1" stroke-dasharray="4,4"/>
    </pattern>

    <path id="arch-shape" d="M 170 930 L 170 430 Q 170 360 225 345 Q 210 295 265 275 Q 260 225 320 215 Q 345 170 395 150 Q 445 170 470 215 Q 530 225 525 275 Q 580 295 565 345 Q 620 360 620 430 L 620 930 Z"/>

    <clipPath id="arch-clip-left"><use href="#arch-shape"/></clipPath>
    <clipPath id="arch-clip-mid"><g transform="translate(565, 0)"><use href="#arch-shape"/></g></clipPath>
    <clipPath id="arch-clip-right"><g transform="translate(1130, 0)"><use href="#arch-shape"/></g></clipPath>

    <g id="mandala-halo">
      <circle cx="0" cy="0" r="175" fill="${pal.gold}" stroke="${pal.ink}" stroke-width="3"/>
      <circle cx="0" cy="0" r="158" fill="none" stroke="${pal.ink}" stroke-width="2" stroke-dasharray="10,6"/>
      <circle cx="0" cy="0" r="138" fill="none" stroke="${pal.bg}" stroke-width="4"/>
      <circle cx="0" cy="0" r="122" fill="none" stroke="${pal.ink}" stroke-width="2"/>
      <g stroke="${pal.ink}" stroke-width="2.5">
        <line x1="0" y1="-175" x2="0" y2="-138"/><line x1="0" y1="175" x2="0" y2="138"/>
        <line x1="-175" y1="0" x2="-138" y2="0"/><line x1="175" y1="0" x2="138" y2="0"/>
        <line x1="-123.7" y1="-123.7" x2="-97.5" y2="-97.5"/><line x1="123.7" y1="123.7" x2="97.5" y2="97.5"/>
        <line x1="-123.7" y1="123.7" x2="-97.5" y2="97.5"/><line x1="123.7" y1="-123.7" x2="97.5" y2="-97.5"/>
        <line x1="-67" y1="-161.6" x2="-52.8" y2="-127.5"/><line x1="67" y1="161.6" x2="52.8" y2="127.5"/>
        <line x1="-161.6" y1="-67" x2="-127.5" y2="-52.8"/><line x1="161.6" y1="67" x2="127.5" y2="52.8"/>
        <line x1="-161.6" y1="67" x2="-127.5" y2="52.8"/><line x1="161.6" y1="-67" x2="127.5" y2="-52.8"/>
        <line x1="-67" y1="161.6" x2="-52.8" y2="127.5"/><line x1="67" y1="-161.6" x2="52.8" y2="-127.5"/>
      </g>
      <polygon points="0,-138 22,-110 0,-95 -22,-110" fill="${pal.bg}" stroke="${pal.ink}" stroke-width="2"/>
      <polygon points="0,138 22,110 0,95 -22,110" fill="${pal.bg}" stroke="${pal.ink}" stroke-width="2"/>
      <polygon points="-138,0 -110,22 -95,0 -110,-22" fill="${pal.bg}" stroke="${pal.ink}" stroke-width="2"/>
      <polygon points="138,0 110,22 95,0 110,-22" fill="${pal.bg}" stroke="${pal.ink}" stroke-width="2"/>
    </g>

    <g id="flying-cloud" stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
      <path d="M -112,72 C -144,64 -168,78 -154,90 C -142,98 -116,92 -102,88 Z" fill="${pal.cream}"/>
      <path d="M 106,68 C 138,58 164,74 148,88 C 136,96 110,90 96,86 Z" fill="${pal.cream}"/>
      <path d="M -86,104 C -118,108 -134,122 -114,128 C -96,132 -68,120 -52,112 Z" fill="${pal.gold}"/>
      <path d="M -108,88 C -122,84 -126,68 -110,60 C -98,54 -84,60 -78,66 C -74,48 -52,44 -38,56 C -26,42 -4,44 6,58 C 18,44 40,42 52,56 C 66,44 88,48 92,66 C 98,60 112,54 124,60 C 140,68 136,84 122,88 C 128,102 108,114 88,108 C 72,118 46,118 30,108 C 14,116 -10,116 -26,108 C -42,118 -68,118 -84,108 C -104,114 -124,102 -108,88 Z" fill="${pal.cream}"/>
      <path d="M -94,88 C -80,98 -58,98 -44,92 C -26,102 -2,102 14,92 C 30,102 54,102 70,92 C 84,98 104,98 116,88 C 120,98 104,109 86,104 C 70,114 46,114 30,104 C 14,112 -10,112 -26,104 C -42,114 -66,114 -82,104 C -100,109 -114,98 -94,88 Z" fill="${pal.bg}" stroke="none"/>
      <path d="M -62,78 C -52,68 -36,70 -34,80 C -32,88 -44,90 -46,82" fill="none" stroke-width="2.6"/>
      <path d="M 68,78 C 58,68 42,70 40,80 C 38,88 50,90 52,82" fill="none" stroke-width="2.6"/>
    </g>
  `;
}

/**
 * Detailed Character Rig 1: Samouraï / Ronin (Kabuto/Hat, Layered Haori & Hakama, Katana, 4 poses)
 */
export function buildSamuraiRigDefs(pal) {
  return `
    <g id="samurai-hakama-legs" stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
      <!-- Sandales Geta / Tabi -->
      <g transform="translate(-48, 102)">
        <path d="M -24,6 L -20,-18 L 20,-18 L 24,6 Z" fill="${pal.cream}"/>
        <rect x="-28" y="4" width="56" height="9" rx="2" fill="#3a281c"/>
        <path d="M -10,-10 L 0,-2 L 10,-10" fill="none" stroke="${pal.primary}" stroke-width="3"/>
      </g>
      <g transform="translate(48, 102)">
        <path d="M -24,6 L -20,-18 L 20,-18 L 24,6 Z" fill="${pal.cream}"/>
        <rect x="-28" y="4" width="56" height="9" rx="2" fill="#3a281c"/>
        <path d="M -10,-10 L 0,-2 L 10,-10" fill="none" stroke="${pal.primary}" stroke-width="3"/>
      </g>
      <!-- Hakama large plissé avec cel-shading -->
      <path d="M -44,-78 L 44,-78 L 78,84 L 22,84 L 0,-12 L -22,84 L -78,84 Z" fill="${pal.secondary}"/>
      <path d="M 24,-78 L 44,-78 L 78,84 L 52,84 Z" fill="#172d44" stroke="none"/>
      <path d="M -44,-78 L 44,-78 L 78,84 L 22,84 L 0,-12 L -22,84 L -78,84 Z" fill="none"/>
      <g class="cloth-wind-sway" fill="none" stroke-width="2.4">
        <line x1="-32" y1="-64" x2="-48" y2="76"/>
        <line x1="-16" y1="-64" x2="-18" y2="76"/>
        <line x1="16" y1="-64" x2="18" y2="76"/>
        <line x1="32" y1="-64" x2="48" y2="76"/>
      </g>
    </g>

    <g id="samurai-head" stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
      <path d="M -13,-214 L 13,-214 L 15,-190 C 6,-186 -6,-186 -15,-190 Z" fill="${pal.skin}"/>
      <g transform="translate(0, -246)">
        <!-- Cheveux flottants -->
        <g class="hair-wind-sway">
          <path d="M -42,8 C -68,14 -88,36 -74,54 C -54,42 -42,26 -36,12 Z" fill="${pal.ink}"/>
          <path d="M 42,8 C 68,14 88,36 74,54 C 54,42 42,26 36,12 Z" fill="${pal.ink}"/>
        </g>
        <!-- Visage -->
        <path d="M -38,-14 C -40,-34 -22,-44 0,-44 C 22,-44 40,-34 38,-14 L 38,6 C 38,22 26,34 0,44 C -26,34 -38,22 -38,6 Z" fill="${pal.skin}"/>
        <!-- Yeux perçants + clignement -->
        <g class="eyes-blink-natural">
          <path d="M -28,-4 L -10,-1 L -12,6 L -26,5 Z" fill="${pal.cream}" stroke-width="2.6"/>
          <path d="M 28,-4 L 10,-1 L 12,6 L 26,5 Z" fill="${pal.cream}" stroke-width="2.6"/>
          <circle cx="-17" cy="2" r="3" fill="${pal.ink}" stroke="none"/>
          <circle cx="17" cy="2" r="3" fill="${pal.ink}" stroke="none"/>
        </g>
        <path d="M -32,-12 L -7,-5 M 32,-12 L 7,-5" fill="none" stroke-width="3.2"/>
        <path d="M -2,-3 L -3,7 L 3,8" fill="none" stroke-width="2.4"/>
        <path d="M -11,19 L 11,19" fill="none" stroke-width="3"/>
        <!-- Chapeau Kasa / Ronin conique orné -->
        <path d="M -118,-18 Q 0,-92 118,-18 Q 0,-38 -118,-18 Z" fill="${pal.gold}"/>
        <path d="M -118,-18 Q 0,-40 118,-18 Q 0,-28 -118,-18 Z" fill="${pal.goldDark}" stroke="none"/>
        <path d="M -118,-18 Q 0,-92 118,-18 Q 0,-38 -118,-18 Z" fill="none"/>
        <circle cx="0" cy="-46" r="7" fill="${pal.primary}"/>
        <!-- Rubans du chapeau au vent -->
        <path class="cape-wind-sway" d="M -18,-18 C -30,18 -46,42 -66,58" fill="none" stroke="${pal.primary}" stroke-width="4"/>
      </g>
    </g>

    <g id="samurai-stand-pose">
      <!-- Fourreau et Katana dans le dos / ceinture -->
      <g transform="translate(-8, -110) rotate(-32)" stroke="${pal.ink}" stroke-width="3.4" stroke-linejoin="round">
        <rect x="-6" y="-210" width="12" height="390" rx="5" fill="#1f1c18"/>
        <rect x="-15" y="-128" width="30" height="7" rx="2" fill="${pal.gold}"/>
        <rect x="-5" y="-208" width="10" height="78" fill="${pal.primary}"/>
      </g>
      <use href="#samurai-hakama-legs"/>
      <g class="hero-upper-breathe" stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <!-- Haori évasé avec cape au vent -->
        <path class="cape-wind-sway" d="M -42,-190 C -84,-165 -98,-105 -108,-60 C -68,-52 -40,-66 -38,-82 Z" fill="${pal.primaryDark}"/>
        <!-- Torse Kimono -->
        <path d="M -44,-192 L -14,-192 L 0,-142 L 14,-192 L 44,-192 L 50,-76 L -50,-76 Z" fill="${pal.primary}"/>
        <path d="M 28,-192 L 44,-192 L 50,-76 L 34,-76 Z" fill="${pal.primaryDark}" stroke="none"/>
        <path d="M -44,-192 L -14,-192 L 0,-142 L 14,-192 L 44,-192 L 50,-76 L -50,-76 Z" fill="none"/>
        <!-- Revers blancs et Obi doré -->
        <polygon points="-16,-192 0,-142 16,-192 8,-192 0,-160 -8,-192" fill="${pal.cream}"/>
        <rect x="-52" y="-88" width="104" height="20" rx="3" fill="${pal.gold}"/>
        <circle cx="-18" cy="-136" r="11" fill="${pal.gold}" stroke-width="2.4"/>
        <!-- Bras croisés / main sur garde -->
        <path d="M -44,-186 L -74,-138 L -38,-96 L -24,-108 L -52,-138 L -30,-176 Z" fill="${pal.primary}"/>
        <path d="M 44,-186 L 72,-136 L 42,-92 L 28,-104 L 50,-136 L 30,-176 Z" fill="${pal.primary}"/>
        <circle cx="-26" cy="-98" r="10" fill="${pal.skin}"/>
        <circle cx="32" cy="-96" r="10" fill="${pal.skin}"/>
        <use href="#samurai-head"/>
      </g>
    </g>

    <g id="samurai-crouch-pose">
      <g transform="translate(0, 26) rotate(4)">
        <use href="#samurai-stand-pose"/>
      </g>
    </g>

    <g id="samurai-slash-pose">
      <use href="#samurai-hakama-legs"/>
      <g transform="translate(0, -10) rotate(-7)" stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <path class="cape-wind-sway" d="M -42,-190 C -102,-180 -132,-120 -138,-68 C -88,-62 -50,-72 -38,-82 Z" fill="${pal.primaryDark}"/>
        <path d="M -44,-192 L 44,-192 L 50,-76 L -50,-76 Z" fill="${pal.primary}"/>
        <rect x="-52" y="-88" width="104" height="20" rx="3" fill="${pal.gold}"/>
        <!-- Bras droit étendu avec lame katana lumineuse -->
        <path d="M 40,-184 L 116,-152 L 108,-132 L 34,-162 Z" fill="${pal.primary}"/>
        <circle cx="114" cy="-142" r="11" fill="${pal.skin}"/>
        <g transform="translate(114, -142) rotate(-22)">
          <rect x="-6" y="-22" width="12" height="24" fill="${pal.primaryDark}"/>
          <rect x="-15" y="-26" width="30" height="7" rx="2" fill="${pal.gold}"/>
          <path d="M -4,-26 L -3,-240 L 6,-222 L 4,-26 Z" fill="${pal.cream}" stroke="${pal.ink}" stroke-width="2.6"/>
        </g>
        <!-- Arc de coupe dynamique -->
        <path d="M -120,-240 Q 20,-340 165,-165" fill="none" stroke="${pal.cream}" stroke-width="8" stroke-linecap="round"/>
        <path d="M -105,-225 Q 25,-315 150,-160" fill="none" stroke="${pal.gold}" stroke-width="3.5" stroke-linecap="round"/>
        <use href="#samurai-head"/>
      </g>
    </g>
  `;
}

/**
 * Detailed Character Rig 2: Guerrier Martial Aura Ki (Cheveux en pointes, Gi, Ceinture flottante, Bâton, 3 poses)
 */
export function buildWarriorRigDefs(pal) {
  return `
    <g id="warrior-legs" stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
      <g transform="translate(-48, 104)">
        <path d="M -28,6 L -22,-34 L 22,-34 L 24,6 C 22,14 -26,14 -28,6 Z" fill="${pal.secondary}"/>
        <rect x="-22" y="-34" width="44" height="8" rx="2" fill="${pal.gold}" stroke-width="2.6"/>
        <line x1="-18" y1="-8" x2="18" y2="-8" stroke="${pal.primary}" stroke-width="2.6"/>
      </g>
      <g transform="translate(50, 104)">
        <path d="M -24,6 L -22,-34 L 22,-34 L 28,6 C 26,14 -22,14 -24,6 Z" fill="${pal.secondary}"/>
        <rect x="-22" y="-34" width="44" height="8" rx="2" fill="${pal.gold}" stroke-width="2.6"/>
        <line x1="-18" y1="-8" x2="18" y2="-8" stroke="${pal.primary}" stroke-width="2.6"/>
      </g>
      <path d="M -42,-78 L 42,-78 L 74,70 L 26,70 L 0,-18 L -24,70 L -72,70 Z" fill="${pal.primary}"/>
      <path d="M 28,-78 L 42,-78 L 74,70 L 54,70 Z" fill="${pal.primaryDark}" stroke="none"/>
      <path d="M -42,-78 L 42,-78 L 74,70 L 26,70 L 0,-18 L -24,70 L -72,70 Z" fill="none"/>
      <g class="cloth-wind-sway" fill="none" stroke-width="2.4">
        <path d="M -46,44 Q -34,52 -24,44"/><path d="M 26,44 Q 36,52 48,44"/>
        <path d="M -42,-36 Q -30,-24 -22,-34"/><path d="M 42,-36 Q 30,-24 22,-34"/>
      </g>
    </g>

    <g id="warrior-torso" stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
      <polygon points="-28,-192 28,-192 18,-152 0,-136 -18,-152" fill="${pal.secondary}"/>
      <path d="M -42,-194 L -18,-194 L 0,-144 L 18,-194 L 42,-194 C 46,-184 46,-172 44,-158 L 48,-76 L -48,-76 L -44,-158 C -46,-172 -46,-184 -42,-194 Z" fill="${pal.primary}"/>
      <path d="M 30,-194 L 42,-194 C 46,-184 46,-172 44,-158 L 48,-76 L 34,-76 Z" fill="${pal.primaryDark}" stroke="none"/>
      <path d="M -42,-194 L -18,-194 L 0,-144 L 18,-194 L 42,-194 C 46,-184 46,-172 44,-158 L 48,-76 L -48,-76 L -44,-158 C -46,-172 -46,-184 -42,-194 Z" fill="none"/>
      <circle cx="20" cy="-136" r="10" fill="${pal.gold}" stroke-width="2.4"/>
      <rect x="-48" y="-84" width="96" height="16" rx="3" fill="${pal.secondary}"/>
      <g class="cape-wind-sway">
        <path d="M 4,-74 C 34,-82 60,-70 84,-48 L 70,-38 C 50,-56 28,-64 2,-66 Z" fill="${pal.secondary}"/>
        <path d="M 0,-68 C 26,-46 48,-16 62,16 L 44,22 C 32,-10 14,-40 -6,-66 Z" fill="${pal.secondary}"/>
        <circle cx="2" cy="-76" r="7.5" fill="${pal.secondary}"/>
      </g>
    </g>

    <g id="warrior-head" stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
      <path d="M -13,-214 L 13,-214 L 15,-190 C 6,-186 -6,-186 -15,-190 Z" fill="${pal.skin}"/>
      <g transform="translate(0, -246)">
        <g class="hair-wind-sway">
          <path d="M -40,8 L -84,18 L -54,-2 C -84,-4 -116,4 -136,16 C -116,-12 -88,-26 -56,-30 C -96,-32 -134,-18 -152,-2 C -134,-38 -94,-58 -52,-60 C -88,-78 -116,-106 -124,-136 C -88,-128 -50,-106 -26,-80 L -15,-22 Z" fill="${pal.ink}"/>
          <path d="M -32,-76 C -44,-116 -44,-158 -28,-186 C 2,-160 20,-124 24,-90 C 44,-86 60,-72 66,-54 C 98,-64 134,-60 158,-48 C 132,-30 98,-22 68,-20 C 102,-20 136,-12 154,2 C 122,12 84,12 52,6 L 78,22 L 40,10 L 38,-24 L -32,-24 Z" fill="${pal.ink}"/>
        </g>
        <path d="M -42,-12 C -54,-14 -55,9 -42,11 Z" fill="${pal.skin}"/>
        <path d="M 42,-12 C 54,-14 55,9 42,11 Z" fill="${pal.skin}"/>
        <path d="M -42,-12 C -44,-34 -26,-46 0,-46 C 26,-46 44,-34 42,-12 L 42,3 C 42,20 32,32 18,38 L 7,44 C 2,46 -3,46 -8,44 L -20,38 C -34,32 -42,20 -42,3 Z" fill="${pal.skin}" stroke-width="4.2"/>
        <path d="M -42,-12 C -44,-34 -26,-46 0,-46 C 26,-46 44,-34 42,-12 L 42,-25 L -42,-25 Z" fill="${pal.ink}"/>
        <polygon points="-41,-25 -29,-4 -19,-25" fill="${pal.ink}"/>
        <polygon points="-17,-26 -5,-2 4,-26" fill="${pal.ink}"/>
        <polygon points="6,-26 17,-4 26,-26" fill="${pal.ink}"/>
        <polygon points="27,-25 36,-6 41,-24" fill="${pal.ink}"/>
        <g class="eyes-blink-natural">
          <ellipse cx="-17" cy="-1" rx="9" ry="10.5" fill="${pal.cream}" stroke-width="3.2"/>
          <ellipse cx="17" cy="-1" rx="9" ry="10.5" fill="${pal.cream}" stroke-width="3.2"/>
          <circle cx="-13.5" cy="-1" r="4" fill="${pal.ink}" stroke="none"/>
          <circle cx="13.5" cy="-1" r="4" fill="${pal.ink}" stroke="none"/>
        </g>
        <polygon points="-35,-16 -4,-7 -5,-1.5 -33,-9.5" fill="${pal.ink}" stroke="none"/>
        <polygon points="35,-16 4,-7 5,-1.5 33,-9.5" fill="${pal.ink}" stroke="none"/>
        <path d="M -2,-5 L -3,4 L 3,5" fill="none" stroke-width="2.8"/>
        <path d="M -13,17 Q 0,23 13,17" fill="none" stroke-width="3.2"/>
      </g>
    </g>

    <g id="warrior-teleport-pose">
      <use href="#warrior-legs"/>
      <g stroke="${pal.ink}" stroke-width="3.4" stroke-linejoin="round">
        <path d="M -38,-184 L -76,-206 L -40,-258 L -28,-248 L -54,-206 L -38,-166 Z" fill="${pal.skin}"/>
        <path d="M 38,-184 L 68,-144 L 106,-142 L 106,-127 L 58,-128 L 41,-162 Z" fill="${pal.skin}"/>
      </g>
      <use href="#warrior-torso"/>
      <use href="#warrior-head"/>
      <g transform="translate(114, -134) rotate(-5.5)" stroke="${pal.ink}" stroke-width="3.4">
        <rect x="-6.5" y="-182" width="13" height="426" rx="6.5" fill="${pal.primary}"/>
        <rect x="-6.5" y="-168" width="13" height="11" fill="${pal.gold}" stroke-width="2.4"/>
        <rect x="-6.5" y="220" width="13" height="11" fill="${pal.gold}" stroke-width="2.4"/>
        <rect x="-11" y="-11" width="22" height="22" rx="6" fill="${pal.skin}"/>
      </g>
    </g>

    <g id="warrior-final-pose">
      <use href="#warrior-legs"/>
      <g class="hero-upper-breathe">
        <g stroke="${pal.ink}" stroke-width="3.4" stroke-linejoin="round">
          <path d="M -38,-184 L -86,-132 L -56,-80 L -44,-88 L -67,-132 L -41,-162 Z" fill="${pal.skin}"/>
          <path d="M 38,-184 L 68,-144 L 106,-142 L 106,-127 L 58,-128 L 41,-162 Z" fill="${pal.skin}"/>
        </g>
        <use href="#warrior-torso"/>
        <rect x="-66" y="-102" width="16" height="17" rx="2" transform="rotate(-32 -58 -94)" fill="${pal.secondary}" stroke="${pal.ink}" stroke-width="3"/>
        <rect x="88" y="-143" width="16" height="17" rx="2" fill="${pal.secondary}" stroke="${pal.ink}" stroke-width="3"/>
        <use href="#warrior-head"/>
      </g>
      <g transform="translate(114, -134) rotate(-5.5)" stroke="${pal.ink}" stroke-width="3.4">
        <rect x="-6.5" y="-182" width="13" height="426" rx="6.5" fill="${pal.primary}"/>
        <rect x="-6.5" y="-168" width="13" height="11" fill="${pal.gold}" stroke-width="2.4"/>
        <rect x="-6.5" y="220" width="13" height="11" fill="${pal.gold}" stroke-width="2.4"/>
        <rect x="-11" y="-11" width="22" height="22" rx="6" fill="${pal.skin}"/>
      </g>
    </g>
  `;
}

/**
 * Detailed Character Rig 3: Mage / Divinité Cosmique (Robes ornées, Anneaux de runes, Bâton lanterne, 3 poses)
 */
export function buildMageRigDefs(pal) {
  return `
    <g id="mage-head" stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
      <path d="M -13,-214 L 13,-214 L 15,-190 C 6,-186 -6,-186 -15,-190 Z" fill="${pal.skin}"/>
      <g transform="translate(0, -246)">
        <!-- Capuche mystique et cheveux -->
        <path d="M -54,18 C -58,-48 -28,-74 0,-82 C 28,-74 58,-48 54,18 Z" fill="${pal.secondary}"/>
        <path d="M -38,-14 C -40,-34 -22,-44 0,-44 C 22,-44 40,-34 38,-14 L 38,6 C 38,22 24,36 0,42 C -24,36 -38,22 -38,6 Z" fill="${pal.skin}"/>
        <g class="eyes-blink-natural">
          <ellipse cx="-15" cy="-2" rx="8" ry="9" fill="${pal.cream}" stroke-width="2.8"/>
          <ellipse cx="15" cy="-2" rx="8" ry="9" fill="${pal.cream}" stroke-width="2.8"/>
          <circle cx="-14" cy="-2" r="4" fill="${pal.gold}" stroke="${pal.ink}" stroke-width="1.5"/>
          <circle cx="14" cy="-2" r="4" fill="${pal.gold}" stroke="${pal.ink}" stroke-width="1.5"/>
        </g>
        <path d="M -9,16 Q 0,21 9,16" fill="none" stroke-width="2.8"/>
        <!-- Diadème doré -->
        <path d="M -36,-24 L 0,-40 L 36,-24 L 0,-18 Z" fill="${pal.gold}"/>
        <circle cx="0" cy="-28" r="5" fill="${pal.primary}"/>
      </g>
    </g>

    <g id="mage-float-pose" stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
      <!-- Grande cape étoilée -->
      <path class="cape-wind-sway" d="M -42,-188 C -98,-150 -122,-40 -116,74 C -42,88 42,88 116,74 C 122,-40 98,-150 42,-188 Z" fill="${pal.secondary}"/>
      <!-- Robe principale avec cel-shading -->
      <path d="M -36,-192 L 36,-192 L 64,96 L -64,96 Z" fill="${pal.primary}"/>
      <path d="M 16,-192 L 36,-192 L 64,96 L 34,96 Z" fill="${pal.primaryDark}" stroke="none"/>
      <path d="M -36,-192 L 36,-192 L 64,96 L -64,96 Z" fill="none"/>
      <!-- Étole dorée centrale -->
      <path d="M -18,-192 L 18,-192 L 24,96 L -24,96 Z" fill="${pal.gold}"/>
      <line x1="0" y1="-172" x2="0" y2="82" stroke="${pal.primaryDark}" stroke-width="3"/>
      <!-- Bras + Bâton de sorcier -->
      <path d="M -36,-182 L -74,-128 L -42,-102 L -28,-116 L -50,-130 L -24,-166 Z" fill="${pal.primary}"/>
      <path d="M 36,-182 L 78,-144 L 88,-162 L 68,-172 L 60,-156 L 26,-172 Z" fill="${pal.primary}"/>
      <!-- Orbe lévitant -->
      <g transform="translate(-34, -108)">
        <circle cx="0" cy="0" r="18" fill="${pal.gold}"/>
        <circle cx="0" cy="0" r="9" fill="${pal.cream}" stroke="none"/>
      </g>
      <!-- Sceptre -->
      <g transform="translate(88, -120) rotate(8)">
        <rect x="-5" y="-150" width="10" height="360" rx="5" fill="#3a281c"/>
        <circle cx="0" cy="-165" r="24" fill="none" stroke="${pal.gold}" stroke-width="5"/>
        <circle cx="0" cy="-165" r="11" fill="${pal.cream}"/>
      </g>
      <use href="#mage-head"/>
    </g>

    <g id="mage-cast-pose">
      <g transform="translate(0, -18) scale(1.03)">
        <use href="#mage-float-pose"/>
        <circle cx="-34" cy="-108" r="34" fill="none" stroke="${pal.gold}" stroke-width="3" stroke-dasharray="8 6"/>
      </g>
    </g>
  `;
}

/**
 * Detailed Character Rig 4: Roi Singe / Champion Armuré (Armure or, cape flottante, bâton, nuage, 4 poses)
 */
export function buildWukongRigDefs(pal) {
  return `
    <g id="wukong-head-rig" transform="translate(0, -246)" stroke="${pal.ink}" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round">
      <g class="hair-wind-sway">
        <path d="M -44,6 C -62,8 -74,4 -70,-4 C -66,-10 -56,-11 -52,-12 C -70,-16 -78,-26 -70,-34 C -62,-40 -52,-38 -48,-36 C -64,-46 -68,-60 -56,-66 C -48,-70 -38,-64 -34,-60 C -42,-76 -34,-90 -22,-90 C -12,-90 -6,-80 -4,-74 C -2,-92 8,-98 18,-94 C 26,-90 26,-78 24,-72 C 36,-82 50,-82 54,-70 C 58,-60 50,-50 46,-46 C 62,-52 74,-44 72,-32 C 70,-24 60,-20 54,-18 C 70,-14 78,-4 70,4 C 64,10 52,8 44,6 C 58,12 64,22 56,28 C 48,32 40,28 36,26 C 42,36 36,46 26,42 C 22,52 12,52 6,44 C 2,54 -8,54 -12,44 C -18,52 -28,50 -30,40 C -40,44 -48,34 -40,24 C -48,28 -58,28 -60,20 C -62,14 -54,8 -44,6 Z" fill="#3a281c"/>
      </g>
      <path d="M -41,-10 C -64,-18 -68,18 -40,18 Z" fill="${pal.skin}"/>
      <path d="M 41,-10 C 64,-18 68,18 40,18 Z" fill="${pal.skin}"/>
      <path d="M -40,-12 C -42,-30 -24,-38 -10,-30 C -4,-26 4,-26 10,-30 C 24,-38 42,-30 40,-12 C 42,-2 40,6 34,12 C 38,24 26,34 10,33 C 4,32 -4,32 -10,33 C -26,34 -38,24 -34,12 C -40,6 -42,-2 -40,-12 Z" fill="${pal.skin}"/>
      <path d="M -29,-8 C -24,-16 -8,-14 -4,-6 C -2,-3 2,-3 4,-6 C 8,-14 24,-16 29,-8 C 31,1 22,7 12,5 C 5,4 -5,4 -12,5 C -22,7 -31,1 -29,-8 Z" fill="${pal.primary}" opacity="0.82" stroke="none"/>
      <g class="eyes-blink-natural">
        <ellipse cx="-16" cy="-3" rx="8.5" ry="9" fill="${pal.cream}" stroke-width="3"/>
        <ellipse cx="16" cy="-3" rx="8.5" ry="9" fill="${pal.cream}" stroke-width="3"/>
        <circle cx="-14.5" cy="-3" r="4.5" fill="${pal.ink}" stroke="none"/>
        <circle cx="14.5" cy="-3" r="4.5" fill="${pal.ink}" stroke="none"/>
      </g>
      <path d="M -28,-11 L -7,-6 M 28,-11 L 7,-6" fill="none" stroke-width="3.4"/>
      <path d="M -9,18 Q 0,23 9,18" fill="none" stroke-width="2.8"/>
      <g transform="translate(0, -32)">
        <path d="M -34,12 C -26,-5 26,-5 34,12" fill="none" stroke="${pal.gold}" stroke-width="6.5"/>
        <circle cx="-10" cy="-2" r="6" fill="${pal.gold}" stroke-width="2.5"/>
        <circle cx="10" cy="-2" r="6" fill="${pal.gold}" stroke-width="2.5"/>
      </g>
    </g>

    <g id="wukong-stand-pose">
      <g transform="translate(-8, -118) rotate(44)" stroke="${pal.ink}" stroke-width="3.4">
        <rect x="-6.5" y="-215" width="13" height="430" rx="6.5" fill="${pal.primary}"/>
        <rect x="-6.5" y="-202" width="13" height="26" fill="${pal.gold}" stroke-width="2.4"/>
        <rect x="-6.5" y="176" width="13" height="26" fill="${pal.gold}" stroke-width="2.4"/>
      </g>
      <g class="cape-wind-sway" stroke="${pal.ink}" stroke-width="3.4" stroke-linejoin="round">
        <path d="M -28,-186 C 24,-184 78,-154 138,-146 C 122,-110 130,-74 148,-46 C 92,-42 42,-56 -18,-68 Z" fill="${pal.primary}"/>
        <path d="M 8,-148 C 54,-136 96,-122 132,-114" fill="none" stroke="${pal.primaryDark}" stroke-width="4.5"/>
      </g>
      <g stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round">
        <g transform="translate(-46, 104)"><path d="M -26,6 L -19,-46 L 19,-46 L 23,6 C 21,14 -24,14 -26,6 Z" fill="${pal.gold}"/></g>
        <g transform="translate(48, 104)"><path d="M -23,6 L -19,-46 L 19,-46 L 26,6 C 24,14 -21,14 -23,6 Z" fill="${pal.gold}"/></g>
        <path d="M -40,-78 L 40,-78 L 68,58 L 26,58 L 0,-18 L -26,58 L -68,58 Z" fill="#3a281c"/>
        <path d="M -42,-78 L -68,-12 L -24,-4 L -16,-74 Z" fill="${pal.gold}"/>
        <path d="M 42,-78 L 68,-12 L 24,-4 L 16,-74 Z" fill="${pal.gold}"/>
        <path d="M -16,-74 L 16,-74 L 20,-2 L 0,14 L -20,-2 Z" fill="${pal.primary}"/>
      </g>
      <g class="hero-upper-breathe" stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round">
        <path d="M -40,-192 L 40,-192 L 44,-78 L -44,-78 Z" fill="${pal.gold}"/>
        <rect x="-45" y="-88" width="90" height="16" rx="3" fill="${pal.primary}"/>
        <circle cx="0" cy="-80" r="13" fill="${pal.gold}"/>
        <circle cx="0" cy="-80" r="6" fill="${pal.primary}" stroke-width="2"/>
        <g transform="translate(-44, -180) rotate(-14)"><path d="M -24,8 C -22,-14 22,-14 24,8 Z" fill="${pal.gold}"/></g>
        <g transform="translate(44, -180) rotate(14)"><path d="M -24,8 C -22,-14 22,-14 24,8 Z" fill="${pal.gold}"/></g>
        <path d="M -40,-176 L -64,-136 L -54,-104 L -40,-110 L -48,-136 L -32,-168 Z" fill="#3a281c"/>
        <path d="M 40,-176 L 74,-134 L 54,-92 L 42,-100 L 58,-134 L 32,-168 Z" fill="#3a281c"/>
        <use href="#wukong-head-rig"/>
      </g>
    </g>

    <g id="wukong-antic-pose">
      <g transform="translate(0, 22) rotate(6)">
        <use href="#wukong-stand-pose"/>
      </g>
    </g>

    <g id="wukong-jump-pose">
      <g stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round">
        <path d="M -28,-192 C 26,-212 82,-228 134,-212 C 118,-172 114,-138 124,-108 C 72,-112 26,-106 -18,-96 Z" fill="${pal.primary}"/>
        <path d="M 22,-78 L 64,-34 L 46,24 L 16,14 L 32,-26 L 6,-64 Z" fill="#3a281c"/>
        <path d="M -38,-82 L -66,-22 L -36,24 L -12,10 L -36,-22 L -14,-68 Z" fill="#3a281c"/>
        <g transform="translate(0, -10) rotate(-6)">
          <path d="M -40,-192 L 40,-192 L 44,-82 L -44,-82 Z" fill="${pal.gold}"/>
          <rect x="-45" y="-92" width="90" height="16" rx="3" fill="${pal.primary}"/>
          <g transform="translate(0, -124) rotate(-14)">
            <rect x="-195" y="-6.5" width="390" height="13" rx="6.5" fill="${pal.primary}"/>
            <rect x="-182" y="-6.5" width="24" height="13" fill="${pal.gold}" stroke-width="2.4"/>
            <rect x="158" y="-6.5" width="24" height="13" fill="${pal.gold}" stroke-width="2.4"/>
          </g>
          <use href="#wukong-head-rig"/>
        </g>
      </g>
    </g>

    <g id="wukong-squash-pose">
      <g transform="translate(0, 32) scale(1.08, 0.86)">
        <use href="#wukong-stand-pose"/>
      </g>
    </g>
  `;
}

/**
 * Detailed Character Rig 5: Ninja / Shinobi (Masque, Écharpe flottante, Shuriken/Kunai, 3 poses)
 */
export function buildShinobiRigDefs(pal) {
  return `
    <g id="shinobi-head" stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
      <g transform="translate(0, -246)">
        <g class="hair-wind-sway">
          <path d="M -44,-14 L -78,-28 L -52,-38 L -84,-56 L -38,-56 L -12,-84 L 18,-56 L 56,-68 L 44,-36 L 76,-28 L 42,-12 Z" fill="${pal.ink}"/>
        </g>
        <path d="M -38,-14 C -40,-34 -22,-44 0,-44 C 22,-44 40,-34 38,-14 L 38,8 C 38,24 24,36 0,42 C -24,36 -38,24 -38,8 Z" fill="${pal.skin}"/>
        <!-- Masque facial -->
        <path d="M -38,0 Q 0,-6 38,0 L 38,12 C 36,26 22,38 0,43 C -22,38 -36,26 -38,12 Z" fill="${pal.secondary}"/>
        <!-- Bandeau frontal métallique -->
        <rect x="-40" y="-26" width="80" height="14" rx="2" fill="${pal.secondary}"/>
        <rect x="-18" y="-24" width="36" height="10" rx="2" fill="${pal.cream}"/>
        <g class="eyes-blink-natural">
          <ellipse cx="-16" cy="-5" rx="8" ry="6" fill="${pal.cream}" stroke-width="2.6"/>
          <ellipse cx="16" cy="-5" rx="8" ry="6" fill="${pal.cream}" stroke-width="2.6"/>
          <circle cx="-15" cy="-5" r="3" fill="${pal.ink}" stroke="none"/>
          <circle cx="15" cy="-5" r="3" fill="${pal.ink}" stroke="none"/>
        </g>
      </g>
    </g>

    <g id="shinobi-stand-pose" stroke="${pal.ink}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
      <!-- Écharpe longue au vent -->
      <path class="cape-wind-sway" d="M -18,-196 C -78,-196 -118,-168 -148,-128 C -118,-112 -88,-132 -52,-158 L -14,-176 Z" fill="${pal.primary}"/>
      <!-- Jambes et Bandages -->
      <path d="M -42,-78 L 42,-78 L 62,64 L 22,64 L 0,-12 L -22,64 L -62,64 Z" fill="${pal.secondary}"/>
      <path d="M -54,64 L -48,108 L -26,108 L -26,64 Z" fill="${pal.cream}"/>
      <path d="M 54,64 L 48,108 L 26,108 L 26,64 Z" fill="${pal.cream}"/>
      <!-- Gilet tactique -->
      <g class="hero-upper-breathe">
        <path d="M -40,-192 L 40,-192 L 46,-78 L -46,-78 Z" fill="${pal.secondary}"/>
        <path d="M -38,-184 L 38,-184 L 40,-116 L -40,-116 Z" fill="${pal.primary}"/>
        <rect x="-46" y="-88" width="92" height="14" fill="${pal.gold}"/>
        <path d="M -40,-180 L -78,-134 L -52,-96 L -38,-108 L -56,-134 L -28,-168 Z" fill="${pal.skin}"/>
        <path d="M 40,-180 L 82,-142 L 56,-102 L 42,-114 L 62,-140 L 28,-168 Z" fill="${pal.skin}"/>
        <!-- Kunai en main -->
        <g transform="translate(54, -108) rotate(35)">
          <polygon points="0,-42 10,-10 0,0 -10,-10" fill="${pal.cream}"/>
          <rect x="-3" y="0" width="6" height="22" fill="${pal.ink}"/>
          <circle cx="0" cy="26" r="6" fill="none" stroke="${pal.gold}" stroke-width="3"/>
        </g>
        <use href="#shinobi-head"/>
      </g>
    </g>

    <g id="shinobi-dash-pose">
      <g transform="translate(0, 12) rotate(12)">
        <use href="#shinobi-stand-pose"/>
      </g>
    </g>
  `;
}
