/**
 * Character-select bust portraits (inline SVG, unified anime style).
 * Interim art until sprite sheets land — see docs/ASSET_REQUIREMENTS.md.
 */
export function portraitSvg(id) {
  if (id === 'yuji') {
    return `<svg viewBox="0 0 220 190" role="img" aria-label="虎杖悠仁">
      <path d="M30 190 L52 124 L92 112 L110 142 L128 112 L168 124 L190 190 Z" fill="#27304f"/>
      <path d="M72 122 L110 96 L148 122 L140 142 L110 124 L80 142 Z" fill="#c23b2e"/>
      <path d="M99 92 h22 v22 q-11 7 -22 0 Z" fill="#dbac7e"/>
      <path d="M70 44 Q110 26 150 44 L146 86 Q132 116 110 118 Q88 116 74 86 Z" fill="#f4d2ae"/>
      <ellipse cx="92" cy="76" rx="9" ry="7" fill="#fff"/><ellipse cx="128" cy="76" rx="9" ry="7" fill="#fff"/>
      <circle cx="92" cy="76" r="4.6" fill="#6b3a1e"/><circle cx="128" cy="76" r="4.6" fill="#6b3a1e"/>
      <circle cx="93.6" cy="74.4" r="1.6" fill="#fff"/><circle cx="129.6" cy="74.4" r="1.6" fill="#fff"/>
      <path d="M82 66 Q92 61 102 66 M118 66 Q128 61 138 66" stroke="#8a5a34" stroke-width="4" fill="none"/>
      <path d="M110 80 L106 92 Q110 95 115 93" stroke="#dbac7e" stroke-width="2.6" fill="none"/>
      <path d="M94 104 Q110 112 126 103" stroke="#8a4a56" stroke-width="3.6" fill="none"/>
      <path d="M84 96 l10 6 M94 96 l-10 6" stroke="#c98a7a" stroke-width="2.2"/>
      <path d="M62 58 L54 26 L76 40 L80 12 L96 34 L104 6 L116 32 L128 10 L134 36 L152 20 L148 46 L160 32 L154 64 L138 46 L110 40 L82 46 L68 68 Z" fill="#f2a65a"/>
      <path d="M84 34 L88 16 M108 30 L112 10 M132 34 L138 18" stroke="#ffc98a" stroke-width="3.2" fill="none"/>
    </svg>`;
  }
  if (id === 'yuta') {
    // Dedicated portrait: droopy messy black hair (not Yuji's spikes),
    // tired dark-circled eyes, white high-collar jacket, katana gripped
    // diagonally, smaller Rika silhouette behind his shoulder.
    return `<svg viewBox="0 0 220 190" role="img" aria-label="乙骨忧太">
      <defs>
        <linearGradient id="yt-jacket" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c3d0dd"/>
        </linearGradient>
        <linearGradient id="yt-skin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffe8cb"/><stop offset="1" stop-color="#dfb48c"/>
        </linearGradient>
        <radialGradient id="yt-aura" cx="0.5" cy="0.45" r="0.65">
          <stop offset="0" stop-color="#7a2bff" stop-opacity="0.5"/>
          <stop offset="1" stop-color="#7a2bff" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="96" rx="104" ry="92" fill="url(#yt-aura)"/>
      <!-- Rika behind the left shoulder: elongated mask head, no eyes,
           vertical seam, wild white hair, purple aura (kept small) -->
      <g opacity="0.96">
        <path d="M14 118 Q10 78 30 62 L52 58 Q66 76 62 118 L52 146 L24 146 Z" fill="#14101e"/>
        <ellipse cx="38" cy="52" rx="17" ry="27" fill="#f0ede6"/>
        <ellipse cx="44" cy="56" rx="9" ry="21" fill="#d8d3c8"/>
        <path d="M38 27 L38 78" stroke="#8f8a80" stroke-width="2.2"/>
        <path d="M26 30 Q12 34 10 58 M32 26 Q22 16 14 22 Q24 28 27 40 M44 26 Q54 16 62 22 Q52 28 49 40 M50 30 Q64 34 66 58 M22 44 Q12 58 14 78 M54 44 Q64 58 62 78" stroke="#e9e6df" stroke-width="6" fill="none" stroke-linecap="round"/>
        <path d="M18 108 Q6 128 12 146 M58 106 Q70 126 64 144" stroke="#e9e6df" stroke-width="7" fill="none" stroke-linecap="round"/>
        <path d="M8 146 l4 12 M16 148 l2 12 M60 146 l-3 12 M68 144 l-5 11" stroke="#f4f1ea" stroke-width="3.4" stroke-linecap="round"/>
      </g>
      <!-- white high-collar jacket -->
      <path d="M48 190 L66 128 L94 116 L116 142 L138 116 L166 128 L182 190 Z" fill="url(#yt-jacket)"/>
      <path d="M116 142 L138 116 L166 128 L182 190 L122 190 Z" fill="#aebfd0" opacity="0.55"/>
      <path d="M92 118 L96 100 h38 l4 18 L116 142 Z" fill="#ffffff"/>
      <path d="M96 100 h38" stroke="#9fe0ff" stroke-width="2.6"/>
      <path d="M114 118 L118 190" stroke="#7e93a8" stroke-width="3"/>
      <rect x="111" y="122" width="6" height="10" fill="#c9a24d"/>
      <path d="M72 140 L88 190 M160 140 L146 190" stroke="#c9d2dc" stroke-width="3" fill="none"/>
      <!-- neck + narrower face -->
      <path d="M104 90 h22 v20 q-11 7 -22 0 Z" fill="#dfb48c"/>
      <path d="M82 40 Q115 26 148 40 L143 82 Q132 112 115 115 Q98 112 87 82 Z" fill="url(#yt-skin)"/>
      <!-- tired eyes with dark circles -->
      <ellipse cx="101" cy="72" rx="8.4" ry="6.2" fill="#fff"/>
      <ellipse cx="130" cy="72" rx="8.4" ry="6.2" fill="#fff"/>
      <circle cx="101" cy="72" r="4.3" fill="#2a3a44"/>
      <circle cx="130" cy="72" r="4.3" fill="#2a3a44"/>
      <circle cx="102.6" cy="70.4" r="1.5" fill="#fff"/>
      <circle cx="131.6" cy="70.4" r="1.5" fill="#fff"/>
      <path d="M92 80 Q101 85 110 80 M121 80 Q130 85 139 80" stroke="#8a7a72" stroke-width="2.6" fill="none" opacity="0.8"/>
      <path d="M91 62 Q101 57 111 62 M120 62 Q130 57 140 62" stroke="#1e2a33" stroke-width="3.8" fill="none"/>
      <path d="M115 76 L111 88 Q115 91 120 89" stroke="#dfb48c" stroke-width="2.4" fill="none"/>
      <path d="M103 100 Q115 104 128 99" stroke="#8a4a56" stroke-width="3.2" fill="none"/>
      <!-- droopy messy black hair falling over forehead and ears -->
      <path d="M76 66 Q70 30 92 16 Q115 4 140 15 Q158 27 154 64 L146 44 L140 70 L132 42 L124 66 L116 40 L107 64 L99 41 L91 66 L84 43 Z" fill="#1e2a33"/>
      <path d="M76 66 L82 96 L90 68 M154 64 L148 94 L141 66" fill="#1e2a33"/>
      <path d="M90 26 Q98 14 110 12 M122 14 Q134 16 142 26 M84 44 L88 62 M146 42 L143 60" stroke="#3a4a56" stroke-width="3" fill="none"/>
      <!-- katana gripped diagonally: wrapped handle, gold tsuba, bright edge -->
      <path d="M138 190 L204 84" stroke="#eaf6ff" stroke-width="7" stroke-linecap="round"/>
      <path d="M140 188 L203 88" stroke="#8fc8ee" stroke-width="2.2" stroke-linecap="round"/>
      <ellipse cx="141" cy="183" rx="10" ry="6" fill="#c9a24d" transform="rotate(-58 141 183)"/>
      <path d="M141 183 L128 205" stroke="#24304a" stroke-width="8" stroke-linecap="round"/>
      <path d="M136 192 l7 4 M132 199 l7 4" stroke="#9fd4ff" stroke-width="2"/>
      <ellipse cx="146" cy="176" rx="10" ry="8" fill="#f6d8b8"/>
      <path d="M140 170 q7 3 12 1 M139 177 q7 3 13 1" stroke="#dfb48c" stroke-width="2.2" fill="none"/>
    </svg>`;
  }
  if (id === 'jogo') {
    // Dedicated portrait: volcano-cone head with a glowing crater and
    // drifting smoke, one huge central eye, black-toothed grin, cork
    // ear plugs, spotted skin, cream robe — never the generic template.
    return `<svg viewBox="0 0 220 190" role="img" aria-label="漏瑚">
      <defs>
        <linearGradient id="jg-rock" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#6e4a33"/><stop offset="1" stop-color="#3a2418"/>
        </linearGradient>
        <linearGradient id="jg-skin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#f0d0a8"/><stop offset="1" stop-color="#c99a68"/>
        </linearGradient>
        <radialGradient id="jg-aura" cx="0.5" cy="0.42" r="0.68">
          <stop offset="0" stop-color="#ff6a1f" stop-opacity="0.55"/>
          <stop offset="1" stop-color="#ff6a1f" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="jg-lava" cx="0.5" cy="0.5" r="0.55">
          <stop offset="0" stop-color="#ffe45e"/><stop offset="0.55" stop-color="#ff8a2a"/>
          <stop offset="1" stop-color="#c93a08"/>
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="94" rx="106" ry="94" fill="url(#jg-aura)"/>
      <!-- smoke puffs drifting from the crater -->
      <g fill="#4a4250" opacity="0.55">
        <circle cx="96" cy="14" r="9"/><circle cx="112" cy="8" r="12"/>
        <circle cx="128" cy="15" r="8"/><circle cx="104" cy="22" r="7"/>
      </g>
      <g fill="#ff9a3c">
        <circle cx="88" cy="26" r="2.4"/><circle cx="134" cy="24" r="2"/>
        <circle cx="118" cy="30" r="1.8"/><circle cx="98" cy="34" r="1.6"/>
      </g>
      <!-- stocky shoulders, cream robe with spots, rope belt -->
      <path d="M22 190 L40 132 L82 118 L110 140 L138 118 L180 132 L198 190 Z" fill="#e6dcc4"/>
      <path d="M138 118 L180 132 L198 190 L128 190 Z" fill="#c9b995" opacity="0.7"/>
      <path d="M82 118 L110 140 L138 118 L130 190 L90 190 Z" fill="url(#jg-skin)"/>
      <path d="M40 132 L82 118 L92 190 L34 190 Z" fill="#d8cba9"/>
      <g fill="#8a6a48" opacity="0.75">
        <circle cx="58" cy="150" r="5"/><circle cx="70" cy="172" r="4"/>
        <circle cx="160" cy="148" r="5"/><circle cx="150" cy="174" r="4"/>
        <circle cx="104" cy="158" r="3.4"/><circle cx="118" cy="176" r="3"/>
      </g>
      <path d="M84 118 L110 140 L136 118" stroke="#7a4a26" stroke-width="5" fill="none"/>
      <path d="M30 190 L190 190 L186 176 L34 176 Z" fill="#7a4a26"/>
      <path d="M34 183 L186 183" stroke="#a8733f" stroke-width="3" stroke-dasharray="7 5"/>
      <!-- thick neck with lava cracks -->
      <path d="M92 104 h36 v24 q-18 9 -36 0 Z" fill="#c99a68"/>
      <path d="M100 112 l6 8 l-4 7 M120 110 l-5 9 l5 6" stroke="#ff7a1f" stroke-width="2.6" fill="none"/>
      <!-- broad spotted face -->
      <path d="M62 58 Q110 42 158 58 L152 102 Q138 130 110 132 Q82 130 68 102 Z" fill="url(#jg-skin)"/>
      <path d="M62 58 Q80 50 92 54 L88 128 Q74 120 68 102 Z" fill="#c99a68" opacity="0.55"/>
      <g fill="#a8733f" opacity="0.8">
        <circle cx="76" cy="92" r="3.6"/><circle cx="84" cy="108" r="2.8"/>
        <circle cx="146" cy="90" r="3.4"/><circle cx="138" cy="110" r="2.6"/>
        <circle cx="72" cy="76" r="2.4"/><circle cx="150" cy="74" r="2.4"/>
      </g>
      <!-- cork ear plugs -->
      <g>
        <ellipse cx="60" cy="86" rx="8" ry="13" fill="#c99a68"/>
        <ellipse cx="160" cy="86" rx="8" ry="13" fill="#c99a68"/>
        <rect x="50" y="78" width="13" height="15" rx="3" fill="#3a3f4a"/>
        <rect x="157" y="78" width="13" height="15" rx="3" fill="#3a3f4a"/>
        <path d="M53 82 h7 M53 87 h7 M160 82 h7 M160 87 h7" stroke="#6a7284" stroke-width="2"/>
      </g>
      <!-- ONE huge central eye, angry brow ridge -->
      <path d="M78 66 Q110 54 142 66 L138 76 Q110 66 82 76 Z" fill="#8a5a34"/>
      <ellipse cx="110" cy="84" rx="21" ry="16" fill="#fff6e8"/>
      <circle cx="110" cy="85" r="10.5" fill="#7a2b08"/>
      <circle cx="110" cy="85" r="7" fill="#ff7a1f"/>
      <circle cx="110" cy="85" r="3.2" fill="#1a0d04"/>
      <circle cx="114" cy="80" r="2.6" fill="#ffffff"/>
      <path d="M88 76 Q110 66 132 76" stroke="#3a2418" stroke-width="4.5" fill="none"/>
      <path d="M92 96 Q110 102 128 96" stroke="#c99a68" stroke-width="3" fill="none"/>
      <!-- wide black-toothed grin -->
      <path d="M76 112 Q110 128 144 111 Q140 126 110 130 Q80 126 76 112 Z" fill="#2a1408"/>
      <g fill="#17171c">
        <path d="M84 115 l5 9 l5 -8 Z"/><path d="M98 119 l5 9 l5 -9 Z"/>
        <path d="M112 119 l5 9 l5 -9 Z"/><path d="M126 116 l5 8 l5 -9 Z"/>
      </g>
      <path d="M76 112 Q110 128 144 111" stroke="#6e3a1e" stroke-width="3.4" fill="none"/>
      <!-- volcano cone head: rock strata, lava seams, crater -->
      <path d="M58 62 L82 22 L138 22 L162 62 Q110 46 58 62 Z" fill="url(#jg-rock)"/>
      <path d="M58 62 L82 22 L100 22 L92 54 Q74 56 58 62 Z" fill="#54382a"/>
      <path d="M70 48 Q110 38 150 48 M78 36 Q110 28 142 36" stroke="#2e1c12" stroke-width="3.4" fill="none" opacity="0.8"/>
      <path d="M96 24 l4 14 l-6 12 M124 24 l-3 13 l7 11 M110 26 l0 12" stroke="#ff7a1f" stroke-width="3" fill="none"/>
      <ellipse cx="110" cy="22" rx="29" ry="8.5" fill="#2e1c12"/>
      <ellipse cx="110" cy="21" rx="24" ry="6.5" fill="url(#jg-lava)"/>
      <ellipse cx="102" cy="20" rx="8" ry="2.6" fill="#fff3b0"/>
      <path d="M88 26 q-2 10 3 16 M132 26 q2 10 -3 15" stroke="#ff8a2a" stroke-width="4" fill="none" stroke-linecap="round"/>
    </svg>`;
  }
  if (id === 'kashimo') {
    // Reference look: mint-green messy hair, two SMALL upright
    // topknots bound with cord, confident battle grin, white
    // high-collar loose top with waist cloth wrap, bandaged
    // forearm, RED staff with black grips and gold ends.
    return `<svg viewBox="0 0 220 190" role="img" aria-label="鹿紫云一">
      <defs>
        <linearGradient id="ks-hair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#c9ffe9"/><stop offset="1" stop-color="#63c9a8"/>
        </linearGradient>
        <linearGradient id="ks-skin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffe3c4"/><stop offset="1" stop-color="#d9a276"/>
        </linearGradient>
        <radialGradient id="ks-aura" cx="0.5" cy="0.42" r="0.68">
          <stop offset="0" stop-color="#ffe14d" stop-opacity="0.45"/>
          <stop offset="1" stop-color="#ffe14d" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="94" rx="106" ry="94" fill="url(#ks-aura)"/>
      <!-- red staff held upright at his side, gold ends, black grips -->
      <path d="M188 182 L196 26" stroke="#b8321e" stroke-width="8" stroke-linecap="round"/>
      <path d="M190 182 L198 26" stroke="#e86a4a" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M195.4 40 L193.8 74 M189.6 150 L188.4 176" stroke="#2a2320" stroke-width="9"/>
      <path d="M193 48 l5 1 M192.4 60 l5 1 M188.8 158 l5 1 M188.4 168 l5 1" stroke="#5a4a42" stroke-width="2"/>
      <circle cx="196" cy="24" r="7" fill="#d9a83c"/>
      <circle cx="193.6" cy="21.6" r="2.6" fill="#ffe9a8"/>
      <circle cx="188" cy="184" r="6.4" fill="#d9a83c"/>
      <path d="M176 66 l10 -6 l-5 9 l11 -5 M172 120 l10 -6 l-5 9 l11 -5" stroke="#ffe14d" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <!-- white loose top, stacked high collar, waist wrap -->
      <path d="M30 190 L46 130 Q110 112 168 130 L182 190 Z" fill="#f2f0ea"/>
      <path d="M132 122 L168 130 L182 190 L128 190 Z" fill="#cac4d8" opacity="0.75"/>
      <path d="M58 140 Q70 164 66 190 M152 140 Q144 164 148 190" stroke="#cac4d8" stroke-width="3" fill="none"/>
      <path d="M34 190 L178 190 L174 168 L38 168 Z" fill="#ddd8e6"/>
      <path d="M38 176 L174 176 M40 184 L172 184" stroke="#9a94b0" stroke-width="2.6"/>
      <circle cx="150" cy="179" r="5" fill="#9a94b0"/>
      <!-- bandaged forearm gripping the staff -->
      <path d="M158 138 Q182 146 190 160 L178 172 Q166 158 150 152 Z" fill="#f4f1e8"/>
      <path d="M164 146 l8 8 M172 152 l8 8" stroke="#b8b2c4" stroke-width="2.6"/>
      <ellipse cx="189" cy="163" rx="8" ry="10" fill="url(#ks-skin)"/>
      <!-- neck mostly hidden by collar + lean face -->
      <path d="M99 92 h22 v18 q-11 7 -22 0 Z" fill="#d9a276"/>
      <path d="M78 42 Q110 29 142 42 L138 84 Q127 112 110 115 Q93 112 82 84 Z" fill="url(#ks-skin)"/>
      <ellipse cx="79" cy="74" rx="6" ry="10" fill="#e8b98c"/>
      <ellipse cx="141" cy="74" rx="6" ry="10" fill="#e8b98c"/>
      <!-- stacked high collar around the chin -->
      <path d="M76 128 L82 102 Q110 114 138 102 L144 128 Q110 140 76 128 Z" fill="#f7f5ef"/>
      <path d="M80 114 Q110 125 140 114 M78 122 Q110 133 142 122" stroke="#cac4d8" stroke-width="3" fill="none"/>
      <!-- sharp teal eyes, angled battle brows -->
      <ellipse cx="95" cy="72" rx="8.4" ry="6" fill="#fff"/>
      <ellipse cx="125" cy="72" rx="8.4" ry="6" fill="#fff"/>
      <circle cx="96" cy="72" r="4.4" fill="#2e7a6b"/>
      <circle cx="126" cy="72" r="4.4" fill="#2e7a6b"/>
      <circle cx="97.6" cy="70.4" r="1.5" fill="#fff"/>
      <circle cx="127.6" cy="70.4" r="1.5" fill="#fff"/>
      <path d="M85 66 Q95 61 105 66 M115 66 Q125 61 135 66" stroke="#1e3a34" stroke-width="3.4" fill="none"/>
      <path d="M84 57 L106 63 M136 57 L114 63" stroke="#2e7a6b" stroke-width="4.2" fill="none" stroke-linecap="round"/>
      <path d="M110 76 L106 89 Q110 92 115 90" stroke="#d9a276" stroke-width="2.6" fill="none"/>
      <!-- confident grin with teeth -->
      <path d="M90 98 Q110 114 132 97 Q128 112 110 115 Q94 112 90 98 Z" fill="#5e2436"/>
      <path d="M94 100 Q110 110 128 99 L125 105 Q110 112 97 106 Z" fill="#ffffff"/>
      <path d="M103 104 v5 M112 106 v5 M120 103 v5" stroke="#c9c2b8" stroke-width="2"/>
      <!-- mint messy hair + two small upright topknots -->
      <path d="M70 60 Q62 26 90 15 Q110 8 130 15 Q158 26 150 60 L141 40 L133 58 L123 36 L110 54 L97 36 L87 58 L79 40 Z" fill="url(#ks-hair)"/>
      <path d="M70 60 L76 94 L85 62 M150 60 L144 94 L135 62" fill="url(#ks-hair)"/>
      <path d="M84 22 L76 2 L88 0 L94 20 Z" fill="url(#ks-hair)"/>
      <path d="M126 20 L132 0 L144 2 L136 22 Z" fill="url(#ks-hair)"/>
      <path d="M80 14 l11 2 M78 7 l11 2 M130 14 l11 -2 M132 7 l11 -2" stroke="#3f8a72" stroke-width="2.8"/>
      <path d="M88 26 Q98 15 110 14 M120 15 Q131 17 138 27" stroke="#ffffff" stroke-width="3" fill="none" opacity="0.85"/>
      <path d="M52 34 l9 -4 l-5 8 l10 -4 M158 30 l9 -5 l-5 8 l10 -4" stroke="#ffe14d" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    </svg>`;
  }
  if (id === 'mahito') {
    // Reference look: grey-blue long hair with a tied bundle hanging
    // over his chest, stitch lines crossing the face and arms,
    // heterochromatic eyes, loose black checkered shirt with uneven
    // sleeves, playful grin. Never the generic template.
    return `<svg viewBox="0 0 220 190" role="img" aria-label="真人">
      <defs>
        <linearGradient id="mh-hair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#c7d8e2"/><stop offset="1" stop-color="#718ca3"/>
        </linearGradient>
        <linearGradient id="mh-skin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#f7e8d8"/><stop offset="1" stop-color="#d8bda6"/>
        </linearGradient>
        <radialGradient id="mh-aura" cx="0.5" cy="0.42" r="0.68">
          <stop offset="0" stop-color="#8fd8d2" stop-opacity="0.42"/>
          <stop offset="1" stop-color="#8fd8d2" stop-opacity="0"/>
        </radialGradient>
        <pattern id="mh-check" width="18" height="18" patternUnits="userSpaceOnUse">
          <rect width="18" height="18" fill="#171a24"/>
          <path d="M0 0 H18 M0 0 V18" stroke="#46506b" stroke-width="2"/>
          <path d="M9 0 V18 M0 9 H18" stroke="#252c42" stroke-width="1.4"/>
        </pattern>
      </defs>
      <ellipse cx="110" cy="94" rx="106" ry="94" fill="url(#mh-aura)"/>
      <!-- transfigured hands reaching in from the dark behind him -->
      <g opacity="0.9">
        <path d="M8 158 Q20 112 42 96 L54 108 Q38 128 34 162 Z" fill="#24304a"/>
        <path d="M42 96 l-8 -20 M50 100 l-1 -23 M56 108 l9 -19" stroke="#d8e4ee" stroke-width="6" stroke-linecap="round"/>
        <path d="M212 154 Q202 112 180 96 L168 108 Q184 128 187 160 Z" fill="#24304a"/>
        <path d="M180 96 l8 -20 M172 100 l1 -23 M166 108 l-9 -19" stroke="#d8e4ee" stroke-width="6" stroke-linecap="round"/>
        <path d="M28 132 l16 8 M194 132 l-16 8" stroke="#8fd8d2" stroke-width="2.4"/>
      </g>
      <!-- long hair mass behind the shoulders -->
      <path d="M62 34 Q110 8 158 34 L166 122 L142 138 L132 82 L88 82 L78 138 L54 122 Z" fill="url(#mh-hair)"/>
      <path d="M66 48 L58 118 M154 48 L162 118" stroke="#5d768d" stroke-width="4" fill="none"/>
      <!-- loose black checkered shirt, uneven sleeves and hem -->
      <path d="M38 190 L50 128 L76 116 L110 128 L146 114 L174 128 L184 190 Z" fill="url(#mh-check)"/>
      <path d="M146 114 L174 128 L184 190 L140 190 L136 132 Z" fill="#0e111c" opacity="0.62"/>
      <path d="M50 128 L38 190 L66 190 L70 140 Z" fill="#20263a" opacity="0.72"/>
      <path d="M76 116 L110 128 L146 114 L138 136 L110 146 L84 136 Z" fill="#10131e"/>
      <!-- exposed forearm with stitch line, long fingers dangling -->
      <path d="M48 132 Q34 150 34 174 L52 178 Q56 154 64 140 Z" fill="url(#mh-skin)"/>
      <path d="M39 150 Q50 156 59 151" stroke="#6a5548" stroke-width="2.6" fill="none"/>
      <path d="M44 146 l3 9 M52 149 l2 9" stroke="#6a5548" stroke-width="2"/>
      <path d="M36 174 l-5 13 M43 177 l-2 13 M50 178 l2 12" stroke="#ecd8c4" stroke-width="5" stroke-linecap="round"/>
      <!-- shorter sleeve side: raised arm playing with his hair -->
      <path d="M160 126 Q188 112 190 84 L172 76 Q164 100 148 112 Z" fill="url(#mh-skin)"/>
      <path d="M166 104 Q178 98 186 88" stroke="#6a5548" stroke-width="2.6" fill="none"/>
      <path d="M171 99 l7 6 M178 93 l7 5" stroke="#6a5548" stroke-width="2"/>
      <ellipse cx="188" cy="76" rx="10" ry="8" fill="url(#mh-skin)"/>
      <path d="M184 70 q8 -5 13 1 M183 77 q8 -3 13 2" stroke="#d8bda6" stroke-width="2.4" fill="none"/>
      <!-- neck with stitch seam + narrow playful face -->
      <path d="M99 90 h22 v24 q-11 8 -22 0 Z" fill="#d8bda6"/>
      <path d="M99 103 Q110 108 121 103" stroke="#6a5548" stroke-width="2.4" fill="none"/>
      <path d="M104 100 l2 7 M112 102 l1 7 M118 100 l-1 7" stroke="#6a5548" stroke-width="1.8"/>
      <path d="M79 38 Q110 25 141 38 L137 80 Q128 109 110 113 Q92 109 83 80 Z" fill="url(#mh-skin)"/>
      <ellipse cx="80" cy="70" rx="6" ry="10" fill="#e5cdb4"/>
      <ellipse cx="140" cy="70" rx="6" ry="10" fill="#e5cdb4"/>
      <!-- heterochromatic eyes: grey-blue and amber -->
      <ellipse cx="96" cy="68" rx="8.2" ry="5.8" fill="#fff"/>
      <ellipse cx="125" cy="68" rx="8.2" ry="5.8" fill="#fff"/>
      <circle cx="97" cy="68" r="4.3" fill="#718ca3"/>
      <circle cx="126" cy="68" r="4.3" fill="#c99a3c"/>
      <circle cx="97" cy="68" r="1.8" fill="#10131c"/>
      <circle cx="126" cy="68" r="1.8" fill="#10131c"/>
      <circle cx="98.6" cy="66.4" r="1.4" fill="#fff"/>
      <circle cx="127.6" cy="66.4" r="1.4" fill="#fff"/>
      <path d="M87 63 Q96 58 105 63 M116 63 Q125 58 134 63" stroke="#3c4658" stroke-width="3.2" fill="none"/>
      <path d="M86 54 Q96 50 106 54 M115 54 Q125 50 135 54" stroke="#718ca3" stroke-width="3.6" fill="none"/>
      <path d="M110 72 L106 85 Q110 88 115 86" stroke="#d8bda6" stroke-width="2.4" fill="none"/>
      <!-- stitch line crossing the whole face -->
      <path d="M80 76 Q110 88 140 74" stroke="#6a5548" stroke-width="2.8" fill="none"/>
      <path d="M88 77 l2 9 M99 81 l1 9 M110 82 l0 9 M121 80 l-1 9 M132 76 l-2 9" stroke="#6a5548" stroke-width="2.1"/>
      <path d="M83 44 Q96 52 94 66 M137 44 Q125 52 127 65" stroke="#6a5548" stroke-width="2.2" fill="none" opacity="0.75"/>
      <!-- playful crooked grin -->
      <path d="M93 96 Q111 108 130 93 Q126 106 110 108 Q97 106 93 96 Z" fill="#5e3440"/>
      <path d="M97 97 Q111 104 126 95 L123 101 Q110 106 100 102 Z" fill="#ffffff"/>
      <!-- grey-blue fringe and side locks -->
      <path d="M72 58 Q66 24 92 13 Q110 6 129 13 Q154 24 148 58 L139 38 L131 56 L121 34 L110 52 L99 34 L89 56 L81 38 Z" fill="url(#mh-hair)"/>
      <path d="M72 58 L76 104 L86 62 M148 58 L144 104 L134 62" fill="url(#mh-hair)"/>
      <path d="M86 24 Q96 13 110 12 M119 13 Q131 15 139 25" stroke="#eef6fb" stroke-width="3" fill="none" opacity="0.9"/>
      <!-- tied hair bundle hanging over his chest -->
      <path d="M98 112 Q110 104 122 112 L126 150 Q118 174 110 184 Q101 173 94 150 Z" fill="url(#mh-hair)"/>
      <path d="M102 118 L100 158 M110 116 L110 174 M118 118 L120 158" stroke="#5d768d" stroke-width="2.6" fill="none"/>
      <ellipse cx="110" cy="112" rx="14" ry="7" fill="#20263a"/>
      <path d="M98 110 Q110 116 122 110" stroke="#8fd8d2" stroke-width="2.2" fill="none"/>
      <!-- loose lock held up in his raised hand -->
      <path d="M146 42 Q170 28 188 66 L178 72 Q164 48 140 54 Z" fill="url(#mh-hair)"/>
      <path d="M154 44 Q172 38 184 62" stroke="#5d768d" stroke-width="2.6" fill="none"/>
    </svg>`;
  }
  if (id === 'kenjaku') {
    // Reference look (Geto's body): black long hair in a half topknot,
    // stitch line across the forehead, narrow smiling eyes, deep-navy
    // wide-sleeved monk robe, green gold-trimmed kesa sash worn
    // diagonally, composed sinister calm. Cursed spirits drift behind
    // him. The last generic template is gone — all 8 portraits are
    // now dedicated.
    return `<svg viewBox="0 0 220 190" role="img" aria-label="羂索">
      <defs>
        <linearGradient id="kj-hair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#3a4058"/><stop offset="1" stop-color="#10131f"/>
        </linearGradient>
        <linearGradient id="kj-skin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffe3c4"/><stop offset="1" stop-color="#d4a87c"/>
        </linearGradient>
        <linearGradient id="kj-robe" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#2e3763"/><stop offset="1" stop-color="#141a38"/>
        </linearGradient>
        <radialGradient id="kj-aura" cx="0.5" cy="0.42" r="0.68">
          <stop offset="0" stop-color="#a86ee8" stop-opacity="0.48"/>
          <stop offset="1" stop-color="#a86ee8" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="94" rx="106" ry="94" fill="url(#kj-aura)"/>
      <!-- cursed spirits drifting behind his shoulders -->
      <g opacity="0.95">
        <path d="M14 128 Q8 92 30 76 L50 82 Q58 108 48 136 L30 150 L16 142 Z" fill="#1c1633"/>
        <path d="M24 78 l-6 -18 M40 76 l2 -19" stroke="#1c1633" stroke-width="7" stroke-linecap="round"/>
        <circle cx="34" cy="102" r="6" fill="#c792ff"/>
        <circle cx="34" cy="102" r="2.6" fill="#1c0f33"/>
        <path d="M22 122 q10 7 20 0" stroke="#c792ff" stroke-width="2.6" fill="none"/>
        <path d="M26 124 l3 7 M34 126 l2 7 M42 124 l1 7" stroke="#e9dcff" stroke-width="2.2"/>
        <path d="M206 124 Q212 90 192 74 L172 80 Q164 106 174 134 L192 148 L204 140 Z" fill="#241a42"/>
        <path d="M182 76 l-3 -18 M196 78 l7 -16" stroke="#241a42" stroke-width="7" stroke-linecap="round"/>
        <circle cx="182" cy="100" r="4.6" fill="#e9dcff"/>
        <circle cx="196" cy="98" r="3.6" fill="#c792ff"/>
        <path d="M178 120 q9 6 18 -1" stroke="#c792ff" stroke-width="2.4" fill="none"/>
        <circle cx="52" cy="52" r="3" fill="#c792ff" opacity="0.8"/>
        <circle cx="168" cy="46" r="2.6" fill="#c792ff" opacity="0.8"/>
        <circle cx="178" cy="150" r="2.4" fill="#e9dcff" opacity="0.7"/>
      </g>
      <!-- long black hair mass behind the shoulders -->
      <path d="M64 36 Q110 12 156 36 L164 128 L140 142 L132 84 L88 84 L80 142 L56 128 Z" fill="url(#kj-hair)"/>
      <path d="M68 52 L62 122 M152 52 L158 122" stroke="#454e6e" stroke-width="3.4" fill="none"/>
      <!-- deep-navy monk robe, wide sleeves -->
      <path d="M26 190 L42 126 L80 112 L110 126 L142 112 L178 126 L194 190 Z" fill="url(#kj-robe)"/>
      <path d="M142 112 L178 126 L194 190 L138 190 Z" fill="#0e1226" opacity="0.72"/>
      <path d="M42 126 L26 190 L58 190 L64 138 Z" fill="#1a2148"/>
      <path d="M58 140 Q66 164 62 190 M162 140 Q156 164 160 190" stroke="#454e6e" stroke-width="3" fill="none"/>
      <!-- white inner collar V -->
      <path d="M88 112 L110 140 L132 112 L124 104 L110 120 L96 104 Z" fill="#f2eee2"/>
      <path d="M88 112 L110 140 L96 190 L76 190 L80 128 Z" fill="#232a4a"/>
      <path d="M132 112 L110 140 L124 190 L144 190 L140 128 Z" fill="#1a2148"/>
      <!-- green kesa sash with gold trim, worn diagonally -->
      <path d="M74 132 L150 118 L160 190 L84 190 Z" fill="#1f4a38"/>
      <path d="M74 132 L150 118 L160 190 L84 190 Z" fill="none" stroke="#c9a24d" stroke-width="5"/>
      <path d="M96 128 L102 190 M122 123 L128 190 M80 154 L154 142 M84 176 L158 166" stroke="#c9a24d" stroke-width="3.4"/>
      <path d="M132 112 L150 118 L146 132 L128 126 Z" fill="#c9a24d"/>
      <path d="M150 118 l22 8 l-20 8 Z" fill="#a8842f"/>
      <!-- one hand raised from the wide sleeve, conducting spirits -->
      <path d="M150 136 Q176 128 182 106 L164 98 Q156 116 140 124 Z" fill="#232a4a"/>
      <path d="M164 98 L182 106 L176 118 L158 110 Z" fill="#0e1226"/>
      <ellipse cx="182" cy="100" rx="9" ry="11" fill="url(#kj-skin)"/>
      <path d="M178 90 q2 -10 7 -13 M185 91 q5 -9 11 -10 M189 97 q9 -5 14 -2" stroke="#f0cda6" stroke-width="4.6" fill="none" stroke-linecap="round"/>
      <path d="M176 104 q7 4 13 1" stroke="#d4a87c" stroke-width="2.2" fill="none"/>
      <!-- neck + narrow composed face -->
      <path d="M99 90 h22 v22 q-11 7 -22 0 Z" fill="#d4a87c"/>
      <path d="M80 38 Q110 26 140 38 L136 80 Q127 108 110 112 Q93 108 84 80 Z" fill="url(#kj-skin)"/>
      <ellipse cx="81" cy="68" rx="6" ry="10" fill="#e8b98c"/>
      <ellipse cx="139" cy="68" rx="6" ry="10" fill="#e8b98c"/>
      <circle cx="80" cy="80" r="3" fill="#1a1a22"/>
      <circle cx="140" cy="80" r="3" fill="#1a1a22"/>
      <!-- narrow smiling eyes, thin arched brows -->
      <path d="M88 66 Q96 60 105 65 M115 65 Q124 60 132 66" stroke="#14161f" stroke-width="3.6" fill="none"/>
      <ellipse cx="96" cy="70" rx="7.4" ry="2.9" fill="#fff"/>
      <ellipse cx="124" cy="70" rx="7.4" ry="2.9" fill="#fff"/>
      <circle cx="97" cy="70" r="2.9" fill="#2a2138"/>
      <circle cx="125" cy="70" r="2.9" fill="#2a2138"/>
      <circle cx="98" cy="69" r="1" fill="#fff"/>
      <circle cx="126" cy="69" r="1" fill="#fff"/>
      <path d="M87 57 Q96 52 106 56 M114 56 Q124 52 133 57" stroke="#14161f" stroke-width="3.2" fill="none"/>
      <path d="M110 74 L106 87 Q110 90 115 88" stroke="#d4a87c" stroke-width="2.4" fill="none"/>
      <!-- calm sinister smile -->
      <path d="M96 97 Q110 105 125 96" stroke="#7a4250" stroke-width="3" fill="none"/>
      <path d="M100 101 Q110 105 121 99" stroke="#a86a72" stroke-width="2" fill="none" opacity="0.8"/>
      <!-- hair pulled back off the forehead, centre part -->
      <path d="M72 56 Q68 24 94 14 Q110 8 126 14 Q152 24 148 56 L138 34 Q124 24 110 24 Q96 24 82 34 Z" fill="url(#kj-hair)"/>
      <path d="M110 12 L110 26" stroke="#454e6e" stroke-width="2.6"/>
      <path d="M84 24 Q94 15 106 14 M114 14 Q127 15 136 25" stroke="#5a6488" stroke-width="2.8" fill="none"/>
      <path d="M72 56 L76 102 L85 60 M148 56 L144 102 L135 60" fill="url(#kj-hair)"/>
      <!-- half topknot -->
      <ellipse cx="110" cy="10" rx="11" ry="9" fill="url(#kj-hair)"/>
      <path d="M101 8 Q110 3 119 8 M100 13 Q110 8 120 13" stroke="#454e6e" stroke-width="2.4" fill="none"/>
      <!-- THE forehead stitch line, signature -->
      <path d="M82 44 Q110 38 138 44" stroke="#6e5a6e" stroke-width="3" fill="none"/>
      <path d="M88 42 l1 9 M97 40 l0 9 M106 39 l0 9 M115 39 l0 9 M124 40 l-1 9 M132 42 l-1 9" stroke="#6e5a6e" stroke-width="2.2"/>
    </svg>`;
  }
  if (id === 'toji') {
    // Reference look: black tight short-sleeve tee stretched over a
    // heavily muscled chest/abs, grey-white baggy martial pants with
    // the dark-navy belt bow hanging in front, black short hair,
    // mouth-corner scar, cocky grin, one hand raised loose.
    return `<svg viewBox="0 0 220 190" role="img" aria-label="伏黑甚尔">
      <defs>
        <linearGradient id="tj-tee" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#2b2e36"/><stop offset="1" stop-color="#101216"/>
        </linearGradient>
        <linearGradient id="tj-skin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#f6d3ac"/><stop offset="1" stop-color="#d9a276"/>
        </linearGradient>
        <linearGradient id="tj-pants" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#e8e9ec"/><stop offset="1" stop-color="#b9bcc6"/>
        </linearGradient>
        <radialGradient id="tj-aura" cx="0.5" cy="0.42" r="0.68">
          <stop offset="0" stop-color="#8fb8d8" stop-opacity="0.4"/>
          <stop offset="1" stop-color="#8fb8d8" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="94" rx="106" ry="94" fill="url(#tj-aura)"/>
      <!-- 万里锁 chain links draped behind the shoulder -->
      <g fill="none" stroke="#5a6474" stroke-width="3.4">
        <ellipse cx="186" cy="52" rx="8" ry="12" transform="rotate(24 186 52)"/>
        <ellipse cx="196" cy="76" rx="8" ry="12" transform="rotate(-18 196 76)"/>
        <ellipse cx="190" cy="102" rx="8" ry="12" transform="rotate(24 190 102)"/>
        <ellipse cx="198" cy="128" rx="8" ry="12" transform="rotate(-18 198 128)"/>
      </g>
      <!-- baggy grey-white martial pants, wide folds -->
      <path d="M52 190 L60 150 L160 150 L168 190 Z" fill="url(#tj-pants)"/>
      <path d="M110 152 L160 150 L168 190 L112 190 Z" fill="#9fa3b0" opacity="0.65"/>
      <path d="M72 156 L66 188 M148 156 L154 188 M92 158 L90 186" stroke="#8f94a2" stroke-width="3" fill="none"/>
      <!-- black tight tee over the huge torso -->
      <path d="M28 152 L40 108 Q46 92 74 88 L146 88 Q174 92 180 108 L192 152 L158 158 L62 158 Z" fill="url(#tj-tee)"/>
      <!-- pec + ab lines straining through the fabric -->
      <path d="M62 104 Q86 118 108 106 M112 106 Q134 118 158 104" stroke="#454a58" stroke-width="3.4" fill="none"/>
      <path d="M110 108 L110 150 M88 122 L132 122 M90 136 L130 136 M88 112 L88 148 M132 112 L132 148" stroke="#3a3f4c" stroke-width="2.8" fill="none"/>
      <path d="M70 96 Q88 90 104 95 M116 95 Q132 90 150 96" stroke="#565d6e" stroke-width="2.6" fill="none"/>
      <!-- dark-navy belt bow hanging in front -->
      <path d="M58 150 L162 150 L160 160 L60 160 Z" fill="#232c44"/>
      <path d="M102 152 L118 152 L114 166 L106 166 Z" fill="#2c3757"/>
      <path d="M104 158 L92 190 L104 186 L110 164 Z" fill="#232c44"/>
      <path d="M116 158 L128 190 L116 186 L110 164 Z" fill="#1a2138"/>
      <!-- raised loose hand (reference pose), thick forearm -->
      <path d="M44 112 Q22 104 16 82 L34 74 Q42 92 58 100 Z" fill="url(#tj-skin)"/>
      <path d="M40 108 L58 100 L62 116 L46 124 Z" fill="#171a20"/>
      <ellipse cx="20" cy="72" rx="11" ry="13" fill="url(#tj-skin)"/>
      <path d="M12 62 q-6 -12 2 -16 M20 60 q-2 -14 6 -16 M28 62 q4 -12 11 -11 M10 72 q-10 -4 -12 4" stroke="#eec39a" stroke-width="5" fill="none" stroke-linecap="round"/>
      <!-- other arm: heavy fist at his side -->
      <path d="M176 112 Q194 128 190 152 L168 154 Q164 130 160 118 Z" fill="url(#tj-skin)"/>
      <path d="M160 106 L180 108 L178 126 L162 124 Z" fill="#171a20"/>
      <ellipse cx="181" cy="158" rx="12" ry="11" fill="url(#tj-skin)"/>
      <path d="M172 152 q9 -5 18 0 M173 160 q8 -4 16 0" stroke="#c98f5f" stroke-width="2.6" fill="none"/>
      <!-- thick neck + broad jawed face -->
      <path d="M96 78 h28 v20 q-14 8 -28 0 Z" fill="#d9a276"/>
      <path d="M74 38 Q110 24 146 38 L142 80 Q132 108 110 110 Q88 108 78 80 Z" fill="url(#tj-skin)"/>
      <ellipse cx="75" cy="68" rx="6.4" ry="10" fill="#e8b98c"/>
      <ellipse cx="145" cy="68" rx="6.4" ry="10" fill="#e8b98c"/>
      <!-- narrow cocky eyes under heavy brows -->
      <path d="M84 64 Q94 59 104 64 M116 64 Q126 59 136 64" stroke="#14161c" stroke-width="3.6" fill="none"/>
      <ellipse cx="94" cy="70" rx="7.6" ry="4.6" fill="#fff"/>
      <ellipse cx="126" cy="70" rx="7.6" ry="4.6" fill="#fff"/>
      <circle cx="95" cy="70" r="3.6" fill="#2a2e38"/>
      <circle cx="127" cy="70" r="3.6" fill="#2a2e38"/>
      <path d="M82 54 L106 60 M138 54 L114 60" stroke="#14161c" stroke-width="4.6" fill="none" stroke-linecap="round"/>
      <path d="M110 72 L106 86 Q110 89 115 87" stroke="#d9a276" stroke-width="2.6" fill="none"/>
      <!-- cocky grin + the mouth-corner scar -->
      <path d="M88 94 Q110 108 134 92 Q130 106 110 108 Q92 106 88 94 Z" fill="#5e2436"/>
      <path d="M93 95 Q110 104 129 94 L126 100 Q110 106 96 101 Z" fill="#ffffff"/>
      <path d="M134 92 l7 -3 M136 96 l6 1" stroke="#b07a52" stroke-width="2.8" stroke-linecap="round"/>
      <!-- black short hair, straight fringe -->
      <path d="M68 54 Q62 16 92 8 Q110 3 128 8 Q158 16 152 54 L144 34 L136 52 L126 30 L114 48 L104 28 L94 48 L84 30 L76 52 L72 34 Z" fill="#14161f"/>
      <path d="M68 54 L72 84 L80 54 M152 54 L148 84 L140 54" fill="#14161f"/>
      <path d="M84 20 Q98 11 112 11 M122 12 Q136 15 144 24" stroke="#3d4458" stroke-width="3" fill="none"/>
    </svg>`;
  }
  if (id === 'nanami') {
    // Blond 3:7 side-part, round goggle sunglasses, beige suit, blue
    // shirt, yellow-green spotted tie, spotted-cloth blunt blade.
    return `<svg viewBox="0 0 220 190" role="img" aria-label="七海建人" class="portrait-nanami">
      <defs><radialGradient id="nn-aura" cx="0.5" cy="0.42" r="0.68">
        <stop offset="0" stop-color="#2fd4c4" stop-opacity="0.45"/>
        <stop offset="1" stop-color="#2fd4c4" stop-opacity="0"/></radialGradient>
      <linearGradient id="nn-suit" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#e3d3ae"/><stop offset="1" stop-color="#b89b6e"/></linearGradient></defs>
      <ellipse cx="110" cy="94" rx="106" ry="94" fill="url(#nn-aura)"/>
      <path d="M34 190 L50 122 L86 110 L110 138 L134 110 L170 122 L186 190 Z" fill="url(#nn-suit)"/>
      <path d="M86 110 L110 138 L134 110 L126 190 L94 190 Z" fill="#3a6ea8"/>
      <path d="M50 122 L94 190 M170 122 L126 190" stroke="#8a744e" stroke-width="4" fill="none"/>
      <path d="M102 124 h16 l-3 52 h-10 Z" fill="#a8b83a"/>
      <g fill="#5e6e1e"><circle cx="108" cy="136" r="2.6"/><circle cx="104" cy="150" r="2.4"/>
      <circle cx="112" cy="162" r="2.6"/><circle cx="106" cy="172" r="2.2"/></g>
      <rect x="52" y="178" width="116" height="9" fill="#6e4a2a"/>
      <rect x="100" y="178" width="20" height="9" fill="#c9a24d"/>
      <path d="M98 88 h24 v22 q-12 7 -24 0 Z" fill="#e0aa7e"/>
      <path d="M76 40 Q110 27 144 40 L140 82 Q129 110 110 112 Q91 110 80 82 Z" fill="#f4cf9e"/>
      <path d="M110 78 L106 91 Q110 94 115 92" stroke="#e0aa7e" stroke-width="2.6" fill="none"/>
      <path d="M95 101 Q110 105 125 100" stroke="#8a4a56" stroke-width="3.2" fill="none"/>
      <circle cx="91" cy="68" r="16" fill="#1c2733" stroke="#c9a24d" stroke-width="4"/>
      <circle cx="129" cy="68" r="16" fill="#1c2733" stroke="#c9a24d" stroke-width="4"/>
      <path d="M107 66 h6 M75 64 L62 58 M145 64 L158 58" stroke="#c9a24d" stroke-width="4"/>
      <path d="M82 60 l10 12 M120 60 l10 12" stroke="#9fe8ff" stroke-width="3.4" opacity="0.85"/>
      <path d="M66 62 Q60 22 96 13 Q134 5 152 30 Q158 46 152 66 L142 38 Q118 26 92 34 Q74 40 66 62 Z" fill="#e8c85e"/>
      <path d="M92 34 Q80 44 76 58 M142 38 Q120 24 94 30" stroke="#b8942e" stroke-width="3.4" fill="none"/>
      <path d="M70 24 Q96 12 124 16" stroke="#ffe89a" stroke-width="3.4" fill="none"/>
      <g transform="rotate(24 178 130)">
        <rect x="166" y="58" width="24" height="96" rx="7" fill="#d8cdb4"/>
        <g fill="#8a7a5a"><circle cx="174" cy="76" r="3"/><circle cx="184" cy="94" r="3"/>
        <circle cx="173" cy="112" r="3"/><circle cx="183" cy="130" r="3"/></g>
        <rect x="170" y="148" width="16" height="30" fill="#4a3626"/></g>
      <path d="M160 66 Q196 92 188 140" stroke="#2fd4c4" stroke-width="4" fill="none" opacity="0.8"/>
      <ellipse cx="164" cy="168" rx="11" ry="9" fill="#f4cf9e"/>
    </svg>`;
  }
  if (id === 'maki') {
    // Dark-green short hair, black sleeveless high-collar top, silver
    // belt, muscle lines, dual blades crossed behind.
    return `<svg viewBox="0 0 220 190" role="img" aria-label="禅院真希" class="portrait-maki">
      <defs><radialGradient id="mk-aura" cx="0.5" cy="0.42" r="0.68">
        <stop offset="0" stop-color="#3fae6a" stop-opacity="0.45"/>
        <stop offset="1" stop-color="#3fae6a" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="110" cy="94" rx="106" ry="94" fill="url(#mk-aura)"/>
      <path d="M28 178 L172 34" stroke="#eaf6ff" stroke-width="7" stroke-linecap="round"/>
      <path d="M192 178 L52 30" stroke="#cfe8d8" stroke-width="6" stroke-linecap="round"/>
      <path d="M40 190 L56 150 L164 150 L180 190 Z" fill="#16181f"/>
      <rect x="54" y="142" width="112" height="10" fill="#c8ccd4"/>
      <rect x="98" y="142" width="24" height="10" fill="#8a909c"/>
      <path d="M48 144 L58 104 Q64 90 92 88 L128 88 Q156 90 162 104 L172 144 Z" fill="#14161c"/>
      <path d="M84 88 L92 74 h36 l8 14 L110 102 Z" fill="#1e2129"/>
      <path d="M74 112 Q92 122 108 114 M112 114 Q128 122 146 112 M110 116 L110 140 M92 128 L128 128" stroke="#343a48" stroke-width="3" fill="none"/>
      <path d="M56 106 Q34 116 30 142 L52 148 Q56 128 66 118 Z" fill="#eec39a"/>
      <path d="M164 106 Q186 116 190 142 L168 148 Q164 128 154 118 Z" fill="#eec39a"/>
      <path d="M38 122 Q48 118 54 126 M182 122 Q172 118 166 126" stroke="#c98f5f" stroke-width="2.6" fill="none"/>
      <ellipse cx="36" cy="150" rx="11" ry="10" fill="#eec39a"/>
      <ellipse cx="184" cy="150" rx="11" ry="10" fill="#eec39a"/>
      <path d="M98 76 h24 v20 q-12 7 -24 0 Z" fill="#dfa878"/>
      <path d="M78 38 Q110 26 142 38 L138 80 Q128 106 110 108 Q92 106 82 80 Z" fill="#f6d3ac"/>
      <ellipse cx="95" cy="68" rx="8" ry="5.4" fill="#fff"/>
      <ellipse cx="125" cy="68" rx="8" ry="5.4" fill="#fff"/>
      <circle cx="96" cy="68" r="3.8" fill="#1e5e3a"/>
      <circle cx="126" cy="68" r="3.8" fill="#1e5e3a"/>
      <path d="M84 58 L105 63 M136 58 L115 63" stroke="#123d26" stroke-width="4.4" stroke-linecap="round"/>
      <path d="M110 72 L106 85 Q110 88 114 86" stroke="#dfa878" stroke-width="2.5" fill="none"/>
      <path d="M94 95 Q110 104 128 93" stroke="#7a3a4a" stroke-width="3.4" fill="none"/>
      <path d="M70 58 Q62 18 96 10 Q130 3 148 28 Q154 44 148 62 L138 36 L128 56 L116 32 L104 54 L92 32 L82 56 L74 36 Z" fill="#1e4d33"/>
      <path d="M70 58 L76 88 L84 58 M148 62 L142 88 L136 58" fill="#1e4d33"/>
      <path d="M86 22 Q104 12 124 15" stroke="#3fae6a" stroke-width="3.2" fill="none"/>
    </svg>`;
  }
  if (id === 'megumi') {
    // Sea-urchin black hair, dark-blue high-collar uniform, hand-shadow
    // gesture, divine dog + nue silhouettes in shadow behind.
    return `<svg viewBox="0 0 220 190" role="img" aria-label="伏黑惠" class="portrait-megumi">
      <defs><radialGradient id="mg-aura" cx="0.5" cy="0.45" r="0.7">
        <stop offset="0" stop-color="#2a3a8a" stop-opacity="0.6"/>
        <stop offset="1" stop-color="#2a3a8a" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="110" cy="96" rx="108" ry="96" fill="url(#mg-aura)"/>
      <g fill="#0e1428" opacity="0.92">
        <path d="M6 168 Q14 132 44 126 L64 132 L58 150 L70 168 Z"/>
        <path d="M16 130 L8 108 L30 120 M40 126 L40 102 L54 120" />
        <circle cx="34" cy="140" r="3.4" fill="#ff4a4a"/>
        <path d="M156 66 Q186 30 212 40 Q196 58 200 78 Q180 66 168 84 Q162 72 156 66 Z"/>
        <circle cx="186" cy="54" r="3.2" fill="#ffd94d"/>
      </g>
      <path d="M42 190 L58 124 L88 112 L110 140 L132 112 L162 124 L178 190 Z" fill="#232c4e"/>
      <path d="M88 112 L94 92 h32 l6 20 L110 140 Z" fill="#2e3a66"/>
      <path d="M110 140 L110 190" stroke="#141a30" stroke-width="3.4"/>
      <circle cx="110" cy="150" r="3.4" fill="#c9a24d"/>
      <circle cx="110" cy="166" r="3.4" fill="#c9a24d"/>
      <path d="M98 84 h24 v20 q-12 7 -24 0 Z" fill="#e3b184"/>
      <path d="M79 40 Q110 28 141 40 L137 80 Q127 106 110 108 Q93 106 83 80 Z" fill="#f6d8b8"/>
      <ellipse cx="95" cy="68" rx="7.6" ry="5" fill="#fff"/>
      <ellipse cx="125" cy="68" rx="7.6" ry="5" fill="#fff"/>
      <circle cx="95" cy="68" r="3.6" fill="#1c2a4a"/>
      <circle cx="125" cy="68" r="3.6" fill="#1c2a4a"/>
      <path d="M84 58 Q95 54 105 58 M115 58 Q125 54 136 58" stroke="#14161f" stroke-width="3.8" fill="none"/>
      <path d="M110 72 L106 85 Q110 88 114 86" stroke="#e3b184" stroke-width="2.5" fill="none"/>
      <path d="M98 96 Q110 99 122 95" stroke="#8a4a56" stroke-width="3" fill="none"/>
      <path d="M68 60 L52 30 L76 42 L74 12 L94 34 L100 4 L112 30 L124 6 L132 34 L150 14 L146 42 L164 30 L150 58 L136 40 L110 34 L84 40 Z" fill="#14161f"/>
      <path d="M84 28 L92 14 M112 24 L118 10 M132 28 L140 16" stroke="#3a4668" stroke-width="3" fill="none"/>
      <g fill="#f6d8b8">
        <ellipse cx="88" cy="162" rx="15" ry="11" transform="rotate(-18 88 162)"/>
        <ellipse cx="130" cy="162" rx="15" ry="11" transform="rotate(18 130 162)"/>
      </g>
      <path d="M80 152 l14 12 M138 152 l-14 12 M96 148 l8 14 M124 148 l-8 14" stroke="#e3b184" stroke-width="3.4" stroke-linecap="round"/>
      <ellipse cx="110" cy="182" rx="52" ry="8" fill="#0e1428" opacity="0.8"/>
    </svg>`;
  }
  if (id === 'nobara') {
    // Orange-brown short hair, dark-blue uniform + skirt, black belt,
    // hammer raised, nails + straw doll.
    return `<svg viewBox="0 0 220 190" role="img" aria-label="钉崎野蔷薇" class="portrait-nobara">
      <defs><radialGradient id="nb-aura" cx="0.5" cy="0.42" r="0.68">
        <stop offset="0" stop-color="#ff8a4a" stop-opacity="0.5"/>
        <stop offset="1" stop-color="#ff8a4a" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="110" cy="94" rx="106" ry="94" fill="url(#nb-aura)"/>
      <path d="M52 190 L64 146 L156 146 L168 190 Z" fill="#232c4e"/>
      <path d="M78 150 L74 188 M110 150 L110 190 M142 150 L146 188" stroke="#141a30" stroke-width="3.4"/>
      <rect x="60" y="136" width="100" height="11" fill="#14161c"/>
      <rect x="99" y="136" width="22" height="11" fill="#c9a24d"/>
      <path d="M50 140 L62 104 Q68 90 94 88 L126 88 Q152 90 158 104 L170 140 Z" fill="#2a3460"/>
      <path d="M88 88 L110 112 L132 88 L124 104 L110 120 L96 104 Z" fill="#1c2447"/>
      <circle cx="110" cy="126" r="3.4" fill="#c9a24d"/>
      <path d="M158 104 Q188 92 196 64 L178 54 Q168 80 148 92 Z" fill="#2a3460"/>
      <ellipse cx="190" cy="56" rx="11" ry="10" fill="#f6d3ac"/>
      <path d="M190 56 L206 14" stroke="#8a5a34" stroke-width="8" stroke-linecap="round"/>
      <rect x="188" y="2" width="34" height="18" rx="4" fill="#5a6474" transform="rotate(18 205 11)"/>
      <path d="M62 104 Q38 118 36 144 L58 148 Q60 126 70 116 Z" fill="#2a3460"/>
      <ellipse cx="44" cy="152" rx="11" ry="10" fill="#f6d3ac"/>
      <g stroke="#c8ccd4" stroke-width="3.4" stroke-linecap="round">
        <path d="M30 128 l-12 -18 M40 124 l-6 -20 M50 124 l2 -20"/>
      </g>
      <g fill="#ff8a4a"><circle cx="17" cy="107" r="3.4"/><circle cx="33" cy="101" r="3.4"/><circle cx="53" cy="101" r="3.4"/></g>
      <path d="M98 76 h24 v20 q-12 7 -24 0 Z" fill="#e8b184"/>
      <path d="M79 38 Q110 26 141 38 L137 79 Q127 105 110 107 Q93 105 83 79 Z" fill="#ffe0c2"/>
      <ellipse cx="95" cy="67" rx="8" ry="5.6" fill="#fff"/>
      <ellipse cx="125" cy="67" rx="8" ry="5.6" fill="#fff"/>
      <circle cx="95" cy="67" r="3.9" fill="#7a3a1e"/>
      <circle cx="125" cy="67" r="3.9" fill="#7a3a1e"/>
      <path d="M84 57 L105 62 M136 57 L115 62" stroke="#5e2a14" stroke-width="4" stroke-linecap="round"/>
      <path d="M110 71 L106 84 Q110 87 114 85" stroke="#e8b184" stroke-width="2.5" fill="none"/>
      <path d="M92 94 Q110 105 130 92" stroke="#a83a4a" stroke-width="3.6" fill="none"/>
      <path d="M70 62 Q62 20 98 11 Q134 4 150 30 Q156 48 148 70 L138 40 L126 62 L114 36 L100 60 L88 36 L78 62 Z" fill="#c45e2a"/>
      <path d="M70 62 L78 96 L86 62 M148 70 L140 96 L134 62" fill="#c45e2a"/>
      <path d="M86 24 Q106 13 128 17" stroke="#ff9a5e" stroke-width="3.4" fill="none"/>
      <g><circle cx="176" cy="158" r="11" fill="#d8b878"/>
      <path d="M176 169 l0 18 M162 176 l28 0" stroke="#b8944e" stroke-width="6" stroke-linecap="round"/>
      <path d="M170 156 l5 5 M175 156 l-5 5 M182 156 l5 5 M187 156 l-5 5" stroke="#5e3a1e" stroke-width="2.4"/></g>
    </svg>`;
  }
  if (id === 'yuki') {
    // Long blond hair, black sleeveless high-collar, jeans, jacket over
    // shoulder, spherical Garuda shikigami beside her.
    return `<svg viewBox="0 0 220 190" role="img" aria-label="九十九由基" class="portrait-yuki">
      <defs><radialGradient id="yk-aura" cx="0.5" cy="0.42" r="0.68">
        <stop offset="0" stop-color="#ffd94d" stop-opacity="0.5"/>
        <stop offset="1" stop-color="#ffd94d" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="110" cy="94" rx="106" ry="94" fill="url(#yk-aura)"/>
      <path d="M58 34 Q44 110 54 190 L84 190 Q74 110 82 44 Z" fill="#e8c85e"/>
      <path d="M162 34 Q176 110 166 190 L136 190 Q146 110 138 44 Z" fill="#dcb84a"/>
      <path d="M58 190 L66 146 L154 146 L162 190 Z" fill="#2a4a7a"/>
      <path d="M110 150 L110 190 M76 156 L84 186 M144 156 L136 186" stroke="#1c3458" stroke-width="3.4"/>
      <path d="M52 148 L62 104 Q68 90 94 88 L126 88 Q152 90 158 104 L168 148 Z" fill="#14161c"/>
      <path d="M88 88 L96 74 h28 l8 14 L110 100 Z" fill="#1e2129"/>
      <path d="M40 96 Q58 84 76 90 L70 150 L46 156 Z" fill="#23262e"/>
      <path d="M62 104 Q38 116 34 142 L56 148 Q60 126 70 116 Z" fill="#f0c8a0"/>
      <ellipse cx="42" cy="150" rx="11" ry="10" fill="#f0c8a0"/>
      <path d="M158 104 Q182 116 186 140 L164 146 Q160 124 150 116 Z" fill="#f0c8a0"/>
      <ellipse cx="178" cy="148" rx="11" ry="10" fill="#f0c8a0"/>
      <path d="M98 76 h24 v20 q-12 7 -24 0 Z" fill="#e3aa7e"/>
      <path d="M79 38 Q110 26 141 38 L137 79 Q127 105 110 107 Q93 105 83 79 Z" fill="#ffe3c4"/>
      <ellipse cx="95" cy="67" rx="8" ry="5.4" fill="#fff"/>
      <ellipse cx="125" cy="67" rx="8" ry="5.4" fill="#fff"/>
      <circle cx="95" cy="67" r="3.8" fill="#5e4a1e"/>
      <circle cx="125" cy="67" r="3.8" fill="#5e4a1e"/>
      <path d="M84 57 Q95 53 105 57 M115 57 Q125 53 136 57" stroke="#8a6a1e" stroke-width="3.8" fill="none"/>
      <path d="M110 71 L106 84 Q110 87 114 85" stroke="#e3aa7e" stroke-width="2.5" fill="none"/>
      <path d="M92 94 Q110 105 129 93" stroke="#a84a56" stroke-width="3.6" fill="none"/>
      <path d="M68 64 Q60 18 98 10 Q136 3 152 30 Q158 50 150 72 L140 38 Q122 24 98 30 Q76 36 68 64 Z" fill="#f2d06e"/>
      <path d="M82 26 Q104 14 128 18" stroke="#ffe89a" stroke-width="3.4" fill="none"/>
      <g><circle cx="186" cy="52" r="24" fill="#d8cdb4"/>
      <path d="M164 40 Q186 28 208 40 M162 62 Q186 76 210 62" stroke="#a89a7a" stroke-width="3.4" fill="none"/>
      <circle cx="178" cy="50" r="3.4" fill="#2a2118"/>
      <circle cx="194" cy="50" r="3.4" fill="#2a2118"/>
      <path d="M178 62 Q186 67 195 61" stroke="#5e4a2a" stroke-width="3" fill="none"/>
      <path d="M186 28 q-4 -14 6 -20 M172 32 q-12 -8 -10 -20 M200 32 q12 -8 10 -20" stroke="#e8dcc0" stroke-width="5" fill="none" stroke-linecap="round"/></g>
    </svg>`;
  }
  if (id === 'higuruma') {
    // Tired lawyer: messy black hair, dark circles, black suit +
    // white shirt + black tie, gavel raised, Judgeman scales-eye
    // floating behind his shoulder.
    return `<svg viewBox="0 0 220 190" role="img" aria-label="日车宽见" class="portrait-higuruma">
      <defs><radialGradient id="hg-aura" cx="0.5" cy="0.42" r="0.68">
        <stop offset="0" stop-color="#e8c85e" stop-opacity="0.45"/>
        <stop offset="1" stop-color="#e8c85e" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="110" cy="94" rx="106" ry="94" fill="url(#hg-aura)"/>
      <g>
        <ellipse cx="178" cy="62" rx="27" ry="36" fill="#e8dcc0"/>
        <ellipse cx="178" cy="56" rx="15" ry="20" fill="#ffffff"/>
        <circle cx="180" cy="56" r="6.4" fill="#1c2733"/>
        <circle cx="182" cy="53" r="2" fill="#fff"/>
        <path d="M178 84 q-4 12 2 20 M166 80 q-8 10 -6 20 M190 80 q8 10 6 20" stroke="#d8cdb4" stroke-width="5" fill="none" stroke-linecap="round"/>
        <path d="M146 26 L210 20" stroke="#c9a24d" stroke-width="4" stroke-linecap="round"/>
        <path d="M146 26 l-9 18 M146 26 l9 18 M210 20 l-9 18 M210 20 l9 18" stroke="#c9a24d" stroke-width="2.6"/>
        <ellipse cx="146" cy="47" rx="17" ry="6" fill="#c9a24d"/>
        <ellipse cx="210" cy="41" rx="17" ry="6" fill="#c9a24d"/>
      </g>
      <path d="M44 190 L58 122 Q64 104 92 100 L128 100 Q156 104 162 122 L176 190 Z" fill="#171a20"/>
      <path d="M88 100 L110 132 L132 100 L124 190 L96 190 Z" fill="#f2f4f6"/>
      <path d="M104 108 h12 l-3 14 l5 44 l-8 12 l-8 -12 l5 -44 Z" fill="#14161c"/>
      <path d="M88 100 L110 132 L96 190 L58 190 L66 128 Z" fill="#1e2129"/>
      <path d="M132 100 L110 132 L124 190 L162 190 L154 128 Z" fill="#101216"/>
      <circle cx="84" cy="150" r="3.2" fill="#c9a24d"/>
      <path d="M154 116 Q184 104 192 76 L174 66 Q164 92 146 102 Z" fill="#171a20"/>
      <ellipse cx="186" cy="70" rx="11" ry="10" fill="#e8c8a4"/>
      <path d="M186 70 L202 30" stroke="#6e4a2a" stroke-width="8" stroke-linecap="round"/>
      <g transform="rotate(24 206 22)">
        <rect x="188" y="10" width="36" height="22" rx="6" fill="#8a5a34"/>
        <rect x="188" y="10" width="9" height="22" fill="#c9a24d"/>
        <rect x="215" y="10" width="9" height="22" fill="#c9a24d"/>
      </g>
      <path d="M62 116 Q40 128 36 152 L58 156 Q60 134 70 124 Z" fill="#171a20"/>
      <ellipse cx="44" cy="160" rx="11" ry="10" fill="#e8c8a4"/>
      <g transform="rotate(-8 40 140)">
        <rect x="26" y="118" width="28" height="36" fill="#f2ead8"/>
        <path d="M31 128 h18 M31 136 h18 M31 144 h12" stroke="#8a7a5a" stroke-width="2.4"/>
      </g>
      <path d="M98 82 h24 v20 q-12 7 -24 0 Z" fill="#dcb088"/>
      <path d="M79 40 Q110 28 141 40 L137 82 Q127 108 110 110 Q93 108 83 82 Z" fill="#f0d0aa"/>
      <ellipse cx="95" cy="76" rx="10" ry="5" fill="#8a7a8e" opacity="0.55"/>
      <ellipse cx="125" cy="76" rx="10" ry="5" fill="#8a7a8e" opacity="0.55"/>
      <ellipse cx="95" cy="68" rx="7.6" ry="4.6" fill="#fff"/>
      <ellipse cx="125" cy="68" rx="7.6" ry="4.6" fill="#fff"/>
      <circle cx="95" cy="69" r="3.4" fill="#2a2e38"/>
      <circle cx="125" cy="69" r="3.4" fill="#2a2e38"/>
      <path d="M86 64 Q95 61 104 64 M116 64 Q125 61 134 64" stroke="#14161f" stroke-width="3.6" fill="none"/>
      <path d="M84 56 Q95 52 106 57 M114 57 Q125 52 136 56" stroke="#2a2e38" stroke-width="4" fill="none"/>
      <path d="M110 72 L106 85 Q110 88 114 86" stroke="#dcb088" stroke-width="2.5" fill="none"/>
      <path d="M98 97 Q110 94 122 97" stroke="#8a5a56" stroke-width="3.2" fill="none"/>
      <path d="M68 58 Q60 16 96 9 Q132 2 150 26 Q158 44 150 66 L140 38 L128 60 L116 34 L104 58 L92 34 L80 60 Z" fill="#14161f"/>
      <path d="M68 58 L74 84 L82 58 M150 66 L144 88 L136 62" fill="#14161f"/>
      <path d="M84 22 Q106 11 128 15" stroke="#3d4458" stroke-width="3.2" fill="none"/>
    </svg>`;
  }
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
