// Single source of truth for the LoopTube logo artwork used by icons and store assets.

/** Full logo: crimson-orange gradient squircle, clean loop arrows + play triangle. */
export function logoSvg({ size = 128, pad = 0, simple = false } = {}) {
  const inner = 128 - pad * 2;
  const s = inner / 128;
  const stroke = simple ? 12 : 9.5;
  const playTriangle = simple
    ? ''
    : '<polygon points="57,51 57,77 79,64" fill="#fff"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="lt-g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FF3B30"/>
      <stop offset="1" stop-color="#FF7A33"/>
    </linearGradient>
  </defs>
  <g transform="translate(${pad} ${pad}) scale(${s})">
    <rect x="4" y="4" width="120" height="120" rx="30" fill="url(#lt-g)"/>
    <path d="M36 56a28 28 0 0 1 48-19l7 7" fill="none" stroke="#fff" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M93 30v17H76" fill="none" stroke="#fff" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M92 72a28 28 0 0 1-48 19l-7-7" fill="none" stroke="#fff" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M35 98V81h17" fill="none" stroke="#fff" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"/>
    ${playTriangle}
  </g>
</svg>`;
}
