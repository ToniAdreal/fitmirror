export default function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="FitMirror logo">
      <rect x="6" y="4" width="36" height="40" rx="6" fill="#b03a5b" />
      <rect x="10" y="8" width="28" height="32" rx="4" fill="#f7e8ee" />
      <path
        d="M24 13c-1.6 0-3 1.2-3 2.8 0 1 .5 1.9 1.3 2.4L19 22l1.6 1.4L22 21v12h4V21l1.4 2.4L29 22l-3.3-3.8c.8-.5 1.3-1.4 1.3-2.4 0-1.6-1.4-2.8-3-2.8z"
        fill="#b03a5b"
      />
      <path d="M15 35l4-3 3 2 4-3 3 2 4-3" stroke="#2e8b6e" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
