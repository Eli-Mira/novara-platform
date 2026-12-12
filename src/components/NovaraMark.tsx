/**
 * Bespoke Novara emblem: 4-point Nova star crossing an orbital arc in the
 * Table Tales editorial palette (#08335d navy, #f7b538 golden, #145a86 teal).
 */
export default function NovaraMark({
  size = 34,
  variant = 'dark',
}: {
  size?: number;
  variant?: 'dark' | 'light';
}) {
  const bg = variant === 'light' ? '#08335d' : '#062844';
  const ring = variant === 'light' ? '#c98f2e' : '#f7b538';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="novara-mark"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="60" height="60" rx="16" fill={bg} stroke={ring} strokeWidth="2.5" />
      <ellipse
        cx="32"
        cy="33"
        rx="22"
        ry="9.5"
        transform="rotate(-26 32 33)"
        stroke="#145a86"
        strokeWidth="2.5"
      />
      <path
        d="M32 11L36.2 26.8L52 31L36.2 35.2L32 51L27.8 35.2L12 31L27.8 26.8L32 11Z"
        fill="#f7b538"
      />
      <path
        d="M32 18L34.3 28.7L45 31L34.3 33.3L32 44L29.7 33.3L19 31L29.7 28.7L32 18Z"
        fill="#fdffff"
      />
      <circle cx="48" cy="19" r="3" fill="#f7b538" />
    </svg>
  );
}
