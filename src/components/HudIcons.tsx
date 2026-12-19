import type { WeaponId } from '../game/types';

export function TitleLogoSvg({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 420 120"
      className={className}
      role="img"
      aria-label="Star Vanguard"
      fill="none"
    >
      {/* Outer wing crest */}
      <path
        d="M12 42 L68 20 L108 32 L126 16 L294 16 L312 32 L352 20 L408 42 L374 62 L326 56 L300 100 L120 100 L94 56 L46 62 Z"
        fill="#081410"
        fillOpacity="0.9"
        stroke="#2f5c4b"
        strokeWidth="2"
      />
      <path
        d="M28 43 L70 27 L106 38 L128 22 L292 22 L314 38 L350 27 L392 43"
        stroke="#38f29c"
        strokeWidth="2"
        strokeOpacity="0.85"
      />
      {/* Top tactical diamond emblem */}
      <polygon points="210,8 224,20 210,32 196,20" fill="#38f29c" stroke="#06140e" strokeWidth="2" />
      {/* Typography */}
      <text
        x="210"
        y="64"
        textAnchor="middle"
        fill="#e9fff4"
        fontFamily="Chakra Petch, sans-serif"
        fontWeight="700"
        fontSize="40"
        letterSpacing="6"
      >
        STAR
      </text>
      <text
        x="210"
        y="91"
        textAnchor="middle"
        fill="#38f29c"
        fontFamily="Chakra Petch, sans-serif"
        fontWeight="700"
        fontSize="26"
        letterSpacing="7"
      >
        VANGUARD
      </text>
      {/* Bottom trim ticks */}
      <line x1="138" y1="106" x2="282" y2="106" stroke="#38f29c" strokeWidth="2" strokeOpacity="0.7" />
      <rect x="198" y="103" width="24" height="6" fill="#0b1f17" stroke="#38f29c" strokeWidth="1.2" />
    </svg>
  );
}

export function WeaponIcon({ id, color }: { id: WeaponId; color: string }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none" aria-hidden="true">
      {id === 'machine_gun' && (
        <>
          <rect x="6" y="4" width="3" height="15" rx="1" fill={color} stroke="#05130d" strokeWidth="1.2" />
          <rect x="15" y="4" width="3" height="15" rx="1" fill={color} stroke="#05130d" strokeWidth="1.2" />
          <path d="M4 17h16" stroke={color} strokeWidth="1.8" strokeOpacity="0.75" />
        </>
      )}
      {id === 'laser' && (
        <>
          <rect x="10" y="2" width="4" height="20" fill={color} />
          <path d="M6 12h12M8 7l8 10M16 7l-8 10" stroke="#e9fff8" strokeWidth="1.2" strokeOpacity="0.6" />
        </>
      )}
      {id === 'homing' && (
        <>
          <path d="M12 3l4 6v8l-4 3-4-3V9l4-6z" fill={color} stroke="#07120e" strokeWidth="1.2" />
          <path d="M6 14l2-2M18 14l-2-2" stroke={color} strokeWidth="2" />
        </>
      )}
      {id === 'plasma' && (
        <>
          <circle cx="12" cy="12" r="7" fill={color} fillOpacity="0.3" stroke={color} strokeWidth="2" />
          <circle cx="12" cy="12" r="3.2" fill="#e6ffff" />
        </>
      )}
      {id === 'spread' && (
        <>
          <path d="M12 19V5M12 19L5 7M12 19L19 7" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="5" cy="7" r="1.8" fill={color} />
          <circle cx="12" cy="5" r="1.8" fill={color} />
          <circle cx="19" cy="7" r="1.8" fill={color} />
        </>
      )}
      {id === 'electric' && (
        <path
          d="M14 2L6 13h5l-2 9 9-11h-5l1-9z"
          fill={color}
          stroke="#06141a"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      )}
      {id === 'nova' && (
        <>
          <circle cx="12" cy="12" r="8" stroke={color} strokeWidth="1.8" strokeDasharray="3 2" />
          <polygon points="12,4 14.5,9.5 20,12 14.5,14.5 12,20 9.5,14.5 4,12 9.5,9.5" fill={color} />
        </>
      )}
    </svg>
  );
}

export function ShipLifePip({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
      <path
        d="M12 2L17 12L21 18L15 16L12 21L9 16L3 18L7 12L12 2Z"
        fill={filled ? '#38f29c' : 'rgba(20, 42, 34, 0.45)'}
        stroke={filled ? '#9effd0' : '#26473b'}
        strokeWidth="1.4"
      />
    </svg>
  );
}
