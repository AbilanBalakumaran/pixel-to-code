// Built-in SVG animation presets for Atelier SVG Motion

export const PRESETS = [
  {
    id: 'triptych-showcase',
    name: 'Triptyque Goku · Luffy · Wukong (Démo complète)',
    description: 'Animation SVG autonome 1920×1080 : dessin Jali (stroke-dashoffset), arches séquencées, téléportation, sauts pose-à-pose (12 principes) et boucles continues.',
    duration: 9.0,
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="100%" height="100%">
  <defs>
    <pattern id="jali-pattern" x="0" y="0" width="60" height="60" patternUnits="userSpaceOnUse">
      <rect width="60" height="60" fill="none" stroke="#b84a27" stroke-width="2"/>
      <polygon points="30,0 60,30 30,60 0,30" fill="none" stroke="#b84a27" stroke-width="2.5"/>
      <circle cx="30" cy="30" r="10" fill="none" stroke="#b84a27" stroke-width="2"/>
      <line x1="0" y1="0" x2="60" y2="60" stroke="#b84a27" stroke-width="1" stroke-dasharray="4,4"/>
      <line x1="60" y1="0" x2="0" y2="60" stroke="#b84a27" stroke-width="1" stroke-dasharray="4,4"/>
    </pattern>

    <clipPath id="arch-clip-1">
      <path d="M 170 930 L 170 430 Q 170 360 225 345 Q 210 295 265 275 Q 260 225 320 215 Q 345 170 395 150 Q 445 170 470 215 Q 530 225 525 275 Q 580 295 565 345 Q 620 360 620 430 L 620 930 Z"/>
    </clipPath>
    <clipPath id="arch-clip-2">
      <path d="M 735 930 L 735 430 Q 735 360 790 345 Q 775 295 830 275 Q 825 225 885 215 Q 910 170 960 150 Q 1010 170 1035 215 Q 1095 225 1090 275 Q 1145 295 1130 345 Q 1185 360 1185 430 L 1185 930 Z"/>
    </clipPath>
    <clipPath id="arch-clip-3">
      <path d="M 1300 930 L 1300 430 Q 1300 360 1355 345 Q 1340 295 1395 275 Q 1390 225 1450 215 Q 1475 170 1525 150 Q 1575 170 1600 215 Q 1660 225 1655 275 Q 1710 295 1695 345 Q 1750 360 1750 430 L 1750 930 Z"/>
    </clipPath>

    <clipPath id="luffy-happy-mouth-clip">
      <path d="M -32,6 Q 0,1 32,6 C 31,15 27,22 19,27 L 7,34 C 2,36 -4,36 -9,34 L -21,27 C -28,22 -31,15 -32,6 Z"/>
    </clipPath>

    <g id="mandala-halo">
      <circle cx="0" cy="0" r="175" fill="#d4a84f" stroke="#1f1c18" stroke-width="3"/>
      <circle cx="0" cy="0" r="158" fill="none" stroke="#1f1c18" stroke-width="2" stroke-dasharray="10,6"/>
      <circle cx="0" cy="0" r="138" fill="none" stroke="#e6d5b8" stroke-width="4"/>
      <circle cx="0" cy="0" r="122" fill="none" stroke="#1f1c18" stroke-width="2"/>
      <g stroke="#1f1c18" stroke-width="2.5">
        <line x1="0" y1="-175" x2="0" y2="-138"/>
        <line x1="0" y1="175" x2="0" y2="138"/>
        <line x1="-175" y1="0" x2="-138" y2="0"/>
        <line x1="175" y1="0" x2="138" y2="0"/>
        <line x1="-123.7" y1="-123.7" x2="-97.5" y2="-97.5"/>
        <line x1="123.7" y1="123.7" x2="97.5" y2="97.5"/>
        <line x1="-123.7" y1="123.7" x2="-97.5" y2="97.5"/>
        <line x1="123.7" y1="-123.7" x2="97.5" y2="-97.5"/>
        <line x1="-67" y1="-161.6" x2="-52.8" y2="-127.5"/>
        <line x1="67" y1="161.6" x2="52.8" y2="127.5"/>
        <line x1="-161.6" y1="-67" x2="-127.5" y2="-52.8"/>
        <line x1="161.6" y1="67" x2="127.5" y2="52.8"/>
        <line x1="-161.6" y1="67" x2="-127.5" y2="52.8"/>
        <line x1="161.6" y1="-67" x2="127.5" y2="-52.8"/>
        <line x1="-67" y1="161.6" x2="-52.8" y2="127.5"/>
        <line x1="67" y1="-161.6" x2="52.8" y2="-127.5"/>
      </g>
      <polygon points="0,-138 22,-110 0,-95 -22,-110" fill="#e6d5b8" stroke="#1f1c18" stroke-width="2"/>
      <polygon points="0,138 22,110 0,95 -22,110" fill="#e6d5b8" stroke="#1f1c18" stroke-width="2"/>
      <polygon points="-138,0 -110,22 -95,0 -110,-22" fill="#e6d5b8" stroke="#1f1c18" stroke-width="2"/>
      <polygon points="138,0 110,22 95,0 110,-22" fill="#e6d5b8" stroke="#1f1c18" stroke-width="2"/>
    </g>

    <path id="arch-shape" d="M 170 930 L 170 430 Q 170 360 225 345 Q 210 295 265 275 Q 260 225 320 215 Q 345 170 395 150 Q 445 170 470 215 Q 530 225 525 275 Q 580 295 565 345 Q 620 360 620 430 L 620 930 Z"/>

    <g id="goku-base-legs">
      <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <g transform="translate(-48, 104)">
          <path d="M -28,6 L -22,-34 L 22,-34 L 24,6 C 22,14 -26,14 -28,6 Z" fill="#23486a"/>
          <rect x="-22" y="-34" width="44" height="8" rx="2" fill="#d4a84f" stroke-width="2.6"/>
          <line x1="-2" y1="-26" x2="-2" y2="4" stroke="#d4a84f" stroke-width="2.4"/>
          <line x1="-18" y1="-8" x2="18" y2="-8" stroke="#a8281c" stroke-width="2.6"/>
        </g>
        <g transform="translate(50, 104)">
          <path d="M -24,6 L -22,-34 L 22,-34 L 28,6 C 26,14 -22,14 -24,6 Z" fill="#23486a"/>
          <rect x="-22" y="-34" width="44" height="8" rx="2" fill="#d4a84f" stroke-width="2.6"/>
          <line x1="2" y1="-26" x2="2" y2="4" stroke="#d4a84f" stroke-width="2.4"/>
          <line x1="-18" y1="-8" x2="18" y2="-8" stroke="#a8281c" stroke-width="2.6"/>
        </g>
        <path d="M -42,-78 L 42,-78 L 74,70 L 26,70 L 0,-18 L -24,70 L -72,70 Z" fill="#b84a27"/>
        <path d="M 28,-78 L 42,-78 L 74,70 L 54,70 Z" fill="#8f291c" stroke="none"/>
        <path d="M -42,-78 L 42,-78 L 74,70 L 26,70 L 0,-18 L -24,70 L -72,70 Z" fill="none"/>
        <g class="goku-gi-wind" fill="none" stroke-width="2.4">
          <path d="M -46,44 Q -34,52 -24,44"/>
          <path d="M 26,44 Q 36,52 48,44"/>
          <path d="M -36,10 L -26,28"/>
          <path d="M 36,10 L 26,28"/>
          <path d="M -42,-36 Q -30,-24 -22,-34"/>
          <path d="M 42,-36 Q 30,-24 22,-34"/>
          <line x1="0" y1="-60" x2="0" y2="-18"/>
        </g>
      </g>
    </g>

    <g id="goku-gi-torso">
      <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <polygon points="-28,-192 28,-192 18,-152 0,-136 -18,-152" fill="#23486a"/>
        <path d="M -38,-192 C -48,-191 -54,-183 -56,-168 L -42,-160 L -32,-176 Z" fill="#23486a"/>
        <path d="M 38,-192 C 48,-191 54,-183 56,-168 L 42,-160 L 32,-176 Z" fill="#23486a"/>
        <path d="M -42,-194 L -18,-194 L 0,-144 L 18,-194 L 42,-194 C 46,-184 46,-172 44,-158 L 48,-76 L -48,-76 L -44,-158 C -46,-172 -46,-184 -42,-194 Z" fill="#b84a27"/>
        <path d="M 30,-194 L 42,-194 C 46,-184 46,-172 44,-158 L 48,-76 L 34,-76 Z" fill="#8f291c" stroke="none"/>
        <path d="M -42,-194 L -18,-194 L 0,-144 L 18,-194 L 42,-194 C 46,-184 46,-172 44,-158 L 48,-76 L -48,-76 L -44,-158 C -46,-172 -46,-184 -42,-194 Z" fill="none"/>
        <path d="M -18,-194 L 8,-132 M 18,-194 L -12,-120" fill="none" stroke-width="2.8"/>
        <g class="goku-gi-wind" fill="none" stroke-width="2.2">
          <path d="M -36,-116 Q -20,-106 -8,-112"/>
          <path d="M 36,-116 Q 20,-106 8,-112"/>
          <path d="M -28,-96 Q -12,-90 4,-96"/>
        </g>
        <circle cx="20" cy="-136" r="10" fill="#d4a84f" stroke-width="2.4"/>
        <path d="M 16,-139 L 24,-139 M 20,-143 L 20,-129 M 16,-133 L 24,-133" fill="none" stroke-width="2"/>
        <rect x="-48" y="-84" width="96" height="16" rx="3" fill="#23486a"/>
        <g class="goku-belt-sash">
          <path class="goku-belt-tail-top" d="M 4,-74 C 34,-82 60,-70 84,-48 L 70,-38 C 50,-56 28,-64 2,-66 Z" fill="#23486a"/>
          <path class="goku-belt-tail-bot" d="M 0,-68 C 26,-46 48,-16 62,16 L 44,22 C 32,-10 14,-40 -6,-66 Z" fill="#23486a"/>
          <circle cx="2" cy="-76" r="7.5" fill="#23486a"/>
        </g>
      </g>
    </g>

    <g id="goku-neck-and-head">
      <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <path d="M -13,-214 L 13,-214 L 15,-190 C 6,-186 -6,-186 -15,-190 Z" fill="#f5be94"/>
        <path d="M -13,-214 L 13,-214 L 14,-202 C 5,-199 -5,-199 -14,-202 Z" fill="#d99568" stroke="none"/>
      </g>
      <g transform="translate(0, -246)" stroke="#1f1c18" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round">
        <path d="M -42,10 L -42,-28 C -25,-48 25,-48 42,-28 L 42,10 Z" fill="#1f1c18"/>
        <g class="goku-hair-wind">
          <g class="goku-hair-tuft-left">
            <path d="M -40,8 L -84,18 L -54,-2 C -84,-4 -116,4 -136,16 C -116,-12 -88,-26 -56,-30 C -96,-32 -134,-18 -152,-2 C -134,-38 -94,-58 -52,-60 C -88,-78 -116,-106 -124,-136 C -88,-128 -50,-106 -26,-80 L -15,-22 L -40,8 Z" fill="#1f1c18"/>
          </g>
          <g class="goku-hair-tuft-right">
            <path d="M -32,-76 C -44,-116 -44,-158 -28,-186 C 2,-160 20,-124 24,-90 C 44,-86 60,-72 66,-54 C 98,-64 134,-60 158,-48 C 132,-30 98,-22 68,-20 C 102,-20 136,-12 154,2 C 122,12 84,12 52,6 L 78,22 L 40,10 L 38,-24 L -32,-24 Z" fill="#1f1c18"/>
          </g>
        </g>
        <path d="M -42,-12 C -54,-14 -55,9 -42,11 Z" fill="#f5be94"/>
        <path d="M 42,-12 C 54,-14 55,9 42,11 Z" fill="#f5be94"/>
        <path d="M -42,-12 C -44,-34 -26,-46 0,-46 C 26,-46 44,-34 42,-12 L 42,3 C 42,20 32,32 18,38 L 7,44 C 2,46 -3,46 -8,44 L -20,38 C -34,32 -42,20 -42,3 Z" fill="#f5be94" stroke-width="4.2"/>
        <path d="M -42,-12 C -44,-34 -26,-46 0,-46 C 26,-46 44,-34 42,-12 L 42,-25 L -42,-25 Z" fill="#1f1c18" stroke="#1f1c18" stroke-width="2.6"/>
        <g class="goku-front-bangs-wind" fill="#1f1c18" stroke="#1f1c18" stroke-width="2.4">
          <polygon points="-41,-25 -29,-4 -19,-25"/>
          <polygon points="-17,-26 -5,-2 4,-26"/>
          <polygon points="6,-26 17,-4 26,-26"/>
          <polygon points="27,-25 36,-6 41,-24"/>
        </g>
        <g class="goku-eyes-blink">
          <ellipse cx="-17" cy="-1" rx="9" ry="10.5" fill="#faf5eb" stroke-width="3.2"/>
          <ellipse cx="17" cy="-1" rx="9" ry="10.5" fill="#faf5eb" stroke-width="3.2"/>
          <circle cx="-13.5" cy="-1" r="4" fill="#1f1c18" stroke="none"/>
          <circle cx="13.5" cy="-1" r="4" fill="#1f1c18" stroke="none"/>
        </g>
        <polygon points="-35,-16 -4,-7 -5,-1.5 -33,-9.5" fill="#1f1c18" stroke="#1f1c18" stroke-width="1.5" stroke-linejoin="round"/>
        <polygon points="35,-16 4,-7 5,-1.5 33,-9.5" fill="#1f1c18" stroke="#1f1c18" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M -2,-5 L -3,4 L 3,5" fill="none" stroke-width="2.8"/>
        <path d="M -13,17 Q 0,23 13,17" fill="none" stroke-width="3.2"/>
      </g>
    </g>

    <g id="goku-teleport-pose">
      <use href="#goku-base-legs"/>
      <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
        <path d="M -38,-184 C -48,-182 -54,-174 -58,-168 L -76,-206 L -40,-258 L -28,-248 L -54,-206 L -38,-166 Z" fill="#f5be94"/>
        <path d="M 38,-184 C 52,-182 59,-174 63,-160 L 68,-144 L 106,-142 L 106,-127 L 58,-128 L 41,-162 Z" fill="#f5be94"/>
      </g>
      <use href="#goku-gi-torso"/>
      <use href="#goku-neck-and-head"/>
      <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
        <rect x="-46" y="-254" width="16" height="16" rx="2" transform="rotate(-48 -38 -246)" fill="#23486a"/>
        <g transform="translate(-26, -256) rotate(-32)">
          <rect x="-8" y="-8" width="18" height="16" rx="5" fill="#f5be94"/>
          <rect x="6" y="-7" width="16" height="4.5" rx="2.2" fill="#f5be94" stroke-width="2.4"/>
          <rect x="6" y="-2.5" width="16" height="4.5" rx="2.2" fill="#f5be94" stroke-width="2.4"/>
          <rect x="4" y="2" width="9" height="4.2" rx="2" fill="#f5be94" stroke-width="2.2"/>
          <rect x="3" y="6" width="8" height="4" rx="2" fill="#f5be94" stroke-width="2.2"/>
        </g>
        <rect x="88" y="-143" width="16" height="17" rx="2" fill="#23486a"/>
        <g transform="translate(114, -134) rotate(-5.5)">
          <rect x="-6.5" y="-182" width="13" height="426" rx="6.5" fill="#a8281c" stroke="#1f1c18" stroke-width="3.4"/>
          <rect x="-6.5" y="-168" width="13" height="11" fill="#d4a84f" stroke="#1f1c18" stroke-width="2.4"/>
          <rect x="-6.5" y="220" width="13" height="11" fill="#d4a84f" stroke="#1f1c18" stroke-width="2.4"/>
          <g transform="translate(0, 0)">
            <rect x="-11" y="-11" width="22" height="22" rx="6" fill="#f5be94"/>
            <rect x="-6" y="-10" width="17" height="5" rx="2.5" fill="#f5be94" stroke-width="2.4"/>
            <rect x="-6" y="-5" width="18" height="5" rx="2.5" fill="#f5be94" stroke-width="2.4"/>
            <rect x="-6" y="0" width="17.5" height="5" rx="2.5" fill="#f5be94" stroke-width="2.4"/>
            <rect x="-6" y="5" width="16" height="5" rx="2.5" fill="#f5be94" stroke-width="2.4"/>
            <path d="M -10,-9 C -2,-11 6,-8 7,-3 C 7,1 2,2 -4,0 L -10,-2 Z" fill="#f5be94" stroke-width="2.4"/>
          </g>
        </g>
      </g>
    </g>

    <g id="goku-final-pose">
      <use href="#goku-base-legs"/>
      <g class="goku-upper-sway">
        <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -38,-184 C -52,-182 -60,-172 -66,-158 L -86,-132 L -56,-80 L -44,-88 L -67,-132 L -41,-162 Z" fill="#f5be94"/>
          <path d="M 38,-184 C 52,-182 59,-174 63,-160 L 68,-144 L 106,-142 L 106,-127 L 58,-128 L 41,-162 Z" fill="#f5be94"/>
        </g>
        <use href="#goku-gi-torso"/>
        <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <rect x="-66" y="-102" width="16" height="17" rx="2" transform="rotate(-32 -58 -94)" fill="#23486a"/>
          <g transform="translate(-44, -78) rotate(14)">
            <rect x="-11" y="-10" width="22" height="20" rx="6" fill="#f5be94"/>
            <line x1="2" y1="-5" x2="10" y2="-5" stroke-width="2.2"/>
            <line x1="2" y1="0" x2="10" y2="0" stroke-width="2.2"/>
            <line x1="2" y1="5" x2="10" y2="5" stroke-width="2.2"/>
            <path d="M -9,-8 C -2,-10 5,-7 6,-2 C 6,2 1,3 -5,1 L -9,-1 Z" fill="#f5be94" stroke-width="2.4"/>
          </g>
          <rect x="88" y="-143" width="16" height="17" rx="2" fill="#23486a"/>
        </g>
        <use href="#goku-neck-and-head"/>
      </g>
      <g transform="translate(114, -134) rotate(-5.5)" stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
        <rect x="-6.5" y="-182" width="13" height="426" rx="6.5" fill="#a8281c"/>
        <rect x="-6.5" y="-168" width="13" height="11" fill="#d4a84f" stroke-width="2.4"/>
        <rect x="-6.5" y="220" width="13" height="11" fill="#d4a84f" stroke-width="2.4"/>
        <g transform="translate(0, 0)">
          <rect x="-11" y="-11" width="22" height="22" rx="6" fill="#f5be94"/>
          <rect x="-6" y="-10" width="17" height="5" rx="2.5" fill="#f5be94" stroke-width="2.4"/>
          <rect x="-6" y="-5" width="18" height="5" rx="2.5" fill="#f5be94" stroke-width="2.4"/>
          <rect x="-6" y="0" width="17.5" height="5" rx="2.5" fill="#f5be94" stroke-width="2.4"/>
          <rect x="-6" y="5" width="16" height="5" rx="2.5" fill="#f5be94" stroke-width="2.4"/>
          <path d="M -10,-9 C -2,-11 6,-8 7,-3 C 7,1 2,2 -4,0 L -10,-2 Z" fill="#f5be94" stroke-width="2.4"/>
        </g>
      </g>
    </g>

    <g id="luffy-back-strawhat">
      <circle cx="0" cy="0" r="63" fill="#d4a84f" stroke="#1f1c18" stroke-width="3.8"/>
      <circle cx="0" cy="0" r="53" fill="none" stroke="#b58924" stroke-width="2" opacity="0.65"/>
      <g stroke="#1f1c18" stroke-width="2" opacity="0.65">
        <line x1="-58" y1="-18" x2="-49" y2="-15"/>
        <line x1="-60" y1="4" x2="-50" y2="3"/>
        <line x1="58" y1="-18" x2="49" y2="-15"/>
        <line x1="60" y1="4" x2="50" y2="3"/>
        <line x1="-32" y1="-52" x2="-26" y2="-44"/>
        <line x1="32" y1="-52" x2="26" y2="-44"/>
      </g>
    </g>

    <g id="luffy-model-sheet-head">
      <path d="M -42,-12 C -54,-14 -55,9 -42,11 Z" fill="#f5be94" stroke="#1f1c18" stroke-width="3.8" stroke-linejoin="round"/>
      <path d="M 42,-12 C 54,-14 55,9 42,11 Z" fill="#f5be94" stroke="#1f1c18" stroke-width="3.8" stroke-linejoin="round"/>
      <path d="M -42,-12 C -44,-34 -26,-46 0,-46 C 26,-46 44,-34 42,-12 L 42,3 C 42,20 32,32 18,38 L 7,44 C 2,46 -3,46 -8,44 L -20,38 C -34,32 -42,20 -42,3 Z" fill="#f5be94" stroke="#1f1c18" stroke-width="4.2" stroke-linejoin="round"/>
      <g stroke="#1f1c18" stroke-linecap="round" stroke-linejoin="round">
        <path d="M -32,-18 Q -21,-25 -10,-16" fill="none" stroke-width="2.4"/>
        <path d="M 10,-16 Q 21,-25 32,-18" fill="none" stroke-width="2.4"/>
        <path d="M -32,-6 C -25,-16 -15,-16 -8,-8" fill="none" stroke-width="4.5"/>
        <path d="M 8,-8 C 15,-16 25,-16 32,-6" fill="none" stroke-width="4.5"/>
        <path d="M -27,-3 Q -20,-5 -13,-4" fill="none" stroke-width="1.8" opacity="0.7"/>
        <path d="M 13,-4 Q 20,-5 27,-3" fill="none" stroke-width="1.8" opacity="0.7"/>
        <path d="M -2,-11 L -3,-1 L 3,0" fill="none" stroke-width="2.8"/>
        <path d="M 12,-1 Q 22,0 32,-5 M 18,-4 L 19,2 M 26,-6 L 28,0" fill="none" stroke-width="2.3"/>
      </g>
      <g class="luffy-laugh-mouth">
        <path d="M -32,6 Q 0,1 32,6 C 31,15 27,22 19,27 L 7,34 C 2,36 -4,36 -9,34 L -21,27 C -28,22 -31,15 -32,6 Z" fill="#1f1c18"/>
        <g clip-path="url(#luffy-happy-mouth-clip)">
          <path d="M -22,29 C -20,10 20,9 22,27 L 22,38 L -22,38 Z" fill="#c95b48" stroke="#1f1c18" stroke-width="2.2"/>
          <path d="M -25,24 Q 0,20 25,24 L 25,38 L -25,38 Z" fill="#faf5eb" stroke="#1f1c18" stroke-width="2.3"/>
          <path d="M -34,4 Q 0,-1 34,4 L 31,17 L 23,19 L 24,10 Q 0,9 -24,12 L -22,19 L -29,20 Z" fill="#faf5eb" stroke="#1f1c18" stroke-width="2.3"/>
        </g>
        <path d="M -32,6 Q 0,1 32,6 C 31,15 27,22 19,27 L 7,34 C 2,36 -4,36 -9,34 L -21,27 C -28,22 -31,15 -32,6 Z" fill="none" stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round"/>
      </g>
      <g fill="#1f1c18" stroke="#1f1c18" stroke-width="2.2" stroke-linejoin="round">
        <path d="M -47,-28 L -56,-11 L -45,-16 L -52,2 L -41,-5 L -40,9 L -35,-3 L -32,-26 L -34,-34 L 36,-35 L 32,-26 L 35,-3 L 40,9 L 41,-5 L 52,2 L 45,-16 L 56,-11 L 47,-28 L 57,-22 L 46,-35 L 52,-41 L 35,-47 C 12,-55 -23,-53 -47,-28 Z"/>
        <g class="luffy-bangs-wind">
          <path d="M -36,-36 L -23,-10 L -16,-35 L -6,-38 L 4,-12 L 0,-40 L 13,-40 L 22,-9 L 18,-33 L 32,-6 L 30,-28 L 41,-15 L 38,-37 Z" stroke="none"/>
          <path d="M -35,-33 L -23,-10 L -16,-35 M -6,-38 L 4,-12 L 0,-40 M 13,-40 L 22,-9 L 18,-33 M 32,-6 L 30,-28 L 41,-15" fill="none" stroke="#1f1c18" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      </g>
    </g>

    <g id="luffy-jump-air-pose">
      <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <path d="M 24,10 L 54,84 L 70,79 L 44,6 Z" fill="#f5be94"/>
        <path d="M 35,8 L 54,84 L 62,81 L 41,7 Z" fill="#d99568" stroke="none"/>
        <g transform="translate(64, 88) rotate(-18)">
          <path d="M -26,4 C -30,-6 30,-6 26,4 C 24,12 -24,12 -26,4 Z" fill="#a88b54"/>
          <path d="M -20,1 C -18,-9 18,-9 20,1 C 15,7 -15,7 -20,1 Z" fill="#f5be94"/>
          <path d="M -17,2 Q 0,-9 17,2 M 0,-5 L 0,3" fill="none" stroke="#1f1c18" stroke-width="3.6"/>
        </g>
        <path d="M -46,-14 L -32,56 L -15,52 L -26,-16 Z" fill="#f5be94"/>
        <path d="M -37,-15 L -32,56 L -23,54 L -31,-15 Z" fill="#d99568" stroke="none"/>
        <g transform="translate(-22, 60) rotate(14)">
          <path d="M -26,4 C -30,-6 30,-6 26,4 C 24,12 -24,12 -26,4 Z" fill="#a88b54"/>
          <path d="M -20,1 C -18,-9 18,-9 20,1 C 15,7 -15,7 -20,1 Z" fill="#f5be94"/>
          <path d="M -17,2 Q 0,-9 17,2 M 0,-5 L 0,3" fill="none" stroke="#1f1c18" stroke-width="3.6"/>
        </g>
        <path d="M -38,-78 L 38,-78 L 62,14 L 18,20 L 0,-24 L -16,-6 L -60,-10 Z" fill="#435d8f"/>
        <path d="M 0,-78 L 0,-24 M -34,-64 L 34,-64" fill="none" stroke="#1f1c18" stroke-width="2.5"/>
        <path d="M -65,-12 Q -70,-1 -56,0 Q -44,4 -32,0 Q -18,3 -12,-9 Q -12,-18 -23,-20 C -36,-22 -54,-20 -65,-12 Z" fill="#faf5eb"/>
        <path d="M 14,17 Q 20,29 34,26 Q 46,30 58,26 Q 72,25 67,14 C 56,6 38,4 25,6 Q 14,8 14,17 Z" fill="#faf5eb"/>
      </g>
      <g transform="translate(0, 0) rotate(-3)">
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M 35,-192 C 50,-194 61,-204 59,-224 L 46,-266 L 59,-270 L 74,-222 C 77,-196 63,-172 44,-162" fill="#f5be94"/>
          <g transform="translate(52, -268) rotate(-16)">
            <rect x="-11" y="-10" width="22" height="18" rx="6" fill="#f5be94"/>
          </g>
        </g>
        <g transform="translate(0, -258)">
          <use href="#luffy-back-strawhat"/>
        </g>
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -28,-192 L 28,-192 L 22,-154 L 0,-136 L -22,-154 Z" fill="#f5be94"/>
          <path d="M -22,-192 L 22,-192 L 16,-168 L -16,-168 Z" fill="#d99568" stroke="none"/>
          <path d="M -42,-194 L -18,-194 L 0,-152 L 18,-194 L 42,-194 L 48,-76 L -48,-76 Z" fill="#b84a27"/>
          <path d="M 30,-194 L 42,-194 L 48,-76 L 34,-76 Z" fill="#8f291c" stroke="none"/>
          <path d="M -42,-194 L -18,-194 L 0,-152 L 18,-194 L 42,-194 L 48,-76 L -48,-76 Z" fill="none"/>
          <line x1="0" y1="-152" x2="0" y2="-76" stroke="#1f1c18" stroke-width="2.6"/>
          <circle cx="0" cy="-136" r="3.6" fill="#d4a84f" stroke-width="2"/>
          <circle cx="0" cy="-112" r="3.6" fill="#d4a84f" stroke-width="2"/>
          <circle cx="0" cy="-88" r="3.6" fill="#d4a84f" stroke-width="2"/>
        </g>
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -13,-214 L 13,-214 L 15,-190 C 6,-186 -6,-186 -15,-190 Z" fill="#f5be94"/>
          <path d="M -13,-214 L 13,-214 L 14,-202 C 5,-199 -5,-199 -14,-202 Z" fill="#d99568" stroke="none"/>
          <path d="M -22,-188 Q -10,-184 -4,-182 M 22,-188 Q 10,-184 4,-182" fill="none" stroke-width="2.2"/>
        </g>
        <g transform="translate(-38, -184) rotate(42)" stroke="#1f1c18" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -4,-6 L -24,54 L -26,106 C -29,109 -30.8,114 -31.1,119 L -32.2,130.5 C -32.3,132.8 -29.1,133.0 -29.0,130.7 L -28.0,121.7 L -28.0,133.7 C -28.0,136.0 -24.7,136.2 -24.6,133.9 L -23.8,122.9 L -23.7,135.9 C -23.7,138.2 -20.4,138.4 -20.3,136.1 L -19.4,123.1 L -19.0,134.1 C -18.9,136.4 -15.6,136.6 -15.6,134.3 L -15.3,121.3 L -8.9,127.6 C -7.2,129.3 -4.9,127.1 -6.5,125.3 L -13.1,117.1 C -13.5,113.4 -14.1,109.9 -15,106.8 L -12,56 L 4,8 Z" fill="#f5be94"/>
        </g>
        <g transform="translate(0, -246)">
          <use href="#luffy-model-sheet-head"/>
        </g>
      </g>
    </g>

    <g id="luffy-jump-drop-pose">
      <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <g transform="translate(-46, 100) rotate(8)">
          <path d="M -28,5 C -32,-7 32,-7 28,5 C 26,14 -26,14 -28,5 Z" fill="#a88b54"/>
          <path d="M -22,2 C -20,-10 20,-10 22,2 C 17,8 -17,8 -22,2 Z" fill="#f5be94"/>
          <path d="M -19,3 Q 0,-10 19,3 M 0,-6 L 0,4" fill="none" stroke="#1f1c18" stroke-width="3.8"/>
        </g>
        <g transform="translate(46, 100) rotate(-8)">
          <path d="M -28,5 C -32,-7 32,-7 28,5 C 26,14 -26,14 -28,5 Z" fill="#a88b54"/>
          <path d="M -22,2 C -20,-10 20,-10 22,2 C 17,8 -17,8 -22,2 Z" fill="#f5be94"/>
          <path d="M -19,3 Q 0,-10 19,3 M 0,-6 L 0,4" fill="none" stroke="#1f1c18" stroke-width="3.8"/>
        </g>
        <path d="M -54,16 L -54,94 L -36,94 L -34,16 Z" fill="#f5be94"/>
        <path d="M -45,16 L -36,94 L -44,94 L -50,16 Z" fill="#d99568" stroke="none"/>
        <path d="M 54,16 L 54,94 L 36,94 L 34,16 Z" fill="#f5be94"/>
        <path d="M 45,16 L 54,94 L 46,94 L 38,16 Z" fill="#d99568" stroke="none"/>
        <path d="M -38,-78 L 38,-78 L 62,16 L 18,20 L 0,-22 L -18,20 L -62,16 Z" fill="#435d8f"/>
        <path d="M 0,-78 L 0,-22 M -34,-64 L 34,-64" fill="none" stroke="#1f1c18" stroke-width="2.5"/>
        <path d="M -67,14 Q -72,25 -58,26 Q -46,30 -34,26 Q -20,29 -14,17 Q -14,8 -25,6 C -38,4 -56,6 -67,14 Z" fill="#faf5eb"/>
        <path d="M 14,17 Q 20,29 34,26 Q 46,30 58,26 Q 72,25 67,14 C 56,6 38,4 25,6 Q 14,8 14,17 Z" fill="#faf5eb"/>
      </g>
      <g>
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M 35,-192 C 50,-194 61,-204 59,-224 L 46,-266 L 59,-270 L 74,-222 C 77,-196 63,-172 44,-162" fill="#f5be94"/>
          <g transform="translate(52, -268) rotate(-16)">
            <rect x="-11" y="-10" width="22" height="18" rx="6" fill="#f5be94"/>
          </g>
        </g>
        <g transform="translate(0, -258)">
          <use href="#luffy-back-strawhat"/>
        </g>
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -28,-192 L 28,-192 L 22,-154 L 0,-136 L -22,-154 Z" fill="#f5be94"/>
          <path d="M -22,-192 L 22,-192 L 16,-168 L -16,-168 Z" fill="#d99568" stroke="none"/>
          <path d="M -42,-194 L -18,-194 L 0,-152 L 18,-194 L 42,-194 L 48,-76 L -48,-76 Z" fill="#b84a27"/>
          <path d="M 30,-194 L 42,-194 L 48,-76 L 34,-76 Z" fill="#8f291c" stroke="none"/>
          <path d="M -42,-194 L -18,-194 L 0,-152 L 18,-194 L 42,-194 L 48,-76 L -48,-76 Z" fill="none"/>
          <line x1="0" y1="-152" x2="0" y2="-76" stroke="#1f1c18" stroke-width="2.6"/>
          <circle cx="0" cy="-136" r="3.6" fill="#d4a84f" stroke-width="2"/>
          <circle cx="0" cy="-112" r="3.6" fill="#d4a84f" stroke-width="2"/>
          <circle cx="0" cy="-88" r="3.6" fill="#d4a84f" stroke-width="2"/>
        </g>
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -13,-214 L 13,-214 L 15,-190 C 6,-186 -6,-186 -15,-190 Z" fill="#f5be94"/>
          <path d="M -13,-214 L 13,-214 L 14,-202 C 5,-199 -5,-199 -14,-202 Z" fill="#d99568" stroke="none"/>
          <path d="M -22,-188 Q -10,-184 -4,-182 M 22,-188 Q 10,-184 4,-182" fill="none" stroke-width="2.2"/>
        </g>
        <g transform="translate(-38, -184) rotate(22)" stroke="#1f1c18" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -4,-6 L -24,54 L -26,106 C -29,109 -30.8,114 -31.1,119 L -32.2,130.5 C -32.3,132.8 -29.1,133.0 -29.0,130.7 L -28.0,121.7 L -28.0,133.7 C -28.0,136.0 -24.7,136.2 -24.6,133.9 L -23.8,122.9 L -23.7,135.9 C -23.7,138.2 -20.4,138.4 -20.3,136.1 L -19.4,123.1 L -19.0,134.1 C -18.9,136.4 -15.6,136.6 -15.6,134.3 L -15.3,121.3 L -8.9,127.6 C -7.2,129.3 -4.9,127.1 -6.5,125.3 L -13.1,117.1 C -13.5,113.4 -14.1,109.9 -15,106.8 L -12,56 L 4,8 Z" fill="#f5be94"/>
        </g>
        <g transform="translate(0, -246)">
          <use href="#luffy-model-sheet-head"/>
        </g>
      </g>
    </g>

    <g id="luffy-land-crouch-pose">
      <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <g transform="translate(-52, 104)">
          <path d="M -28,5 C -32,-7 32,-7 28,5 C 26,14 -26,14 -28,5 Z" fill="#a88b54"/>
          <path d="M -22,2 C -20,-10 20,-10 22,2 C 17,8 -17,8 -22,2 Z" fill="#f5be94"/>
          <path d="M -19,3 Q 0,-10 19,3 M 0,-6 L 0,4" fill="none" stroke="#1f1c18" stroke-width="3.8"/>
        </g>
        <g transform="translate(52, 104)">
          <path d="M -28,5 C -32,-7 32,-7 28,5 C 26,14 -26,14 -28,5 Z" fill="#a88b54"/>
          <path d="M -22,2 C -20,-10 20,-10 22,2 C 17,8 -17,8 -22,2 Z" fill="#f5be94"/>
          <path d="M -19,3 Q 0,-10 19,3 M 0,-6 L 0,4" fill="none" stroke="#1f1c18" stroke-width="3.8"/>
        </g>
        <path d="M -68,36 L -62,98 L -44,98 L -48,36 Z" fill="#f5be94"/>
        <path d="M -59,36 L -44,98 L -52,98 L -65,36 Z" fill="#d99568" stroke="none"/>
        <path d="M 68,36 L 62,98 L 44,98 L 48,36 Z" fill="#f5be94"/>
        <path d="M 59,36 L 62,98 L 54,98 L 51,36 Z" fill="#d99568" stroke="none"/>
        <path d="M -40,-54 L 40,-54 L 78,36 L 26,38 L 0,-4 L -26,38 L -78,36 Z" fill="#435d8f"/>
        <path d="M 0,-54 L 0,-4 M -36,-40 L 36,-40" fill="none" stroke="#1f1c18" stroke-width="2.5"/>
        <path d="M -83,34 Q -88,45 -74,46 Q -62,50 -50,46 Q -36,49 -30,37 Q -30,28 -41,26 C -54,24 -72,26 -83,34 Z" fill="#faf5eb"/>
        <path d="M 30,37 Q 36,49 50,46 Q 62,50 74,46 Q 88,45 83,34 C 72,26 54,24 41,26 Q 30,28 30,37 Z" fill="#faf5eb"/>
      </g>
      <g transform="translate(0, 24) rotate(2.5)">
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M 35,-192 C 50,-194 61,-204 59,-224 L 46,-266 L 59,-270 L 74,-222 C 77,-196 63,-172 44,-162" fill="#f5be94"/>
          <g transform="translate(52, -268) rotate(-16)">
            <rect x="-11" y="-10" width="22" height="18" rx="6" fill="#f5be94"/>
          </g>
        </g>
        <g transform="translate(0, -256)">
          <use href="#luffy-back-strawhat"/>
        </g>
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -28,-192 L 28,-192 L 22,-154 L 0,-136 L -22,-154 Z" fill="#f5be94"/>
          <path d="M -22,-192 L 22,-192 L 16,-168 L -16,-168 Z" fill="#d99568" stroke="none"/>
          <path d="M -42,-194 L -18,-194 L 0,-152 L 18,-194 L 42,-194 L 48,-76 L -48,-76 Z" fill="#b84a27"/>
          <path d="M 30,-194 L 42,-194 L 48,-76 L 34,-76 Z" fill="#8f291c" stroke="none"/>
          <path d="M -42,-194 L -18,-194 L 0,-152 L 18,-194 L 42,-194 L 48,-76 L -48,-76 Z" fill="none"/>
          <line x1="0" y1="-152" x2="0" y2="-76" stroke="#1f1c18" stroke-width="2.6"/>
          <circle cx="0" cy="-136" r="3.6" fill="#d4a84f" stroke-width="2"/>
          <circle cx="0" cy="-112" r="3.6" fill="#d4a84f" stroke-width="2"/>
          <circle cx="0" cy="-88" r="3.6" fill="#d4a84f" stroke-width="2"/>
        </g>
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -13,-214 L 13,-214 L 15,-190 C 6,-186 -6,-186 -15,-190 Z" fill="#f5be94"/>
          <path d="M -13,-214 L 13,-214 L 14,-202 C 5,-199 -5,-199 -14,-202 Z" fill="#d99568" stroke="none"/>
          <path d="M -22,-188 Q -10,-184 -4,-182 M 22,-188 Q 10,-184 4,-182" fill="none" stroke-width="2.2"/>
        </g>
        <g transform="translate(-38, -184) rotate(16)" stroke="#1f1c18" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -4,-6 L -24,54 L -26,106 C -29,109 -30.8,114 -31.1,119 L -32.2,130.5 C -32.3,132.8 -29.1,133.0 -29.0,130.7 L -28.0,121.7 L -28.0,133.7 C -28.0,136.0 -24.7,136.2 -24.6,133.9 L -23.8,122.9 L -23.7,135.9 C -23.7,138.2 -20.4,138.4 -20.3,136.1 L -19.4,123.1 L -19.0,134.1 C -18.9,136.4 -15.6,136.6 -15.6,134.3 L -15.3,121.3 L -8.9,127.6 C -7.2,129.3 -4.9,127.1 -6.5,125.3 L -13.1,117.1 C -13.5,113.4 -14.1,109.9 -15,106.8 L -12,56 L 4,8 Z" fill="#f5be94"/>
        </g>
        <g transform="translate(0, -246)">
          <use href="#luffy-model-sheet-head"/>
        </g>
      </g>
    </g>

    <g id="luffy-land-recover-pose">
      <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <g transform="translate(-48, 104)">
          <path d="M -28,5 C -32,-7 32,-7 28,5 C 26,14 -26,14 -28,5 Z" fill="#a88b54"/>
          <path d="M -22,2 C -20,-10 20,-10 22,2 C 17,8 -17,8 -22,2 Z" fill="#f5be94"/>
          <path d="M -19,3 Q 0,-10 19,3 M 0,-6 L 0,4" fill="none" stroke="#1f1c18" stroke-width="3.8"/>
        </g>
        <g transform="translate(48, 104)">
          <path d="M -28,5 C -32,-7 32,-7 28,5 C 26,14 -26,14 -28,5 Z" fill="#a88b54"/>
          <path d="M -22,2 C -20,-10 20,-10 22,2 C 17,8 -17,8 -22,2 Z" fill="#f5be94"/>
          <path d="M -19,3 Q 0,-10 19,3 M 0,-6 L 0,4" fill="none" stroke="#1f1c18" stroke-width="3.8"/>
        </g>
        <path d="M -60,26 L -58,98 L -40,98 L -40,26 Z" fill="#f5be94"/>
        <path d="M -51,26 L -40,98 L -48,98 L -57,26 Z" fill="#d99568" stroke="none"/>
        <path d="M 60,26 L 58,98 L 40,98 L 40,26 Z" fill="#f5be94"/>
        <path d="M 51,26 L 58,98 L 50,98 L 43,26 Z" fill="#d99568" stroke="none"/>
        <path d="M -39,-68 L 39,-68 L 70,26 L 22,28 L 0,-14 L -22,28 L -70,26 Z" fill="#435d8f"/>
        <path d="M 0,-68 L 0,-14 M -35,-54 L 35,-54" fill="none" stroke="#1f1c18" stroke-width="2.5"/>
        <path d="M -75,24 Q -80,35 -66,36 Q -54,40 -42,36 Q -28,39 -22,27 Q -22,18 -33,16 C -46,14 -64,16 -75,24 Z" fill="#faf5eb"/>
        <path d="M 22,27 Q 28,39 42,36 Q 54,40 66,36 Q 80,35 75,24 C 64,16 46,14 33,16 Q 22,18 22,27 Z" fill="#faf5eb"/>
      </g>
      <g transform="translate(0, 10) rotate(1)">
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M 35,-192 C 50,-194 61,-204 59,-224 L 46,-266 L 59,-270 L 74,-222 C 77,-196 63,-172 44,-162" fill="#f5be94"/>
          <g transform="translate(52, -268) rotate(-16)">
            <rect x="-11" y="-10" width="22" height="18" rx="6" fill="#f5be94"/>
          </g>
        </g>
        <g transform="translate(0, -254)">
          <use href="#luffy-back-strawhat"/>
        </g>
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -28,-192 L 28,-192 L 22,-154 L 0,-136 L -22,-154 Z" fill="#f5be94"/>
          <path d="M -22,-192 L 22,-192 L 16,-168 L -16,-168 Z" fill="#d99568" stroke="none"/>
          <path d="M -42,-194 L -18,-194 L 0,-152 L 18,-194 L 42,-194 L 48,-76 L -48,-76 Z" fill="#b84a27"/>
          <path d="M 30,-194 L 42,-194 L 48,-76 L 34,-76 Z" fill="#8f291c" stroke="none"/>
          <path d="M -42,-194 L -18,-194 L 0,-152 L 18,-194 L 42,-194 L 48,-76 L -48,-76 Z" fill="none"/>
          <line x1="0" y1="-152" x2="0" y2="-76" stroke="#1f1c18" stroke-width="2.6"/>
          <circle cx="0" cy="-136" r="3.6" fill="#d4a84f" stroke-width="2"/>
          <circle cx="0" cy="-112" r="3.6" fill="#d4a84f" stroke-width="2"/>
          <circle cx="0" cy="-88" r="3.6" fill="#d4a84f" stroke-width="2"/>
        </g>
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -13,-214 L 13,-214 L 15,-190 C 6,-186 -6,-186 -15,-190 Z" fill="#f5be94"/>
          <path d="M -13,-214 L 13,-214 L 14,-202 C 5,-199 -5,-199 -14,-202 Z" fill="#d99568" stroke="none"/>
          <path d="M -22,-188 Q -10,-184 -4,-182 M 22,-188 Q 10,-184 4,-182" fill="none" stroke-width="2.2"/>
        </g>
        <g transform="translate(-38, -184) rotate(7)" stroke="#1f1c18" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -4,-6 L -24,54 L -26,106 C -29,109 -30.8,114 -31.1,119 L -32.2,130.5 C -32.3,132.8 -29.1,133.0 -29.0,130.7 L -28.0,121.7 L -28.0,133.7 C -28.0,136.0 -24.7,136.2 -24.6,133.9 L -23.8,122.9 L -23.7,135.9 C -23.7,138.2 -20.4,138.4 -20.3,136.1 L -19.4,123.1 L -19.0,134.1 C -18.9,136.4 -15.6,136.6 -15.6,134.3 L -15.3,121.3 L -8.9,127.6 C -7.2,129.3 -4.9,127.1 -6.5,125.3 L -13.1,117.1 C -13.5,113.4 -14.1,109.9 -15,106.8 L -12,56 L 4,8 Z" fill="#f5be94"/>
        </g>
        <g transform="translate(0, -246)">
          <use href="#luffy-model-sheet-head"/>
        </g>
      </g>
    </g>

    <g id="wukong-flying-cloud" stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
      <path d="M -112,72 C -144,64 -168,78 -154,90 C -142,98 -116,92 -102,88 Z" fill="#faf5eb"/>
      <path d="M 106,68 C 138,58 164,74 148,88 C 136,96 110,90 96,86 Z" fill="#faf5eb"/>
      <path d="M -86,104 C -118,108 -134,122 -114,128 C -96,132 -68,120 -52,112 Z" fill="#d4a84f"/>
      <path d="M -108,88 C -122,84 -126,68 -110,60 C -98,54 -84,60 -78,66 C -74,48 -52,44 -38,56 C -26,42 -4,44 6,58 C 18,44 40,42 52,56 C 66,44 88,48 92,66 C 98,60 112,54 124,60 C 140,68 136,84 122,88 C 128,102 108,114 88,108 C 72,118 46,118 30,108 C 14,116 -10,116 -26,108 C -42,118 -68,118 -84,108 C -104,114 -124,102 -108,88 Z" fill="#faf5eb"/>
      <path d="M -94,88 C -80,98 -58,98 -44,92 C -26,102 -2,102 14,92 C 30,102 54,102 70,92 C 84,98 104,98 116,88 C 120,98 104,109 86,104 C 70,114 46,114 30,104 C 14,112 -10,112 -26,104 C -42,114 -66,114 -82,104 C -100,109 -114,98 -94,88 Z" fill="#e6d5b8" stroke="none"/>
      <path d="M -62,78 C -52,68 -36,70 -34,80 C -32,88 -44,90 -46,82" fill="none" stroke-width="2.6"/>
      <path d="M 68,78 C 58,68 42,70 40,80 C 38,88 50,90 52,82" fill="none" stroke-width="2.6"/>
      <path d="M -12,74 C -2,66 12,68 14,78" fill="none" stroke-width="2.6"/>
    </g>

    <g id="wukong-head-unit">
      <g transform="translate(0, -246)" stroke="#1f1c18" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round">
        <g class="wukong-hair-wind">
          <path d="M -44,6 C -62,8 -74,4 -70,-4 C -66,-10 -56,-11 -52,-12 C -70,-16 -78,-26 -70,-34 C -62,-40 -52,-38 -48,-36 C -64,-46 -68,-60 -56,-66 C -48,-70 -38,-64 -34,-60 C -42,-76 -34,-90 -22,-90 C -12,-90 -6,-80 -4,-74 C -2,-92 8,-98 18,-94 C 26,-90 26,-78 24,-72 C 36,-82 50,-82 54,-70 C 58,-60 50,-50 46,-46 C 62,-52 74,-44 72,-32 C 70,-24 60,-20 54,-18 C 70,-14 78,-4 70,4 C 64,10 52,8 44,6 C 58,12 64,22 56,28 C 48,32 40,28 36,26 C 42,36 36,46 26,42 C 22,52 12,52 6,44 C 2,54 -8,54 -12,44 C -18,52 -28,50 -30,40 C -40,44 -48,34 -40,24 C -48,28 -58,28 -60,20 C -62,14 -54,8 -44,6 Z" fill="#3a281c"/>
          <path d="M -44,-42 C -32,-56 -18,-52 -14,-40 C -6,-56 8,-60 16,-44 C 26,-56 40,-50 44,-36 C 32,-28 20,-32 14,-24 C 4,-34 -8,-34 -16,-24 C -24,-32 -36,-30 -44,-42 Z" fill="#5e432c" stroke="none"/>
        </g>
        <path d="M -41,-10 C -64,-18 -68,18 -40,18 Z" fill="#f5be94"/>
        <path d="M -44,-2 C -55,-6 -57,10 -44,11" fill="none" stroke-width="2.6"/>
        <path d="M 41,-10 C 64,-18 68,18 40,18 Z" fill="#f5be94"/>
        <path d="M 44,-2 C 55,-6 57,10 44,11" fill="none" stroke-width="2.6"/>
        <path d="M -40,-12 C -42,-30 -24,-38 -10,-30 C -4,-26 4,-26 10,-30 C 24,-38 42,-30 40,-12 C 42,-2 40,6 34,12 C 38,24 26,34 10,33 C 4,32 -4,32 -10,33 C -26,34 -38,24 -34,12 C -40,6 -42,-2 -40,-12 Z" fill="#f5be94" stroke-width="3.8"/>
        <path d="M -42,-4 C -35,-3 -31,2 -33,8 C -39,10 -42,15 -39,20 C -34,20 -29,23 -28,28 C -22,28 -16,31 -13,34 C -6,32 6,32 13,34 C 16,31 22,28 28,28 C 29,23 34,20 39,20 C 42,15 39,10 33,8 C 31,2 35,-3 42,-4 C 48,6 48,18 42,26 C 44,34 36,42 26,38 C 22,46 12,48 6,40 C 2,48 -2,48 -6,40 C -12,48 -22,46 -26,38 C -36,42 -44,34 -42,26 C -48,18 -48,6 -42,-4 Z" fill="#3a281c" stroke="#1f1c18" stroke-width="3" stroke-linejoin="round"/>
        <path d="M -29,-8 C -24,-16 -8,-14 -4,-6 C -2,-3 2,-3 4,-6 C 8,-14 24,-16 29,-8 C 31,1 22,7 12,5 C 5,4 -5,4 -12,5 C -22,7 -31,1 -29,-8 Z" fill="#b84a27" opacity="0.82" stroke="none"/>
        <ellipse cx="-16" cy="-3" rx="8.5" ry="9" fill="#faf5eb" stroke-width="3"/>
        <ellipse cx="16" cy="-3" rx="8.5" ry="9" fill="#faf5eb" stroke-width="3"/>
        <circle cx="-14.5" cy="-3" r="4.5" fill="#1f1c18" stroke="none"/>
        <circle cx="14.5" cy="-3" r="4.5" fill="#1f1c18" stroke="none"/>
        <circle cx="-16" cy="-5" r="1.7" fill="#faf5eb" stroke="none"/>
        <circle cx="13" cy="-5" r="1.7" fill="#faf5eb" stroke="none"/>
        <path d="M -28,-11 L -7,-6 M 28,-11 L 7,-6" fill="none" stroke="#1f1c18" stroke-width="3.4"/>
        <path d="M -18,10 C -12,4 -4,3 0,3 C 4,3 12,4 18,10" fill="none" stroke="#1f1c18" stroke-width="2"/>
        <circle cx="-3.5" cy="8.5" r="1.4" fill="#1f1c18" stroke="none"/>
        <circle cx="3.5" cy="8.5" r="1.4" fill="#1f1c18" stroke="none"/>
        <path d="M -9,18 Q 0,23 9,18" fill="none" stroke-width="2.8"/>
        <g transform="translate(0, -32)">
          <path d="M -34,12 C -26,-5 26,-5 34,12" fill="none" stroke="#d4a84f" stroke-width="6.5"/>
          <path d="M -34,12 C -26,-5 26,-5 34,12" fill="none" stroke="#1f1c18" stroke-width="2.4"/>
          <circle cx="-10" cy="-2" r="6.5" fill="#d4a84f" stroke-width="2.8"/>
          <circle cx="-10" cy="-2" r="2.2" fill="#1f1c18" stroke="none"/>
          <circle cx="10" cy="-2" r="6.5" fill="#d4a84f" stroke-width="2.8"/>
          <circle cx="10" cy="-2" r="2.2" fill="#1f1c18" stroke="none"/>
        </g>
      </g>
    </g>

    <g id="wukong-cloud-stand-pose">
      <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
        <g transform="translate(-8, -118) rotate(44)">
          <rect x="-6.5" y="-215" width="13" height="430" rx="6.5" fill="#a8281c"/>
          <rect x="-6.5" y="-202" width="13" height="26" fill="#d4a84f" stroke-width="2.4"/>
          <rect x="-6.5" y="176" width="13" height="26" fill="#d4a84f" stroke-width="2.4"/>
        </g>
      </g>
      <g class="wukong-cape-wind" stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
        <path d="M -28,-186 C 18,-182 68,-160 124,-154 C 110,-122 118,-92 134,-68 C 84,-64 38,-72 -18,-78 Z" fill="#b84a27"/>
        <path d="M 10,-150 C 52,-142 88,-132 118,-126" fill="none" stroke="#8f291c" stroke-width="4"/>
      </g>
      <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <g transform="translate(-44, 72)">
          <path d="M -24,6 L -18,-44 L 18,-44 L 22,6 C 20,14 -22,14 -24,6 Z" fill="#d4a84f"/>
          <path d="M -18,-44 L 0,-54 L 18,-44 L 18,-34 L -18,-34 Z" fill="#d4a84f"/>
          <line x1="-18" y1="-16" x2="18" y2="-16" stroke-width="2.4"/>
        </g>
        <g transform="translate(46, 72)">
          <path d="M -22,6 L -18,-44 L 18,-44 L 24,6 C 22,14 -20,14 -22,6 Z" fill="#d4a84f"/>
          <path d="M -18,-44 L 0,-54 L 18,-44 L 18,-34 L -18,-34 Z" fill="#d4a84f"/>
          <line x1="-18" y1="-16" x2="18" y2="-16" stroke-width="2.4"/>
        </g>
        <path d="M -38,-82 L 38,-82 L 66,34 L 26,34 L 0,-22 L -26,34 L -66,34 Z" fill="#3a281c"/>
        <path d="M -42,-82 L -66,-22 L -24,-14 L -16,-78 Z" fill="#d4a84f"/>
        <path d="M 42,-82 L 66,-22 L 24,-14 L 16,-78 Z" fill="#d4a84f"/>
        <path d="M -16,-78 L 16,-78 L 20,-10 L 0,4 L -20,-10 Z" fill="#b84a27"/>
        <path d="M -10,-70 L 10,-70 L 12,-16 L 0,-6 L -12,-16 Z" fill="none" stroke="#d4a84f" stroke-width="2.4"/>
      </g>
      <g class="wukong-upper-sway">
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -40,-192 L 40,-192 L 44,-82 L -44,-82 Z" fill="#d4a84f"/>
          <path d="M -28,-182 C -14,-166 14,-166 28,-182 M -30,-148 C -14,-136 14,-136 30,-148" fill="none" stroke-width="2.6"/>
          <rect x="-45" y="-92" width="90" height="16" rx="3" fill="#b84a27"/>
          <circle cx="0" cy="-84" r="13" fill="#d4a84f"/>
          <circle cx="0" cy="-84" r="6" fill="#b84a27" stroke-width="2"/>
          <path d="M -36,-198 C -14,-186 14,-186 36,-198 L 40,-180 C 14,-168 -14,-168 -40,-180 Z" fill="#b84a27"/>
          <polygon points="-8,-178 -22,-154 -6,-150 2,-174" fill="#b84a27"/>
          <polygon points="8,-178 22,-154 6,-150 -2,-174" fill="#b84a27"/>
          <circle cx="0" cy="-176" r="7" fill="#b84a27"/>
          <g transform="translate(-44, -180) rotate(-14)">
            <path d="M -24,8 C -22,-14 22,-14 24,8 Z" fill="#d4a84f"/>
            <rect x="-24" y="4" width="48" height="6" rx="2" fill="#b84a27" stroke-width="2.4"/>
          </g>
          <g transform="translate(44, -180) rotate(14)">
            <path d="M -24,8 C -22,-14 22,-14 24,8 Z" fill="#d4a84f"/>
            <rect x="-24" y="4" width="48" height="6" rx="2" fill="#b84a27" stroke-width="2.4"/>
          </g>
        </g>
        <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -40,-176 L -64,-136 L -54,-104 L -40,-110 L -48,-136 L -32,-168 Z" fill="#3a281c"/>
          <rect x="-64" y="-128" width="18" height="22" rx="3" transform="rotate(-24 -55 -117)" fill="#d4a84f"/>
          <g transform="translate(-52, -96) rotate(44)">
            <rect x="-11" y="-11" width="22" height="22" rx="6" fill="#f5be94"/>
            <line x1="-5" y1="-10" x2="-5" y2="1" stroke-width="2.2"/>
            <line x1="0" y1="-10" x2="0" y2="1" stroke-width="2.2"/>
            <line x1="5" y1="-10" x2="5" y2="1" stroke-width="2.2"/>
          </g>
        </g>
        <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <path d="M 40,-176 L 74,-134 L 54,-92 L 42,-100 L 58,-134 L 32,-168 Z" fill="#3a281c"/>
          <rect x="48" y="-118" width="18" height="22" rx="3" transform="rotate(28 57 -107)" fill="#d4a84f"/>
          <g transform="translate(46, -88) rotate(-14)">
            <rect x="-11" y="-10" width="22" height="20" rx="6" fill="#f5be94"/>
            <line x1="-9" y1="-4" x2="-2" y2="-4" stroke-width="2.2"/>
            <line x1="-9" y1="0" x2="-2" y2="0" stroke-width="2.2"/>
            <line x1="-9" y1="4" x2="-2" y2="4" stroke-width="2.2"/>
          </g>
        </g>
        <path d="M -14,-214 L 14,-214 L 16,-190 C 6,-186 -6,-186 -16,-190 Z" fill="#3a281c" stroke="#1f1c18" stroke-width="3.6"/>
        <use href="#wukong-head-unit"/>
      </g>
    </g>

    <g id="wukong-cloud-anticipation-pose">
      <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
        <g transform="translate(6, -84) rotate(56)">
          <rect x="-6.5" y="-215" width="13" height="430" rx="6.5" fill="#a8281c"/>
          <rect x="-6.5" y="-202" width="13" height="26" fill="#d4a84f" stroke-width="2.4"/>
          <rect x="-6.5" y="176" width="13" height="26" fill="#d4a84f" stroke-width="2.4"/>
        </g>
      </g>
      <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
        <path d="M -24,-162 C 20,-154 64,-128 112,-116 C 98,-88 106,-60 120,-38 C 74,-38 30,-48 -14,-54 Z" fill="#b84a27"/>
      </g>
      <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <g transform="translate(-50, 72)">
          <path d="M -24,6 L -18,-44 L 18,-44 L 22,6 C 20,14 -22,14 -24,6 Z" fill="#d4a84f"/>
          <path d="M -18,-44 L 0,-54 L 18,-44 L 18,-34 L -18,-34 Z" fill="#d4a84f"/>
          <line x1="-18" y1="-16" x2="18" y2="-16" stroke-width="2.4"/>
        </g>
        <g transform="translate(52, 72)">
          <path d="M -22,6 L -18,-44 L 18,-44 L 24,6 C 22,14 -20,14 -22,6 Z" fill="#d4a84f"/>
          <path d="M -18,-44 L 0,-54 L 18,-44 L 18,-34 L -18,-34 Z" fill="#d4a84f"/>
          <line x1="-18" y1="-16" x2="18" y2="-16" stroke-width="2.4"/>
        </g>
        <path d="M -40,-60 L 40,-60 L 76,34 L 30,34 L 0,-6 L -30,34 L -76,34 Z" fill="#3a281c"/>
        <path d="M -44,-60 L -74,-8 L -26,0 L -16,-56 Z" fill="#d4a84f"/>
        <path d="M 44,-60 L 74,-8 L 26,0 L 16,-56 Z" fill="#d4a84f"/>
        <path d="M -16,-56 L 16,-56 L 20,6 L 0,18 L -20,6 Z" fill="#b84a27"/>
      </g>
      <g transform="translate(0, 22) rotate(7)">
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -40,-192 L 40,-192 L 44,-82 L -44,-82 Z" fill="#d4a84f"/>
          <path d="M -28,-182 C -14,-166 14,-166 28,-182 M -30,-148 C -14,-136 14,-136 30,-148" fill="none" stroke-width="2.6"/>
          <rect x="-45" y="-92" width="90" height="16" rx="3" fill="#b84a27"/>
          <circle cx="0" cy="-84" r="13" fill="#d4a84f"/>
          <circle cx="0" cy="-84" r="6" fill="#b84a27" stroke-width="2"/>
          <path d="M -36,-198 C -14,-186 14,-186 36,-198 L 40,-180 C 14,-168 -14,-168 -40,-180 Z" fill="#b84a27"/>
          <circle cx="0" cy="-176" r="7" fill="#b84a27"/>
          <g transform="translate(-44, -180) rotate(-18)">
            <path d="M -24,8 C -22,-14 22,-14 24,8 Z" fill="#d4a84f"/>
            <rect x="-24" y="4" width="48" height="6" rx="2" fill="#b84a27" stroke-width="2.4"/>
          </g>
          <g transform="translate(44, -180) rotate(18)">
            <path d="M -24,8 C -22,-14 22,-14 24,8 Z" fill="#d4a84f"/>
            <rect x="-24" y="4" width="48" height="6" rx="2" fill="#b84a27" stroke-width="2.4"/>
          </g>
        </g>
        <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -40,-176 L -64,-136 L -54,-104 L -40,-110 L -48,-136 L -32,-168 Z" fill="#3a281c"/>
          <rect x="-64" y="-128" width="18" height="22" rx="3" transform="rotate(-24 -55 -117)" fill="#d4a84f"/>
          <g transform="translate(-52, -96) rotate(44)">
            <rect x="-11" y="-11" width="22" height="22" rx="6" fill="#f5be94"/>
          </g>
        </g>
        <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <path d="M 40,-176 L 78,-140 L 62,-98 L 48,-106 L 62,-140 L 32,-168 Z" fill="#3a281c"/>
          <rect x="54" y="-124" width="18" height="22" rx="3" transform="rotate(28 63 -113)" fill="#d4a84f"/>
          <g transform="translate(52, -94) rotate(-14)">
            <rect x="-11" y="-10" width="22" height="20" rx="6" fill="#f5be94"/>
          </g>
        </g>
        <path d="M -14,-214 L 14,-214 L 16,-190 C 6,-186 -6,-186 -16,-190 Z" fill="#3a281c" stroke="#1f1c18" stroke-width="3.6"/>
        <use href="#wukong-head-unit"/>
      </g>
    </g>

    <g id="wukong-cloud-jump-pose">
      <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
        <path d="M -28,-192 C 26,-212 82,-228 134,-212 C 118,-172 114,-138 124,-108 C 72,-112 26,-106 -18,-96 Z" fill="#b84a27"/>
      </g>
      <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <path d="M 22,-78 L 64,-34 L 46,24 L 16,14 L 32,-26 L 6,-64 Z" fill="#3a281c"/>
        <g transform="translate(30, 22) rotate(18)">
          <path d="M -18,-10 L 18,-10 L 22,36 C 20,44 -20,44 -22,36 Z" fill="#d4a84f"/>
        </g>
        <path d="M -38,-82 L -66,-22 L -36,24 L -12,10 L -36,-22 L -14,-68 Z" fill="#3a281c"/>
        <g transform="translate(-24, 22) rotate(-16)">
          <path d="M -18,-10 L 18,-10 L 22,36 C 20,44 -20,44 -22,36 Z" fill="#d4a84f"/>
        </g>
        <path d="M -42,-86 L -74,-44 L -32,-34 L -18,-82 Z" fill="#d4a84f"/>
        <path d="M 42,-86 L 74,-44 L 32,-34 L 18,-82 Z" fill="#d4a84f"/>
      </g>
      <g transform="translate(0, -8) rotate(-6)">
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -40,-192 L 40,-192 L 44,-82 L -44,-82 Z" fill="#d4a84f"/>
          <path d="M -28,-182 C -14,-166 14,-166 28,-182 M -30,-148 C -14,-136 14,-136 30,-148" fill="none" stroke-width="2.6"/>
          <rect x="-45" y="-92" width="90" height="16" rx="3" fill="#b84a27"/>
          <circle cx="0" cy="-84" r="13" fill="#d4a84f"/>
          <circle cx="0" cy="-84" r="6" fill="#b84a27" stroke-width="2"/>
          <path d="M -36,-198 C -14,-186 14,-186 36,-198 L 40,-180 C 14,-168 -14,-168 -40,-180 Z" fill="#b84a27"/>
          <polygon points="16,-184 58,-196 52,-176 14,-172" fill="#b84a27"/>
          <g transform="translate(-44, -180) rotate(-20)">
            <path d="M -24,8 C -22,-14 22,-14 24,8 Z" fill="#d4a84f"/>
            <rect x="-24" y="4" width="48" height="6" rx="2" fill="#b84a27" stroke-width="2.4"/>
          </g>
          <g transform="translate(44, -180) rotate(20)">
            <path d="M -24,8 C -22,-14 22,-14 24,8 Z" fill="#d4a84f"/>
            <rect x="-24" y="4" width="48" height="6" rx="2" fill="#b84a27" stroke-width="2.4"/>
          </g>
        </g>
        <path d="M -14,-214 L 14,-214 L 16,-190 C 6,-186 -6,-186 -16,-190 Z" fill="#3a281c" stroke="#1f1c18" stroke-width="3.6"/>
        <use href="#wukong-head-unit"/>
        <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -40,-176 L -66,-142 L -36,-116 L -26,-128 L -48,-144 L -30,-168 Z" fill="#3a281c"/>
          <path d="M 40,-176 L 68,-146 L 42,-124 L 32,-136 L 50,-148 L 30,-168 Z" fill="#3a281c"/>
          <g transform="translate(0, -124) rotate(-14)">
            <rect x="-195" y="-6.5" width="390" height="13" rx="6.5" fill="#a8281c"/>
            <rect x="-182" y="-6.5" width="24" height="13" fill="#d4a84f" stroke-width="2.4"/>
            <rect x="158" y="-6.5" width="24" height="13" fill="#d4a84f" stroke-width="2.4"/>
          </g>
          <g transform="translate(-32, -116) rotate(-14)">
            <rect x="-11" y="-10" width="22" height="20" rx="6" fill="#f5be94"/>
          </g>
          <g transform="translate(36, -132) rotate(-14)">
            <rect x="-11" y="-10" width="22" height="20" rx="6" fill="#f5be94"/>
          </g>
        </g>
      </g>
    </g>

    <g id="wukong-land-squash-pose">
      <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
        <g transform="translate(-10, -76) rotate(48)">
          <rect x="-6.5" y="-220" width="13" height="445" rx="6.5" fill="#a8281c"/>
          <rect x="-6.5" y="-206" width="13" height="26" fill="#d4a84f" stroke-width="2.4"/>
          <rect x="-6.5" y="186" width="13" height="26" fill="#d4a84f" stroke-width="2.4"/>
        </g>
      </g>
      <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
        <path d="M -26,-168 C 28,-182 84,-176 144,-176 C 126,-134 132,-96 148,-66 C 92,-64 42,-74 -16,-78 Z" fill="#b84a27"/>
        <path d="M 10,-142 C 56,-138 98,-132 136,-126" fill="none" stroke="#8f291c" stroke-width="4.5"/>
      </g>
      <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <g transform="translate(-52, 104)">
          <path d="M -26,6 L -19,-46 L 19,-46 L 23,6 C 21,14 -24,14 -26,6 Z" fill="#d4a84f"/>
          <path d="M -19,-46 L 0,-56 L 19,-46 L 19,-36 L -19,-36 Z" fill="#d4a84f"/>
          <line x1="-19" y1="-16" x2="19" y2="-16" stroke-width="2.4"/>
        </g>
        <g transform="translate(54, 104)">
          <path d="M -23,6 L -19,-46 L 19,-46 L 26,6 C 24,14 -21,14 -23,6 Z" fill="#d4a84f"/>
          <path d="M -19,-46 L 0,-56 L 19,-46 L 19,-36 L -19,-36 Z" fill="#d4a84f"/>
          <line x1="-19" y1="-16" x2="19" y2="-16" stroke-width="2.4"/>
        </g>
        <path d="M -42,-58 L 42,-58 L 78,58 L 30,58 L 0,2 L -30,58 L -78,58 Z" fill="#3a281c"/>
        <path d="M -44,-58 L -76,8 L -28,16 L -16,-54 Z" fill="#d4a84f"/>
        <path d="M 44,-58 L 76,8 L 28,16 L 16,-54 Z" fill="#d4a84f"/>
        <path d="M -16,-54 L 16,-54 L 20,18 L 0,32 L -20,18 Z" fill="#b84a27"/>
      </g>
      <g transform="translate(0, 20) rotate(3)">
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -40,-192 L 40,-192 L 44,-78 L -44,-78 Z" fill="#d4a84f"/>
          <path d="M -28,-182 C -14,-166 14,-166 28,-182 M -30,-148 C -14,-136 14,-136 30,-148" fill="none" stroke-width="2.6"/>
          <rect x="-45" y="-88" width="90" height="16" rx="3" fill="#b84a27"/>
          <circle cx="0" cy="-80" r="13" fill="#d4a84f"/>
          <circle cx="0" cy="-80" r="6" fill="#b84a27" stroke-width="2"/>
          <path d="M -36,-198 C -14,-186 14,-186 36,-198 L 40,-180 C 14,-168 -14,-168 -40,-180 Z" fill="#b84a27"/>
          <polygon points="-8,-178 -22,-154 -6,-150 2,-174" fill="#b84a27"/>
          <polygon points="8,-178 22,-154 6,-150 -2,-174" fill="#b84a27"/>
          <circle cx="0" cy="-176" r="7" fill="#b84a27"/>
          <g transform="translate(-44, -180) rotate(-18)">
            <path d="M -24,8 C -22,-14 22,-14 24,8 Z" fill="#d4a84f"/>
            <rect x="-24" y="4" width="48" height="6" rx="2" fill="#b84a27" stroke-width="2.4"/>
          </g>
          <g transform="translate(44, -180) rotate(18)">
            <path d="M -24,8 C -22,-14 22,-14 24,8 Z" fill="#d4a84f"/>
            <rect x="-24" y="4" width="48" height="6" rx="2" fill="#b84a27" stroke-width="2.4"/>
          </g>
        </g>
        <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -40,-176 L -64,-136 L -54,-104 L -40,-110 L -48,-136 L -32,-168 Z" fill="#3a281c"/>
          <rect x="-64" y="-128" width="18" height="22" rx="3" transform="rotate(-24 -55 -117)" fill="#d4a84f"/>
          <g transform="translate(-52, -96) rotate(48)">
            <rect x="-11" y="-11" width="22" height="22" rx="6" fill="#f5be94"/>
          </g>
        </g>
        <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <path d="M 40,-176 L 78,-134 L 58,-92 L 46,-100 L 62,-134 L 32,-168 Z" fill="#3a281c"/>
          <rect x="52" y="-118" width="18" height="22" rx="3" transform="rotate(28 61 -107)" fill="#d4a84f"/>
          <g transform="translate(50, -88) rotate(-14)">
            <rect x="-11" y="-10" width="22" height="20" rx="6" fill="#f5be94"/>
          </g>
        </g>
        <path d="M -14,-214 L 14,-214 L 16,-190 C 6,-186 -6,-186 -16,-190 Z" fill="#3a281c" stroke="#1f1c18" stroke-width="3.6"/>
        <use href="#wukong-head-unit"/>
      </g>
    </g>

    <g id="wukong-final-cape-pose">
      <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
        <g transform="translate(-8, -94) rotate(44)">
          <rect x="-6.5" y="-220" width="13" height="445" rx="6.5" fill="#a8281c"/>
          <rect x="-6.5" y="-206" width="13" height="26" fill="#d4a84f" stroke-width="2.4"/>
          <rect x="-6.5" y="186" width="13" height="26" fill="#d4a84f" stroke-width="2.4"/>
        </g>
      </g>
      <g class="wukong-cape-wind" stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
        <path class="wukong-cape-wave" d="M -28,-186 C 24,-184 78,-154 138,-146 C 122,-110 130,-74 148,-46 C 92,-42 42,-56 -18,-68 Z" fill="#b84a27"/>
        <path class="wukong-cape-fold" d="M 8,-148 C 54,-136 96,-122 132,-114" fill="none" stroke="#8f291c" stroke-width="4.5"/>
        <path class="wukong-cape-fold" d="M 4,-114 C 48,-102 92,-88 136,-76" fill="none" stroke="#8f291c" stroke-width="3.5"/>
      </g>
      <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
        <g transform="translate(-46, 104)">
          <path d="M -26,6 L -19,-46 L 19,-46 L 23,6 C 21,14 -24,14 -26,6 Z" fill="#d4a84f"/>
          <path d="M -19,-46 L 0,-56 L 19,-46 L 19,-36 L -19,-36 Z" fill="#d4a84f"/>
          <line x1="-19" y1="-16" x2="19" y2="-16" stroke-width="2.4"/>
        </g>
        <g transform="translate(48, 104)">
          <path d="M -23,6 L -19,-46 L 19,-46 L 26,6 C 24,14 -21,14 -23,6 Z" fill="#d4a84f"/>
          <path d="M -19,-46 L 0,-56 L 19,-46 L 19,-36 L -19,-36 Z" fill="#d4a84f"/>
          <line x1="-19" y1="-16" x2="19" y2="-16" stroke-width="2.4"/>
        </g>
        <path d="M -40,-78 L 40,-78 L 68,58 L 26,58 L 0,-18 L -26,58 L -68,58 Z" fill="#3a281c"/>
        <path d="M -42,-78 L -68,-12 L -24,-4 L -16,-74 Z" fill="#d4a84f"/>
        <path d="M 42,-78 L 68,-12 L 24,-4 L 16,-74 Z" fill="#d4a84f"/>
        <path d="M -16,-74 L 16,-74 L 20,-2 L 0,14 L -20,-2 Z" fill="#b84a27"/>
        <path d="M -10,-66 L 10,-66 L 12,-8 L 0,4 L -12,-8 Z" fill="none" stroke="#d4a84f" stroke-width="2.4"/>
      </g>
      <g class="wukong-upper-sway">
        <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -40,-192 L 40,-192 L 44,-78 L -44,-78 Z" fill="#d4a84f"/>
          <path d="M -28,-182 C -14,-166 14,-166 28,-182 M -30,-148 C -14,-136 14,-136 30,-148" fill="none" stroke-width="2.6"/>
          <rect x="-45" y="-88" width="90" height="16" rx="3" fill="#b84a27"/>
          <circle cx="0" cy="-80" r="13" fill="#d4a84f"/>
          <circle cx="0" cy="-80" r="6" fill="#b84a27" stroke-width="2"/>
          <path d="M -36,-198 C -14,-186 14,-186 36,-198 L 40,-180 C 14,-168 -14,-168 -40,-180 Z" fill="#b84a27"/>
          <polygon points="-8,-178 -22,-154 -6,-150 2,-174" fill="#b84a27"/>
          <polygon points="8,-178 22,-154 6,-150 -2,-174" fill="#b84a27"/>
          <circle cx="0" cy="-176" r="7" fill="#b84a27"/>
          <g transform="translate(-44, -180) rotate(-14)">
            <path d="M -24,8 C -22,-14 22,-14 24,8 Z" fill="#d4a84f"/>
            <rect x="-24" y="4" width="48" height="6" rx="2" fill="#b84a27" stroke-width="2.4"/>
          </g>
          <g transform="translate(44, -180) rotate(14)">
            <path d="M -24,8 C -22,-14 22,-14 24,8 Z" fill="#d4a84f"/>
            <rect x="-24" y="4" width="48" height="6" rx="2" fill="#b84a27" stroke-width="2.4"/>
          </g>
        </g>
        <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <path d="M -40,-176 L -64,-136 L -54,-104 L -40,-110 L -48,-136 L -32,-168 Z" fill="#3a281c"/>
          <rect x="-64" y="-128" width="18" height="22" rx="3" transform="rotate(-24 -55 -117)" fill="#d4a84f"/>
          <g transform="translate(-52, -96) rotate(44)">
            <rect x="-11" y="-11" width="22" height="22" rx="6" fill="#f5be94"/>
            <line x1="-5" y1="-10" x2="-5" y2="1" stroke-width="2.2"/>
            <line x1="0" y1="-10" x2="0" y2="1" stroke-width="2.2"/>
            <line x1="5" y1="-10" x2="5" y2="1" stroke-width="2.2"/>
          </g>
        </g>
        <g stroke="#1f1c18" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <path d="M 40,-176 L 74,-134 L 54,-92 L 42,-100 L 58,-134 L 32,-168 Z" fill="#3a281c"/>
          <rect x="48" y="-118" width="18" height="22" rx="3" transform="rotate(28 57 -107)" fill="#d4a84f"/>
          <g transform="translate(46, -88) rotate(-14)">
            <rect x="-11" y="-10" width="22" height="20" rx="6" fill="#f5be94"/>
            <line x1="-9" y1="-4" x2="-2" y2="-4" stroke-width="2.2"/>
            <line x1="-9" y1="0" x2="-2" y2="0" stroke-width="2.2"/>
            <line x1="-9" y1="4" x2="-2" y2="4" stroke-width="2.2"/>
          </g>
        </g>
        <path d="M -14,-214 L 14,-214 L 16,-190 C 6,-186 -6,-186 -16,-190 Z" fill="#3a281c" stroke="#1f1c18" stroke-width="3.6"/>
        <use href="#wukong-head-unit"/>
      </g>
    </g>
  </defs>

  <style>
    svg {
      background-color: #e6d5b8;
      display: block;
    }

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

    @keyframes drawFrame {
      to { stroke-dashoffset: 0; }
    }
    @keyframes fadeIn {
      to { opacity: 1; }
    }

    .arch-group-1 {
      transform-origin: 395px 930px;
      transform: scale(0);
      animation: archScaleUp 0.7s cubic-bezier(0.22, 1, 0.36, 1) 1.5s forwards;
    }
    .arch-group-2 {
      transform-origin: 960px 930px;
      transform: scale(0);
      animation: archScaleUp 0.7s cubic-bezier(0.22, 1, 0.36, 1) 3.4s forwards;
    }
    .arch-group-3 {
      transform-origin: 1525px 930px;
      transform: scale(0);
      animation: archScaleUp 0.7s cubic-bezier(0.22, 1, 0.36, 1) 5.3s forwards;
    }

    @keyframes archScaleUp {
      0% { transform: scale(0); }
      80% { transform: scale(1.02); }
      100% { transform: scale(1); }
    }

    .halo-spin {
      animation: rotateHalo 28s linear infinite;
    }
    @keyframes rotateHalo {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    .goku-v-speedlines-wrap {
      opacity: 0;
      animation: gokuSpeedLinesFade 0.68s ease-out 1.88s forwards;
    }
    @keyframes gokuSpeedLinesFade {
      0%   { opacity: 0; }
      14%  { opacity: 1; }
      68%  { opacity: 0.9; }
      100% { opacity: 0; }
    }

    .goku-vline-fast {
      stroke-dasharray: 210 140 95 160;
      stroke-dashoffset: 605;
      animation: gokuVerticalStreakDown 0.24s linear 1.88s 3;
    }
    .goku-vline-med {
      stroke-dasharray: 160 190 120 140;
      stroke-dashoffset: 610;
      animation: gokuVerticalStreakDown 0.30s linear 1.92s 3;
    }
    @keyframes gokuVerticalStreakDown {
      0%   { stroke-dashoffset: 605; }
      100% { stroke-dashoffset: 0; }
    }

    .goku-teleport-ghost {
      opacity: 0;
      animation: gokuGhostPhaseShift 0.56s ease-in-out 1.90s forwards;
    }
    @keyframes gokuGhostPhaseShift {
      0%   { opacity: 0;    transform: translateY(-28px); }
      18%  { opacity: 0.55; transform: translateY(14px); }
      38%  { opacity: 0.15; transform: translateY(-10px); }
      58%  { opacity: 0.45; transform: translateY(6px); }
      82%  { opacity: 0.18; transform: translateY(0px); }
      100% { opacity: 0;    transform: translateY(0px); }
    }

    .goku-teleport-frame {
      opacity: 0;
      animation: gokuTeleportOpacityFlicker 0.56s linear 1.90s forwards;
    }
    @keyframes gokuTeleportOpacityFlicker {
      0%   { opacity: 0; }
      12%  { opacity: 0.85; }
      26%  { opacity: 0.25; }
      42%  { opacity: 0.95; }
      58%  { opacity: 0.45; }
      74%  { opacity: 1; }
      98%  { opacity: 1; }
      100% { opacity: 0; }
    }

    .goku-final-frame {
      opacity: 0;
      animation: gokuFinalSolidify 0.14s ease-out 2.44s forwards;
    }
    @keyframes gokuFinalSolidify {
      0%   { opacity: 0.35; }
      100% { opacity: 1; }
    }

    .goku-upper-sway {
      transform-origin: 0px -78px;
      animation: gokuHeroBreathing 2.4s ease-in-out 2.44s infinite;
    }
    @keyframes gokuHeroBreathing {
      0%, 100% { transform: translateY(0px); }
      50%      { transform: translateY(-2px); }
    }

    .goku-hair-wind {
      transform-origin: 0px -24px;
      animation: gokuHairBaseWind 2.6s ease-in-out infinite;
    }
    .goku-hair-tuft-left {
      transform-origin: -38px -18px;
      animation: gokuHairLeftWind 2.1s ease-in-out infinite;
    }
    .goku-hair-tuft-right {
      transform-origin: 20px -24px;
      animation: gokuHairRightWind 2.3s ease-in-out infinite;
    }
    .goku-front-bangs-wind {
      transform-origin: 0px -25px;
      animation: gokuBangsWind 1.9s ease-in-out infinite;
    }

    @keyframes gokuHairBaseWind {
      0%, 100% { transform: rotate(0deg) skewX(0deg); }
      30%      { transform: rotate(2.2deg) skewX(2.5deg); }
      65%      { transform: rotate(-1.5deg) skewX(-2deg); }
    }
    @keyframes gokuHairLeftWind {
      0%, 100% { transform: rotate(0deg) skewY(0deg); }
      35%      { transform: rotate(3.8deg) skewY(2.5deg); }
      70%      { transform: rotate(-2.2deg) skewY(-1.5deg); }
    }
    @keyframes gokuHairRightWind {
      0%, 100% { transform: rotate(0deg) skewX(0deg); }
      30%      { transform: rotate(3.4deg) skewX(3.5deg); }
      68%      { transform: rotate(-1.8deg) skewX(-2deg); }
    }
    @keyframes gokuBangsWind {
      0%, 100% { transform: skewX(0deg) rotate(0deg); }
      32%      { transform: skewX(6deg) rotate(1.8deg); }
      68%      { transform: skewX(-4deg) rotate(-1.2deg); }
    }

    .goku-belt-sash {
      transform-origin: 2px -76px;
      animation: gokuSashRootWind 2.0s ease-in-out infinite;
    }
    .goku-belt-tail-top {
      transform-origin: 2px -70px;
      animation: gokuBeltTopWave 1.65s ease-in-out infinite;
    }
    .goku-belt-tail-bot {
      transform-origin: 0px -68px;
      animation: gokuBeltBotWave 1.85s ease-in-out infinite;
    }

    @keyframes gokuSashRootWind {
      0%, 100% { transform: rotate(0deg); }
      35%      { transform: rotate(-6deg); }
      70%      { transform: rotate(5deg); }
    }
    @keyframes gokuBeltTopWave {
      0%, 100% { transform: rotate(0deg) skewY(0deg); }
      30%      { transform: rotate(-9deg) skewY(-4deg); }
      68%      { transform: rotate(7deg) skewY(3.5deg); }
    }
    @keyframes gokuBeltBotWave {
      0%, 100% { transform: rotate(0deg) skewX(0deg); }
      38%      { transform: rotate(-8deg) skewX(-5deg); }
      72%      { transform: rotate(6deg) skewX(4deg); }
    }

    .goku-gi-wind {
      transform-origin: 0px -76px;
      animation: gokuGiClothRipple 2.2s ease-in-out infinite;
    }
    @keyframes gokuGiClothRipple {
      0%, 100% { transform: skewX(0deg) translateX(0px); }
      35%      { transform: skewX(-2.2deg) translateX(-1.2px); }
      70%      { transform: skewX(1.8deg) translateX(1px); }
    }

    .goku-eyes-blink {
      transform-origin: 0px -1px;
      animation: gokuNaturalBlink 3.6s ease-in-out 2.50s infinite;
    }
    @keyframes gokuNaturalBlink {
      0%, 44%, 50%, 92%, 98%, 100% { transform: scaleY(1); }
      47%, 95%                     { transform: scaleY(0.08); }
    }

    .luffy-frame-air {
      opacity: 0;
      transform: translateY(380px);
      animation:
        luffyPose1Show 0.51s steps(1, end) 3.80s forwards,
        luffyArcAirMove 0.51s linear 3.80s forwards;
    }
    @keyframes luffyPose1Show {
      0%   { opacity: 1; }
      99%  { opacity: 1; }
      100% { opacity: 0; }
    }
    @keyframes luffyArcAirMove {
      0%   { transform: translateY(380px); }
      30%  { transform: translateY(-20px); }
      55%  { transform: translateY(-78px); }
      75%  { transform: translateY(-94px); }
      92%  { transform: translateY(-82px); }
      100% { transform: translateY(-62px); }
    }

    .luffy-frame-drop {
      opacity: 0;
      transform: translateY(-62px);
      animation:
        luffyPose2Show 0.15s steps(1, end) 4.30s forwards,
        luffyDropMove 0.15s cubic-bezier(0.55, 0, 1, 0.45) 4.30s forwards;
    }
    @keyframes luffyPose2Show {
      0%   { opacity: 1; }
      99%  { opacity: 1; }
      100% { opacity: 0; }
    }
    @keyframes luffyDropMove {
      0%   { transform: translateY(-62px); }
      100% { transform: translateY(0px); }
    }

    .luffy-frame-crouch {
      opacity: 0;
      animation: luffyPose3Show 0.15s steps(1, end) 4.44s forwards;
    }
    @keyframes luffyPose3Show {
      0%   { opacity: 1; }
      99%  { opacity: 1; }
      100% { opacity: 0; }
    }

    .luffy-frame-recover {
      opacity: 0;
      animation: luffyPose4Show 0.13s steps(1, end) 4.58s forwards;
    }
    @keyframes luffyPose4Show {
      0%   { opacity: 1; }
      99%  { opacity: 1; }
      100% { opacity: 0; }
    }

    .luffy-frame-stand {
      opacity: 0;
      animation: luffyPose5Show 0.01s steps(1, start) 4.70s forwards;
    }
    @keyframes luffyPose5Show {
      0%, 100% { opacity: 1; }
    }

    .luffy-upper-sway {
      transform-origin: 0px -78px;
      animation: upperBodyLaughBounce 1.55s ease-in-out 4.70s infinite;
    }
    .luffy-left-shoulder-laugh {
      transform-origin: -38px -188px;
      animation: leftShoulderLaugh 1.55s ease-in-out 4.76s infinite;
    }
    .luffy-head-hat-laugh {
      transform-origin: 0px -212px;
      animation: headAndHatLaughBounce 1.55s ease-in-out 4.74s infinite;
    }
    .luffy-laugh-mouth {
      transform-origin: 0px 12px;
      animation: mouthLaughPulse 1.55s ease-in-out 4.70s infinite;
    }
    .luffy-bangs-wind {
      transform-origin: 0px -36px;
      animation: bangsWindSway 2.3s ease-in-out 4.70s infinite;
    }

    @keyframes upperBodyLaughBounce {
      0%, 100% { transform: translateY(0px) rotate(0deg); }
      18%      { transform: translateY(-5px) rotate(-1.2deg); }
      36%      { transform: translateY(1px) rotate(0.4deg); }
      54%      { transform: translateY(-6px) rotate(-1.5deg); }
      72%      { transform: translateY(1px) rotate(0.5deg); }
      88%      { transform: translateY(-3px) rotate(-0.6deg); }
    }
    @keyframes leftShoulderLaugh {
      0%, 100% { transform: translateY(0px) rotate(0deg); }
      18%, 54% { transform: translateY(-4px) rotate(2.8deg); }
      36%, 72% { transform: translateY(1px) rotate(-1.4deg); }
    }
    @keyframes headAndHatLaughBounce {
      0%, 100% { transform: translateY(0px) rotate(0deg); }
      18%      { transform: translateY(-5px) rotate(-1.8deg); }
      36%      { transform: translateY(2px) rotate(0.6deg); }
      54%      { transform: translateY(-6px) rotate(-2deg); }
      72%      { transform: translateY(2px) rotate(0.6deg); }
      88%      { transform: translateY(-3px) rotate(-0.8deg); }
    }
    @keyframes mouthLaughPulse {
      0%, 100% { transform: scale(1, 1); }
      18%, 54% { transform: scale(1.03, 1.08); }
      36%, 72% { transform: scale(0.98, 0.95); }
    }
    @keyframes bangsWindSway {
      0%, 100% { transform: skewX(0deg) rotate(0deg); }
      25%      { transform: skewX(-6deg) rotate(-2deg); }
      55%      { transform: skewX(4.5deg) rotate(1.5deg); }
      80%      { transform: skewX(-3.5deg) rotate(-1deg); }
    }

    .wukong-cloud-vehicle {
      opacity: 0;
      transform: translate(110px, -420px);
      animation: wukongCloudVehicleMove 1.45s cubic-bezier(0.22, 1, 0.36, 1) 5.70s forwards;
    }
    @keyframes wukongCloudVehicleMove {
      0%   { opacity: 0; transform: translate(110px, -420px); }
      12%  { opacity: 1; }
      46%  { opacity: 1; transform: translate(0px, -55px); }
      60%  { opacity: 1; transform: translate(0px, -47px); }
      80%  { opacity: 0.7; transform: translate(-25px, -35px); }
      100% { opacity: 0; transform: translate(-70px, -20px); }
    }

    .wukong-pose-1-on-cloud {
      opacity: 0;
      transform: translate(110px, -420px);
      animation:
        wukongPose1Visibility 0.68s steps(1, end) 5.70s forwards,
        wukongPose1Trajectory 0.68s cubic-bezier(0.22, 1, 0.36, 1) 5.70s forwards;
    }
    @keyframes wukongPose1Visibility {
      0%   { opacity: 1; }
      99%  { opacity: 1; }
      100% { opacity: 0; }
    }
    @keyframes wukongPose1Trajectory {
      0%   { transform: translate(110px, -420px); }
      100% { transform: translate(0px, -55px); }
    }

    .wukong-pose-2-anticipation {
      opacity: 0;
      transform: translate(0px, -55px);
      animation:
        wukongPose2AnticShow 0.19s steps(1, end) 6.37s forwards,
        wukongPose2AnticDip 0.19s ease-in-out 6.37s forwards;
    }
    @keyframes wukongPose2AnticShow {
      0%   { opacity: 1; }
      99%  { opacity: 1; }
      100% { opacity: 0; }
    }
    @keyframes wukongPose2AnticDip {
      0%   { transform: translate(0px, -55px); }
      65%  { transform: translate(0px, -47px); }
      100% { transform: translate(0px, -52px); }
    }

    .wukong-pose-3-jump {
      opacity: 0;
      transform: translate(0px, -55px);
      animation:
        wukongPose3JumpShow 0.51s steps(1, end) 6.55s forwards,
        wukongPose3Arc 0.51s linear 6.55s forwards;
    }
    @keyframes wukongPose3JumpShow {
      0%   { opacity: 1; }
      99%  { opacity: 1; }
      100% { opacity: 0; }
    }
    @keyframes wukongPose3Arc {
      0%   { transform: translate(0px, -55px); }
      28%  { transform: translate(0px, -118px); }
      48%  { transform: translate(0px, -138px); }
      68%  { transform: translate(0px, -124px); }
      88%  { transform: translate(0px, -54px); }
      100% { transform: translate(0px, 0px); }
    }

    .wukong-pose-4-squash {
      opacity: 0;
      animation: wukongPose4SquashShow 0.16s steps(1, end) 7.05s forwards;
    }
    @keyframes wukongPose4SquashShow {
      0%   { opacity: 1; }
      99%  { opacity: 1; }
      100% { opacity: 0; }
    }

    .wukong-pose-5-final {
      opacity: 0;
      animation: wukongPose5Reveal 0.01s steps(1, start) 7.20s forwards;
    }
    @keyframes wukongPose5Reveal {
      0%, 100% { opacity: 1; }
    }

    .shockwave-ring {
      transform-origin: 1525px 922px;
      transform: scale(0);
      opacity: 0;
      animation: impactWave 0.9s ease-out 7.05s forwards;
    }
    @keyframes impactWave {
      0%   { transform: scale(0.2); opacity: 0.9; }
      100% { transform: scale(1.65); opacity: 0; }
    }

    .wukong-upper-sway {
      transform-origin: 0px -78px;
      animation: wukongHeroSway 2.2s ease-in-out infinite;
    }
    @keyframes wukongHeroSway {
      0%, 100% { transform: translateY(0px) rotate(0deg); }
      50%      { transform: translateY(-3.5px) rotate(-1.2deg); }
    }

    .wukong-cape-wind {
      transform-origin: -28px -186px;
      animation: wukongCapeBillow 1.9s ease-in-out infinite;
    }
    .wukong-cape-wave {
      transform-origin: -28px -186px;
      animation: wukongCapeRipple 1.6s ease-in-out infinite;
    }
    .wukong-cape-fold {
      transform-origin: 8px -148px;
      animation: wukongCapeFoldWave 1.6s ease-in-out infinite;
    }
    @keyframes wukongCapeBillow {
      0%, 100% { transform: rotate(0deg) skewY(0deg); }
      50%      { transform: rotate(-4.5deg) skewY(-3deg); }
    }
    @keyframes wukongCapeRipple {
      0%, 100% { transform: scaleX(1) skewX(0deg); }
      50%      { transform: scaleX(1.04) skewX(-3deg); }
    }
    @keyframes wukongCapeFoldWave {
      0%, 100% { transform: translateY(0px) rotate(0deg); }
      50%      { transform: translateY(-4px) rotate(-3deg); }
    }

    .wukong-hair-wind {
      transform-origin: 0px -22px;
      animation: wukongHairWave 2.4s ease-in-out infinite;
    }
    @keyframes wukongHairWave {
      0%, 100% { transform: skewX(0deg) rotate(0deg); }
      40%      { transform: skewX(2.5deg) rotate(1.2deg); }
      75%      { transform: skewX(-1.8deg) rotate(-0.8deg); }
    }
  </style>

  <rect width="1920" height="1080" fill="#e6d5b8"/>

  <g id="jali-border">
    <path class="jali-fill-fade" d="M 35 35 H 1885 V 1045 H 35 Z M 105 105 V 975 H 1815 V 105 Z" fill="url(#jali-pattern)" fill-rule="evenodd"/>
    <rect class="jali-draw" x="35" y="35" width="1850" height="1010" fill="none" stroke="#b84a27" stroke-width="6"/>
    <rect class="jali-draw" x="48" y="48" width="1824" height="984" fill="none" stroke="#1f1c18" stroke-width="2.5"/>
    <rect class="jali-inner-draw" x="105" y="105" width="1710" height="870" fill="none" stroke="#b84a27" stroke-width="6"/>
    <rect class="jali-inner-draw" x="115" y="115" width="1690" height="850" fill="none" stroke="#1f1c18" stroke-width="2.5"/>

    <g class="jali-fill-fade" stroke="#1f1c18" stroke-width="2.5">
      <rect x="35" y="35" width="70" height="70" fill="#e6d5b8"/>
      <polygon points="70,42 98,70 70,98 42,70" fill="#b84a27"/>
      <circle cx="70" cy="70" r="10" fill="#d4a84f"/>

      <rect x="1815" y="35" width="70" height="70" fill="#e6d5b8"/>
      <polygon points="1850,42 1878,70 1850,98 1822,70" fill="#b84a27"/>
      <circle cx="1850" cy="70" r="10" fill="#d4a84f"/>

      <rect x="35" y="975" width="70" height="70" fill="#e6d5b8"/>
      <polygon points="70,982 98,1010 70,1038 42,1010" fill="#b84a27"/>
      <circle cx="70" cy="1010" r="10" fill="#d4a84f"/>

      <rect x="1815" y="975" width="70" height="70" fill="#e6d5b8"/>
      <polygon points="1850,982 1878,1010 1850,1038 1822,1010" fill="#b84a27"/>
      <circle cx="1850" cy="1010" r="10" fill="#d4a84f"/>
    </g>
  </g>

  <g class="arch-group-1">
    <use href="#arch-shape" fill="#f2e6d0" stroke="#b84a27" stroke-width="14"/>
    <use href="#arch-shape" fill="none" stroke="#1f1c18" stroke-width="3.5"/>

    <g clip-path="url(#arch-clip-1)">
      <g transform="translate(395, 455)">
        <g class="halo-spin">
          <use href="#mandala-halo"/>
        </g>
      </g>

      <g class="goku-v-speedlines-wrap" stroke-linecap="round">
        <line class="goku-vline-fast" x1="225" y1="160" x2="225" y2="930" stroke="#1f1c18" stroke-width="3.5"/>
        <line class="goku-vline-med" x1="252" y1="160" x2="252" y2="930" stroke="#faf5eb" stroke-width="5"/>
        <line class="goku-vline-fast" x1="282" y1="160" x2="282" y2="930" stroke="#1f1c18" stroke-width="4.5"/>
        <line class="goku-vline-med" x1="315" y1="160" x2="315" y2="930" stroke="#d4a84f" stroke-width="3.5"/>
        <line class="goku-vline-fast" x1="348" y1="160" x2="348" y2="930" stroke="#faf5eb" stroke-width="6"/>
        <line class="goku-vline-med" x1="382" y1="160" x2="382" y2="930" stroke="#1f1c18" stroke-width="4"/>
        <line class="goku-vline-fast" x1="415" y1="160" x2="415" y2="930" stroke="#faf5eb" stroke-width="6"/>
        <line class="goku-vline-med" x1="448" y1="160" x2="448" y2="930" stroke="#d4a84f" stroke-width="3.5"/>
        <line class="goku-vline-fast" x1="482" y1="160" x2="482" y2="930" stroke="#1f1c18" stroke-width="4.5"/>
        <line class="goku-vline-med" x1="515" y1="160" x2="515" y2="930" stroke="#faf5eb" stroke-width="5"/>
        <line class="goku-vline-fast" x1="548" y1="160" x2="548" y2="930" stroke="#1f1c18" stroke-width="3.5"/>
        <line class="goku-vline-med" x1="572" y1="160" x2="572" y2="930" stroke="#faf5eb" stroke-width="4"/>
      </g>

      <g class="goku-teleport-ghost">
        <g transform="translate(395, 775) scale(1.34)">
          <use href="#goku-teleport-pose"/>
        </g>
      </g>

      <g class="goku-teleport-frame">
        <g transform="translate(395, 775) scale(1.34)">
          <use href="#goku-teleport-pose"/>
        </g>
      </g>

      <g class="goku-final-frame">
        <g transform="translate(395, 775) scale(1.34)">
          <use href="#goku-final-pose"/>
        </g>
      </g>
    </g>

    <rect x="155" y="925" width="480" height="22" fill="#b84a27" stroke="#1f1c18" stroke-width="3"/>
  </g>

  <g class="arch-group-2">
    <g transform="translate(565, 0)">
      <use href="#arch-shape" fill="#f2e6d0" stroke="#b84a27" stroke-width="14"/>
      <use href="#arch-shape" fill="none" stroke="#1f1c18" stroke-width="3.5"/>
    </g>

    <g clip-path="url(#arch-clip-2)">
      <g transform="translate(960, 455)">
        <g class="halo-spin">
          <use href="#mandala-halo"/>
        </g>
      </g>

      <g class="luffy-frame-air">
        <g transform="translate(960, 775) scale(1.34)">
          <use href="#luffy-jump-air-pose"/>
        </g>
      </g>

      <g class="luffy-frame-drop">
        <g transform="translate(960, 775) scale(1.34)">
          <use href="#luffy-jump-drop-pose"/>
        </g>
      </g>

      <g class="luffy-frame-crouch">
        <g transform="translate(960, 775) scale(1.34)">
          <use href="#luffy-land-crouch-pose"/>
        </g>
      </g>

      <g class="luffy-frame-recover">
        <g transform="translate(960, 775) scale(1.34)">
          <use href="#luffy-land-recover-pose"/>
        </g>
      </g>

      <g class="luffy-frame-stand">
        <g transform="translate(960, 775) scale(1.34)">
          <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
            <g transform="translate(-44, 104)">
              <path d="M -28,5 C -32,-7 32,-7 28,5 C 26,14 -26,14 -28,5 Z" fill="#a88b54"/>
              <path d="M -22,2 C -20,-10 20,-10 22,2 C 17,8 -17,8 -22,2 Z" fill="#f5be94"/>
              <path d="M -19,3 Q 0,-10 19,3 M 0,-6 L 0,4" fill="none" stroke="#1f1c18" stroke-width="3.8"/>
            </g>
            <g transform="translate(44, 104)">
              <path d="M -28,5 C -32,-7 32,-7 28,5 C 26,14 -26,14 -28,5 Z" fill="#a88b54"/>
              <path d="M -22,2 C -20,-10 20,-10 22,2 C 17,8 -17,8 -22,2 Z" fill="#f5be94"/>
              <path d="M -19,3 Q 0,-10 19,3 M 0,-6 L 0,4" fill="none" stroke="#1f1c18" stroke-width="3.8"/>
            </g>
            <path d="M -52,18 L -54,98 L -36,98 L -32,18 Z" fill="#f5be94"/>
            <path d="M -43,18 L -36,98 L -44,98 L -49,18 Z" fill="#d99568" stroke="none"/>
            <path d="M 52,18 L 54,98 L 36,98 L 32,18 Z" fill="#f5be94"/>
            <path d="M 43,18 L 54,98 L 46,98 L 37,18 Z" fill="#d99568" stroke="none"/>
            <path d="M -38,-78 L 38,-78 L 62,18 L 18,22 L 0,-22 L -18,22 L -62,18 Z" fill="#435d8f"/>
            <path d="M 0,-78 L 0,-22 M -34,-64 L 34,-64" fill="none" stroke="#1f1c18" stroke-width="2.5"/>
            <path d="M -67,16 Q -72,27 -58,28 Q -46,32 -34,28 Q -20,31 -14,19 Q -14,10 -25,8 C -38,6 -56,8 -67,16 Z" fill="#faf5eb"/>
            <path d="M 14,19 Q 20,31 34,28 Q 46,32 58,28 Q 72,27 67,16 C 56,8 38,6 25,8 Q 14,10 14,19 Z" fill="#faf5eb"/>
          </g>
          <g class="luffy-upper-sway">
            <g class="luffy-head-hat-laugh">
              <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
                <path d="M 35,-192 C 50,-194 61,-204 59,-224 L 46,-266 L 59,-270 L 74,-222 C 77,-196 63,-172 44,-162" fill="#f5be94"/>
                <g transform="translate(52, -268) rotate(-16)">
                  <rect x="-11" y="-10" width="22" height="18" rx="6" fill="#f5be94"/>
                </g>
              </g>
              <g transform="translate(0, -254)">
                <use href="#luffy-back-strawhat"/>
              </g>
            </g>
            <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
              <path d="M -28,-192 L 28,-192 L 22,-154 L 0,-136 L -22,-154 Z" fill="#f5be94"/>
              <path d="M -22,-192 L 22,-192 L 16,-168 L -16,-168 Z" fill="#d99568" stroke="none"/>
              <path d="M -42,-194 L -18,-194 L 0,-152 L 18,-194 L 42,-194 L 48,-76 L -48,-76 Z" fill="#b84a27"/>
              <path d="M 30,-194 L 42,-194 L 48,-76 L 34,-76 Z" fill="#8f291c" stroke="none"/>
              <path d="M -42,-194 L -18,-194 L 0,-152 L 18,-194 L 42,-194 L 48,-76 L -48,-76 Z" fill="none"/>
              <line x1="0" y1="-152" x2="0" y2="-76" stroke="#1f1c18" stroke-width="2.6"/>
              <circle cx="0" cy="-136" r="3.6" fill="#d4a84f" stroke-width="2"/>
              <circle cx="0" cy="-112" r="3.6" fill="#d4a84f" stroke-width="2"/>
              <circle cx="0" cy="-88" r="3.6" fill="#d4a84f" stroke-width="2"/>
            </g>
            <g stroke="#1f1c18" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
              <path d="M -13,-214 L 13,-214 L 15,-190 C 6,-186 -6,-186 -15,-190 Z" fill="#f5be94"/>
              <path d="M -13,-214 L 13,-214 L 14,-202 C 5,-199 -5,-199 -14,-202 Z" fill="#d99568" stroke="none"/>
              <path d="M -22,-188 Q -10,-184 -4,-182 M 22,-188 Q 10,-184 4,-182" fill="none" stroke-width="2.2"/>
            </g>
            <g class="luffy-left-shoulder-laugh" stroke="#1f1c18" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round">
              <path d="M -42,-190 L -62,-130 L -64,-78 C -67,-75 -68.8,-70 -69.1,-65 L -70.2,-53.5 C -70.3,-51.2 -67.1,-51.0 -67.0,-53.3 L -66.0,-62.3 L -66.0,-50.3 C -66.0,-48.0 -62.7,-47.8 -62.6,-50.1 L -61.8,-61.1 L -61.7,-48.1 C -61.7,-45.8 -58.4,-45.6 -58.3,-47.9 L -57.4,-60.9 L -57.0,-49.9 C -56.9,-47.6 -53.6,-47.4 -53.6,-49.7 L -53.3,-62.7 L -46.9,-56.4 C -45.2,-54.7 -42.9,-56.9 -44.5,-58.7 L -51.1,-66.9 C -51.5,-70.6 -52.1,-74.1 -53,-77.2 L -50,-128 L -34,-176 Z" fill="#f5be94"/>
            </g>
            <g class="luffy-head-hat-laugh">
              <g transform="translate(0, -246)">
                <use href="#luffy-model-sheet-head"/>
              </g>
            </g>
          </g>
        </g>
      </g>
    </g>

    <rect x="720" y="925" width="480" height="22" fill="#b84a27" stroke="#1f1c18" stroke-width="3"/>
  </g>

  <g class="arch-group-3">
    <g transform="translate(1130, 0)">
      <use href="#arch-shape" fill="#f2e6d0" stroke="#b84a27" stroke-width="14"/>
      <use href="#arch-shape" fill="none" stroke="#1f1c18" stroke-width="3.5"/>
    </g>

    <g clip-path="url(#arch-clip-3)">
      <g transform="translate(1525, 455)">
        <g class="halo-spin">
          <use href="#mandala-halo"/>
        </g>
      </g>

      <ellipse class="shockwave-ring" cx="1525" cy="922" rx="74" ry="14" fill="none" stroke="#b84a27" stroke-width="4"/>

      <g class="wukong-cloud-vehicle">
        <g transform="translate(1525, 775) scale(1.34)">
          <use href="#wukong-flying-cloud"/>
        </g>
      </g>

      <g class="wukong-pose-1-on-cloud">
        <g transform="translate(1525, 775) scale(1.34)">
          <use href="#wukong-cloud-stand-pose"/>
        </g>
      </g>

      <g class="wukong-pose-2-anticipation">
        <g transform="translate(1525, 775) scale(1.34)">
          <use href="#wukong-cloud-anticipation-pose"/>
        </g>
      </g>

      <g class="wukong-pose-3-jump">
        <g transform="translate(1525, 775) scale(1.34)">
          <use href="#wukong-cloud-jump-pose"/>
        </g>
      </g>

      <g class="wukong-pose-4-squash">
        <g transform="translate(1525, 775) scale(1.34)">
          <use href="#wukong-land-squash-pose"/>
        </g>
      </g>

      <g class="wukong-pose-5-final">
        <g transform="translate(1525, 775) scale(1.34)">
          <use href="#wukong-final-cape-pose"/>
        </g>
      </g>
    </g>

    <rect x="1285" y="925" width="480" height="22" fill="#b84a27" stroke="#1f1c18" stroke-width="3"/>
  </g>
</svg>`
  },
  {
    id: 'pose-to-pose-starter',
    name: 'Atelier 12 Principes : Saut Pose-à-Pose',
    description: 'Modèle pédagogique prêt à personnaliser : Anticipation, Arc parabolique, Squash & Stretch, Onde de choc et Pose finale.',
    duration: 4.5,
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="100%" height="100%">
  <defs>
    <g id="pose-idle">
      <ellipse cx="0" cy="0" rx="52" ry="52" fill="#b84a27" stroke="#1f1c18" stroke-width="5"/>
      <circle cx="-16" cy="-12" r="8" fill="#faf5eb"/>
      <circle cx="16" cy="-12" r="8" fill="#faf5eb"/>
      <circle cx="-14" cy="-12" r="3.5" fill="#1f1c18"/>
      <circle cx="18" cy="-12" r="3.5" fill="#1f1c18"/>
      <path d="M -18,12 Q 0,26 18,12" fill="none" stroke="#1f1c18" stroke-width="4" stroke-linecap="round"/>
    </g>
    <g id="pose-anticipation">
      <ellipse cx="0" cy="14" rx="68" ry="38" fill="#b84a27" stroke="#1f1c18" stroke-width="5"/>
      <path d="M -24,6 L -10,12 M 24,6 L 10,12" stroke="#1f1c18" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M -14,24 Q 0,20 14,24" fill="none" stroke="#1f1c18" stroke-width="4" stroke-linecap="round"/>
    </g>
    <g id="pose-stretch-air">
      <ellipse cx="0" cy="0" rx="38" ry="68" fill="#d4a84f" stroke="#1f1c18" stroke-width="5"/>
      <circle cx="-12" cy="-22" r="7" fill="#faf5eb"/>
      <circle cx="12" cy="-22" r="7" fill="#faf5eb"/>
      <circle cx="-12" cy="-24" r="3.5" fill="#1f1c18"/>
      <circle cx="12" cy="-24" r="3.5" fill="#1f1c18"/>
      <ellipse cx="0" cy="6" rx="10" ry="14" fill="#1f1c18"/>
    </g>
    <g id="pose-squash-land">
      <ellipse cx="0" cy="22" rx="76" ry="28" fill="#b84a27" stroke="#1f1c18" stroke-width="5"/>
      <path d="M -26,16 Q -16,24 -6,16 M 6,16 Q 16,24 26,16" fill="none" stroke="#1f1c18" stroke-width="4" stroke-linecap="round"/>
    </g>
  </defs>

  <style>
    svg { background-color: #e6d5b8; display: block; }

    .cadre-draw {
      stroke-dasharray: 5400;
      stroke-dashoffset: 5400;
      animation: drawStroke 1.4s cubic-bezier(0.25, 1, 0.5, 1) forwards;
    }
    @keyframes drawStroke {
      to { stroke-dashoffset: 0; }
    }

    .halo-bg {
      transform-origin: 960px 520px;
      animation: spinSlow 24s linear infinite;
    }
    @keyframes spinSlow {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    .seq-pose-1 {
      opacity: 0;
      animation: showPose1 0.50s steps(1, end) 0.60s forwards;
    }
    @keyframes showPose1 {
      0% { opacity: 1; }
      99% { opacity: 1; }
      100% { opacity: 0; }
    }

    .seq-pose-2 {
      opacity: 0;
      animation: showPose2 0.25s steps(1, end) 1.10s forwards;
    }
    @keyframes showPose2 {
      0% { opacity: 1; }
      99% { opacity: 1; }
      100% { opacity: 0; }
    }

    .seq-pose-3 {
      opacity: 0;
      animation:
        showPose3 0.90s steps(1, end) 1.35s forwards,
        jumpArc 0.90s linear 1.35s forwards;
    }
    @keyframes showPose3 {
      0% { opacity: 1; }
      99% { opacity: 1; }
      100% { opacity: 0; }
    }
    @keyframes jumpArc {
      0%   { transform: translate(0px, 0px); }
      30%  { transform: translate(0px, -260px); }
      50%  { transform: translate(0px, -310px); }
      72%  { transform: translate(0px, -250px); }
      100% { transform: translate(0px, 0px); }
    }

    .seq-pose-4 {
      opacity: 0;
      animation: showPose4 0.20s steps(1, end) 2.25s forwards;
    }
    @keyframes showPose4 {
      0% { opacity: 1; }
      99% { opacity: 1; }
      100% { opacity: 0; }
    }

    .seq-pose-5 {
      opacity: 0;
      animation:
        showPose5 0.01s steps(1, start) 2.45s forwards,
        idleBob 1.8s ease-in-out 2.45s infinite;
    }
    @keyframes showPose5 {
      0%, 100% { opacity: 1; }
    }
    @keyframes idleBob {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-8px); }
    }

    .impact-ring {
      transform-origin: 960px 835px;
      transform: scale(0.2);
      opacity: 0;
      animation: ringExpand 0.8s ease-out 2.25s forwards;
    }
    @keyframes ringExpand {
      0% { transform: scale(0.2); opacity: 0.9; }
      100% { transform: scale(1.8); opacity: 0; }
    }
  </style>

  <rect width="1920" height="1080" fill="#e6d5b8"/>
  <rect class="cadre-draw" x="80" y="80" width="1760" height="920" rx="24" fill="none" stroke="#b84a27" stroke-width="8"/>

  <g class="halo-bg">
    <circle cx="960" cy="520" r="210" fill="none" stroke="#d4a84f" stroke-width="6" stroke-dasharray="18 12"/>
    <circle cx="960" cy="520" r="165" fill="none" stroke="#b84a27" stroke-width="3" stroke-dasharray="8 10"/>
  </g>

  <line x1="560" y1="835" x2="1360" y2="835" stroke="#1f1c18" stroke-width="6" stroke-linecap="round"/>
  <ellipse class="impact-ring" cx="960" cy="835" rx="95" ry="18" fill="none" stroke="#b84a27" stroke-width="5"/>

  <g class="seq-pose-1" transform="translate(960, 780)">
    <use href="#pose-idle"/>
  </g>
  <g class="seq-pose-2" transform="translate(960, 780)">
    <use href="#pose-anticipation"/>
  </g>
  <g class="seq-pose-3">
    <g transform="translate(960, 780)">
      <use href="#pose-stretch-air"/>
    </g>
  </g>
  <g class="seq-pose-4" transform="translate(960, 780)">
    <use href="#pose-squash-land"/>
  </g>
  <g class="seq-pose-5">
    <g transform="translate(960, 780)">
      <use href="#pose-idle"/>
    </g>
  </g>
</svg>`
  },
  {
    id: 'blank-canvas',
    name: 'Nouvelle Scène Vierge (1920×1080)',
    description: 'Canevas vierge avec fond parchemin et palette prête à dessiner et animer.',
    duration: 5.0,
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="100%" height="100%">
  <defs>
    <g id="symbole-exemple">
      <circle cx="0" cy="0" r="70" fill="#d4a84f" stroke="#1f1c18" stroke-width="5"/>
      <polygon points="0,-45 14,-14 48,-14 20,8 30,42 0,22 -30,42 -20,8 -48,-14 -14,-14" fill="#b84a27" stroke="#1f1c18" stroke-width="3.5" stroke-linejoin="round"/>
    </g>
  </defs>
  <style>
    svg {
      background-color: #e6d5b8;
      display: block;
    }
    .hero-entree {
      transform-origin: 960px 540px;
      animation: heroPop 1.2s cubic-bezier(0.22, 1, 0.36, 1) 0.2s both;
    }
    @keyframes heroPop {
      0% { transform: scale(0.3); opacity: 0; }
      100% { transform: scale(1); opacity: 1; }
    }
  </style>
  <rect width="1920" height="1080" fill="#e6d5b8"/>
  <g class="hero-entree" transform="translate(960, 540)">
    <use href="#symbole-exemple"/>
  </g>
</svg>`
  }
];
