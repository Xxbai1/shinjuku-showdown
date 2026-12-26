/**
 * Character-select bust portraits (inline SVG, unified anime style).
 * Interim art until sprite sheets land — see docs/ASSET_REQUIREMENTS.md.
 */
export function portraitSvg(id) {
  if (id === 'sukuna') {
    return `<svg viewBox="0 0 220 190" role="img" aria-label="两面宿傩">
      <defs>
        <linearGradient id="sk-hair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffd9e4"/><stop offset="1" stop-color="#d97f9c"/>
        </linearGradient>
        <linearGradient id="sk-skin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffe3c4"/><stop offset="1" stop-color="#d9a276"/>
        </linearGradient>
      </defs>
      <!-- open kimono + chest -->
      <path d="M40 190 L62 128 L92 118 L110 150 L128 118 L158 128 L180 190 Z" fill="#e9e2d2"/>
      <path d="M62 128 L92 118 L110 150 L96 190 L52 190 Z" fill="#cabfa4"/>
      <path d="M92 118 L110 150 L128 118 L122 190 L98 190 Z" fill="url(#sk-skin)"/>
      <path d="M94 138 L126 162 M126 138 L94 162" stroke="#241a30" stroke-width="5" fill="none"/>
      <path d="M62 128 L96 190 M158 128 L124 190" stroke="#35304a" stroke-width="4" fill="none"/>
      <!-- neck + face -->
      <path d="M98 96 h24 v26 q-12 8 -24 0 Z" fill="#d9a276"/>
      <path d="M97 108 h26" stroke="#241a30" stroke-width="4"/>
      <path d="M76 44 Q110 30 144 44 L140 86 Q128 112 110 114 Q92 112 80 86 Z" fill="url(#sk-skin)"/>
      <!-- markings -->
      <path d="M82 52 Q110 46 138 52 M84 60 Q110 54 136 60" stroke="#241a30" stroke-width="3.4" fill="none"/>
      <path d="M84 66 L90 98 M136 66 L130 98" stroke="#241a30" stroke-width="3.2" fill="none"/>
      <!-- eyes: red + second pair -->
      <path d="M86 74 Q95 69 104 74" stroke="#241a30" stroke-width="3.4" fill="none"/>
      <path d="M116 74 Q125 69 134 74" stroke="#241a30" stroke-width="3.4" fill="none"/>
      <circle cx="95" cy="77" r="4.4" fill="#c2183a"/><circle cx="125" cy="77" r="4.4" fill="#c2183a"/>
      <circle cx="96.5" cy="75.5" r="1.4" fill="#fff"/><circle cx="126.5" cy="75.5" r="1.4" fill="#fff"/>
      <path d="M88 86 Q95 83 102 86 M118 86 Q125 83 132 86" stroke="#241a30" stroke-width="2.8" fill="none"/>
      <circle cx="95" cy="86" r="2" fill="#c2183a"/><circle cx="125" cy="86" r="2" fill="#c2183a"/>
      <!-- brows, nose, grin -->
      <path d="M84 66 L105 70 M136 66 L115 70" stroke="#8a4a5e" stroke-width="4" fill="none"/>
      <path d="M110 80 L107 92 Q110 95 114 93" stroke="#d9a276" stroke-width="2.6" fill="none"/>
      <path d="M92 101 Q110 109 128 100" stroke="#6e2436" stroke-width="3.6" fill="none"/>
      <path d="M100 104 v5 M110 105 v5 M120 103 v5" stroke="#fff" stroke-width="2.4"/>
      <!-- pink slicked hair, layered strands -->
      <path d="M70 58 L64 26 L82 38 L84 12 L98 30 L106 6 L116 28 L128 10 L134 34 L150 20 L146 50 L152 34 L148 66 L136 48 L110 42 L84 48 L72 68 Z" fill="url(#sk-hair)"/>
      <path d="M86 34 L92 18 M108 30 L112 12 M128 34 L134 18" stroke="#ffd9e4" stroke-width="3" fill="none"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 220 190" role="img" aria-label="五条悟">
    <defs>
      <linearGradient id="gj-hair" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c3cdea"/>
      </linearGradient>
      <linearGradient id="gj-skin" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ffe8cb"/><stop offset="1" stop-color="#dbac7e"/>
      </linearGradient>
      <radialGradient id="gj-eye" cx="0.4" cy="0.35" r="0.8">
        <stop offset="0" stop-color="#bfe9ff"/><stop offset="0.55" stop-color="#2f9dff"/>
        <stop offset="1" stop-color="#0b4d9e"/>
      </radialGradient>
    </defs>
    <!-- black high-collar uniform -->
    <path d="M38 190 L58 132 L88 120 L110 134 L132 120 L162 132 L182 190 Z" fill="#1b2038"/>
    <path d="M110 134 L132 120 L162 132 L182 190 L110 190 Z" fill="#0d1022"/>
    <path d="M88 120 L92 104 h36 l4 16 L110 134 Z" fill="#0d1022"/>
    <path d="M92 104 h36" stroke="#33aaff" stroke-width="2.4" opacity="0.6"/>
    <path d="M110 134 L110 190" stroke="#39406b" stroke-width="3"/>
    <path d="M66 146 L84 190 M154 146 L136 190" stroke="#0d1022" stroke-width="3" fill="none"/>
    <!-- neck + face -->
    <path d="M99 94 h22 v20 q-11 7 -22 0 Z" fill="#dbac7e"/>
    <path d="M77 42 Q110 29 143 42 L139 84 Q127 110 110 112 Q93 110 81 84 Z" fill="url(#gj-skin)"/>
    <!-- blue Six Eyes -->
    <ellipse cx="95" cy="74" rx="8" ry="6" fill="#fff"/>
    <ellipse cx="125" cy="74" rx="8" ry="6" fill="#fff"/>
    <circle cx="95" cy="74" r="4.6" fill="url(#gj-eye)"/>
    <circle cx="125" cy="74" r="4.6" fill="url(#gj-eye)"/>
    <circle cx="96.6" cy="72.4" r="1.5" fill="#fff"/>
    <circle cx="126.6" cy="72.4" r="1.5" fill="#fff"/>
    <path d="M86 69 Q95 65 104 69 M116 69 Q125 65 134 69" stroke="#1a2038" stroke-width="3.2" fill="none"/>
    <path d="M85 62 Q95 58 105 62 M115 62 Q125 58 135 62" stroke="#dfe6f5" stroke-width="3.6" fill="none"/>
    <!-- nose + calm smirk -->
    <path d="M110 78 L107 90 Q110 93 114 91" stroke="#dbac7e" stroke-width="2.6" fill="none"/>
    <path d="M98 100 Q110 105 123 99" stroke="#8a4a56" stroke-width="3.2" fill="none"/>
    <!-- tall white spikes -->
    <path d="M68 56 L58 22 L78 36 L78 6 L94 28 L102 0 L113 26 L124 2 L130 30 L148 12 L144 42 L156 26 L150 62 L136 44 L110 39 L84 44 L70 66 Z" fill="url(#gj-hair)"/>
    <path d="M84 32 L88 12 M106 28 L110 6 M128 32 L134 14" stroke="#ffffff" stroke-width="3.2" fill="none"/>
    <path d="M76 52 L82 78 L88 54 M144 52 L138 78 L132 54" fill="url(#gj-hair)"/>
  </svg>`;
}
