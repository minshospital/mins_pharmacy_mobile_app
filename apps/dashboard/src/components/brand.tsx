export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="4" y="17" width="30" height="14" rx="3" fill="var(--primary)" />
      <rect x="12" y="9" width="14" height="30" rx="3" fill="var(--primary)" />
      <rect x="16.5" y="21.5" width="5" height="5" rx="1" fill="#fff" />
      <path d="M27 15 C27 6 35 2 45 3 C45 13 39 19 30 18 Z" fill="var(--primary-light)" />
      <path d="M29 17 C33 12 37 9 42 6" stroke="#fff" strokeWidth="1.6" fill="none" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="wordmark">
      <LogoMark />
      <span>
        <span className="wordmark-name">Mins Hospital</span>
        <span className="wordmark-sub">Pharmacy</span>
      </span>
    </span>
  );
}
