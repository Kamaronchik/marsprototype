// TezCode Academy banner (17.12.2026), drawn in SVG: a navy field with a blue glow, a fine grid,
// faint lines of "code" and a gold spark. It sits on top of the student home screen.
const LINES = [
  [60, 48, 180], [60, 66, 120], [80, 84, 220], [80, 102, 150], [60, 120, 90],
  [820, 150, 200], [840, 168, 140], [840, 186, 240], [820, 204, 110],
];

const Horizon = ({ className = '' }) => (
  <svg viewBox="0 0 1200 280" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="tc-sky" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#0a1630" />
        <stop offset="0.6" stopColor="#0c2050" />
        <stop offset="1" stopColor="#0a1630" />
      </linearGradient>
      <radialGradient id="tc-glow" cx="0.82" cy="0.1" r="0.55">
        <stop offset="0" stopColor="#0040ff" stopOpacity="0.55" />
        <stop offset="1" stopColor="#0040ff" stopOpacity="0" />
      </radialGradient>
      <pattern id="tc-grid" width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M40 0 H0 V40" fill="none" stroke="#ffffff" strokeOpacity="0.05" strokeWidth="1" />
      </pattern>
    </defs>

    <rect width="1200" height="280" fill="url(#tc-sky)" />
    <rect width="1200" height="280" fill="url(#tc-grid)" />
    <rect width="1200" height="280" fill="url(#tc-glow)" />

    {LINES.map(([x, y, w], i) => (
      <rect key={i} x={x} y={y} width={w} height="6" rx="3" fill={i % 3 === 0 ? '#5b8cff' : '#ffffff'} opacity={i % 3 === 0 ? 0.35 : 0.08} />
    ))}

    <circle cx="1080" cy="230" r="70" fill="none" stroke="#5b8cff" strokeOpacity="0.25" strokeWidth="1.5" />
    <circle cx="1080" cy="230" r="120" fill="none" stroke="#5b8cff" strokeOpacity="0.12" strokeWidth="1.5" />
    <circle cx="1010" cy="182" r="4" fill="#e8b93a" />
  </svg>
);

export default Horizon;
