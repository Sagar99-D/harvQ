import React from 'react';

export const TitleLockup: React.FC = () => {
  return (
    <svg
      viewBox="0 0 540 185"
      className="w-full max-w-[490px] h-auto drop-shadow-[0_10px_22px_rgba(68,38,8,0.28)]"
      role="img"
      aria-label="Harvest Drive"
    >
      {/* Warm wooden sign backing */}
      <rect
        x="24"
        y="34"
        width="492"
        height="132"
        rx="28"
        fill="#FFFBEB"
        stroke="#78350F"
        strokeWidth="7"
      />
      <rect
        x="34"
        y="44"
        width="472"
        height="112"
        rx="21"
        fill="#FEF3C7"
        stroke="#F59E0B"
        strokeWidth="3"
      />

      {/* Left decorative corn cob */}
      <g transform="translate(64, 96) rotate(-14)">
        <ellipse cx="0" cy="4" rx="16" ry="28" fill="#5CA634" />
        <ellipse cx="-8" cy="10" rx="9" ry="20" transform="rotate(-18)" fill="#4B8E28" />
        <ellipse cx="8" cy="10" rx="9" ry="20" transform="rotate(18)" fill="#4B8E28" />
        <ellipse cx="0" cy="-4" rx="11" ry="23" fill="#F59E0B" />
        <ellipse cx="-2" cy="-6" rx="7" ry="18" fill="#FACC15" />
        <circle cx="-3" cy="-12" r="2.2" fill="#FEF08A" />
        <circle cx="2" cy="-4" r="2.2" fill="#FEF08A" />
        <circle cx="-2" cy="4" r="2.2" fill="#FEF08A" />
      </g>

      {/* Right mini red harvester emblem */}
      <g transform="translate(466, 98)">
        <rect x="-26" y="-12" width="40" height="26" rx="7" fill="#DC2626" stroke="#7F1D1D" strokeWidth="3" />
        <rect x="-22" y="-8" width="14" height="18" rx="3" fill="#FACC15" />
        <rect x="-4" y="-8" width="13" height="18" rx="3" fill="#38BDF8" />
        <rect x="14" y="-19" width="10" height="40" rx="3" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="2.5" />
        <line x1="21" y1="-16" x2="21" y2="18" stroke="#FFFBEB" strokeWidth="2.5" strokeDasharray="5 4" />
      </g>

      {/* Title Typography */}
      <text
        x="266"
        y="92"
        textAnchor="middle"
        fill="#B91C1C"
        stroke="#78350F"
        strokeWidth="6"
        paintOrder="stroke"
        fontSize="48"
        fontWeight="900"
        letterSpacing="1.5"
        style={{ fontFamily: 'ui-rounded, "SF Pro Rounded", "Trebuchet MS", system-ui, sans-serif' }}
      >
        HARVEST
      </text>
      <text
        x="266"
        y="142"
        textAnchor="middle"
        fill="#F59E0B"
        stroke="#78350F"
        strokeWidth="5.5"
        paintOrder="stroke"
        fontSize="40"
        fontWeight="900"
        letterSpacing="5"
        style={{ fontFamily: 'ui-rounded, "SF Pro Rounded", "Trebuchet MS", system-ui, sans-serif' }}
      >
        DRIVE
      </text>
    </svg>
  );
};
