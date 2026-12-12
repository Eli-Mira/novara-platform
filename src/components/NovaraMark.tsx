/**
 * Bespoke Novara monogram: geometric "N" paired with a golden Nova star
 * and orbital arc in the Table Tales editorial palette (#08335d, #f7b538, #145a86, #fdffff).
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
        cy="34"
        rx="23"
        ry="9"
        transform="rotate(-24 32 34)"
        stroke="#145a86"
        strokeWidth="2.4"
      />
      <path
        d="M17 47V19H23.6L38.4 38.8V24H44.6V47H38L23.2 27.2V47H17Z"
        fill="#fdffff"
      />
      <path
        d="M44.5 9.5L46.7 15.8L53 18L46.7 20.2L44.5 26.5L42.3 20.2L36 18L42.3 15.8L44.5 9.5Z"
        fill="#f7b538"
      />
    </svg>
  );
}
