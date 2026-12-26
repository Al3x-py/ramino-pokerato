import { useId } from 'react';

export type ChipColor =
  | 'emerald'
  | 'sapphire'
  | 'amber'
  | 'ruby'
  | 'amethyst'
  | 'crimson'
  | 'gold'
  | 'obsidian';

export interface CasinoChipIconProps {
  size?: number;
  color?: ChipColor;
  label?: string;
  className?: string;
}

interface ChipPalette {
  base: string;
  deep: string;
  stripe: string;
  center: string;
}

const CHIP_PALETTES: Record<ChipColor, ChipPalette> = {
  emerald: {
    base: '#10b981',
    deep: '#064e3b',
    stripe: '#ecfdf5',
    center: '#042f24',
  },
  sapphire: {
    base: '#0ea5e9',
    deep: '#0c4a6e',
    stripe: '#f0f9ff',
    center: '#082f49',
  },
  amber: {
    base: '#f59e0b',
    deep: '#78350f',
    stripe: '#fffbeb',
    center: '#451a03',
  },
  ruby: {
    base: '#e11d48',
    deep: '#881337',
    stripe: '#fff1f2',
    center: '#4c0519',
  },
  amethyst: {
    base: '#8b5cf6',
    deep: '#4c1d95',
    stripe: '#f5f3ff',
    center: '#2e1065',
  },
  crimson: {
    base: '#dc2626',
    deep: '#7f1d1d',
    stripe: '#fef2f2',
    center: '#450a0a',
  },
  gold: {
    base: '#fbbf24',
    deep: '#92400e',
    stripe: '#fef9c3',
    center: '#451a03',
  },
  obsidian: {
    base: '#334155',
    deep: '#0f172a',
    stripe: '#e2e8f0',
    center: '#020617',
  },
};

const STRIPE_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

export function CasinoChipIcon({
  size = 24,
  color = 'emerald',
  label,
  className,
}: CasinoChipIconProps) {
  const uid = useId().replace(/:/g, '');
  const palette = CHIP_PALETTES[color];

  const outerGradId = `chip-outer-${uid}`;
  const goldGradId = `chip-gold-${uid}`;
  const innerGradId = `chip-inner-${uid}`;
  const clipId = `chip-clip-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className ? `casino-chip-icon ${className}` : 'casino-chip-icon'}
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      <defs>
        <radialGradient id={outerGradId} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor={palette.base} />
          <stop offset="70%" stopColor={palette.deep} />
          <stop offset="100%" stopColor="#04120d" />
        </radialGradient>

        <linearGradient id={goldGradId} x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="45%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>

        <radialGradient id={innerGradId} cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor={palette.deep} />
          <stop offset="100%" stopColor={palette.center} />
        </radialGradient>

        <clipPath id={clipId}>
          <circle cx="32" cy="32" r="29" />
        </clipPath>
      </defs>

      {/* Outer disc */}
      <circle cx="32" cy="32" r="29" fill={`url(#${outerGradId})`} />

      {/* 8 radial edge stripes clipped to the chip rim */}
      <g clipPath={`url(#${clipId})`}>
        {STRIPE_ANGLES.map((angle) => (
          <rect
            key={angle}
            x="29"
            y="1"
            width="6"
            height="10"
            rx="1.2"
            fill={palette.stripe}
            opacity="0.92"
            transform={`rotate(${angle} 32 32)`}
          />
        ))}
      </g>

      {/* Outer dark bevel */}
      <circle cx="32" cy="32" r="29" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />

      {/* Dark inner rim */}
      <circle cx="32" cy="32" r="21.5" fill="#071912" stroke="rgba(0,0,0,0.55)" strokeWidth="1.5" />

      {/* Metallic gold ring */}
      <circle cx="32" cy="32" r="19.5" stroke={`url(#${goldGradId})`} strokeWidth="2.2" />

      {/* Center medallion */}
      <circle cx="32" cy="32" r="16.5" fill={`url(#${innerGradId})`} />
      <circle
        cx="32"
        cy="32"
        r="14.5"
        stroke="rgba(251, 191, 36, 0.35)"
        strokeWidth="0.9"
        strokeDasharray="2 2"
      />

      {label ? (
        <text
          x="32"
          y="32"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#fef3c7"
          fontSize={label.length > 3 ? '9' : label.length > 2 ? '10.5' : '12.5'}
          fontWeight="800"
          letterSpacing="-0.02em"
        >
          {label}
        </text>
      ) : (
        /* Subtle Monte Carlo crown emblem */
        <path
          d="M23 37.5H41V39.5H23V37.5ZM23.5 35.5L22 27.5L27.5 31L32 24.5L36.5 31L42 27.5L40.5 35.5H23.5Z"
          fill={`url(#${goldGradId})`}
        />
      )}
    </svg>
  );
}
