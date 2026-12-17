// TezCode Academy mark (17.12.2026): a navy rounded square with a blue code chevron "<" + cursor bar
// and a small gold dot (the academy). The wordmark: "TezCode" in the display face, "Academy" in the accent.
const Mark = ({ size, inverted }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect width="64" height="64" rx="16" className={inverted ? 'fill-on-accent' : 'fill-ink'} />
    <path d="M30 20 L18 32 L30 44" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" className="stroke-mars" />
    <path d="M36 44 L46 20" strokeWidth="5.5" strokeLinecap="round" className={inverted ? 'stroke-ink' : 'stroke-paper'} />
    <circle cx="48" cy="45" r="4" className="fill-ochre" />
  </svg>
);

const Logo = ({ className = '', inverted = false, compact = false }) => (
  <span className={`inline-flex items-center gap-2.5 ${className}`}>
    <Mark size={32} inverted={inverted} />
    {!compact && (
      <span className={`font-display text-[1.3rem] font-bold leading-none tracking-tight ${inverted ? 'text-on-accent' : 'text-ink'}`}>
        TezCode <span className={inverted ? 'font-semibold' : 'font-semibold text-mars'}>Academy</span>
      </span>
    )}
  </span>
);

export default Logo;
