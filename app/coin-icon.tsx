export function CoinIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`shrink-0 ${className}`}
    >
      {/* Outer beveled gold rim */}
      <circle cx="12" cy="12" r="10.5" fill="#D97706" />
      <circle cx="12" cy="11.4" r="9.8" fill="#F59E0B" />
      {/* Inner recessed coin face */}
      <circle cx="12" cy="11.6" r="7.4" fill="#FBBF24" />
      <circle cx="12" cy="11.6" r="6.6" fill="#FDE047" />
      {/* Subtle top-left glossy highlight */}
      <path
        d="M6.6 8.4a6.5 6.5 0 0 1 8.8-2.6"
        stroke="#FEF9C3"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.9"
      />
      {/* Crisp center emblem (4-point diamond star) */}
      <path
        d="M12 7.2c.4 2.2 1.2 3.4 3.4 4.2-2.2.8-3 2-3.4 4.2-.4-2.2-1.2-3.4-3.4-4.2 2.2-.8 3-2 3.4-4.2Z"
        fill="#B45309"
      />
      <path
        d="M12 8.3c.28 1.45.85 2.3 2.3 2.95-1.45.65-2.02 1.5-2.3 2.95-.28-1.45-.85-2.3-2.3-2.95 1.45-.65 2.02-1.5 2.3-2.95Z"
        fill="#FEF08A"
      />
    </svg>
  );
}
