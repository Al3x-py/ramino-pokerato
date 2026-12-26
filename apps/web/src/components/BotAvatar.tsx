import type { BotAvatarConfig } from '@ramino/shared';

export function BotAvatar({
  config,
  name,
  size = 38
}: {
  config?: BotAvatarConfig;
  name: string;
  size?: number;
}) {
  const bg = config?.bg ?? '#065f46';
  const skin = config?.skin ?? '#eac09d';
  const hair = config?.hair ?? '#292524';
  const shirt = config?.shirt ?? '#fbbf24';
  const hairStyle = config?.hairStyle ?? 0;
  const accessory = config?.accessory ?? 'none';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={`Avatar di ${name}`}
      style={{
        borderRadius: '50%',
        border: '1.5px solid rgba(251, 191, 36, 0.55)',
        flexShrink: 0,
        background: bg
      }}
    >
      <circle cx="32" cy="32" r="32" fill={bg} />
      {/* Shoulders */}
      <ellipse cx="32" cy="59" rx="20" ry="13" fill={shirt} />
      {/* Neck */}
      <rect x="27" y="42" width="10" height="8" rx="3" fill={skin} />
      {/* Head */}
      <circle cx="32" cy="31" r="14" fill={skin} />
      {/* Hair variations */}
      {hairStyle === 0 && <path d="M18 30 Q20 14 32 14 Q44 14 46 30 Q40 22 32 23 Q24 22 18 30 Z" fill={hair} />}
      {hairStyle === 1 && <path d="M16 34 Q17 12 32 12 Q47 12 48 34 L45 43 Q43 26 32 24 Q21 26 19 43 Z" fill={hair} />}
      {hairStyle === 2 && <path d="M19 26 Q32 13 45 26 Q39 19 32 20 Q25 19 19 26 Z" fill={hair} />}
      {hairStyle === 3 && <circle cx="32" cy="18" r="8" fill={hair} />}
      {hairStyle === 4 && <path d="M17 29 Q24 11 42 16 Q47 22 46 30 Q35 20 17 29 Z" fill={hair} />}
      {/* Eyes */}
      <circle cx="27" cy="31" r="1.9" fill="#1c1917" />
      <circle cx="37" cy="31" r="1.9" fill="#1c1917" />
      {/* Mouth */}
      {config?.expression === 'smile' || config?.expression === 'bold' ? (
        <path d="M26 38 Q32 43 38 38" fill="none" stroke="#7c2d12" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <path d="M28 38 Q32 40 36 38" fill="none" stroke="#7c2d12" strokeWidth="1.8" strokeLinecap="round" />
      )}
      {/* Accessories */}
      {accessory === 'glasses' && (
        <g fill="none" stroke="#1f2937" strokeWidth="1.8">
          <rect x="22" y="27" width="9" height="7" rx="2" />
          <rect x="33" y="27" width="9" height="7" rx="2" />
          <line x1="31" y1="30" x2="33" y2="30" />
        </g>
      )}
      {accessory === 'sunglasses' && (
        <g fill="#0f172a" stroke="#fbbf24" strokeWidth="1">
          <rect x="21" y="27" width="10" height="7" rx="2.5" />
          <rect x="33" y="27" width="10" height="7" rx="2.5" />
          <line x1="31" y1="30" x2="33" y2="30" strokeWidth="1.6" />
        </g>
      )}
      {accessory === 'hat' && (
        <g>
          <ellipse cx="32" cy="19" rx="18" ry="3.5" fill="#111827" />
          <rect x="21" y="9" width="22" height="10" rx="4" fill="#1f2937" />
          <rect x="21" y="16" width="22" height="2.5" fill="#fbbf24" />
        </g>
      )}
      {accessory === 'bowtie' && (
        <path d="M25 50 L32 53 L39 50 L39 56 L32 53 L25 56 Z" fill="#dc2626" />
      )}
    </svg>
  );
}
