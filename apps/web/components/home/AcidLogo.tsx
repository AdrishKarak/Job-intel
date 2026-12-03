import React from "react";

interface AcidLogoProps {
  size?: number;
  inverted?: boolean;
}

export function AcidLogo({ size = 40, inverted = false }: AcidLogoProps) {
  const bg = inverted ? "#D2E823" : "#09090B";
  const fg = inverted ? "#09090B" : "#D2E823";
  const accent = inverted ? "#09090B" : "#F8F4E8";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Hard offset shadow block */}
      <rect x="4" y="4" width="38" height="38" rx="10" fill="#09090B" />
      {/* Primary Neo-Brutalist badge */}
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="10"
        fill={bg}
        stroke="#09090B"
        strokeWidth="2.2"
      />
      {/* Radar target ring */}
      <circle
        cx="20"
        cy="20"
        r="10.5"
        stroke={accent}
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      {/* Upward intelligence spark / trajectory arrow */}
      <path
        d="M13 25L20 18L23.5 21.5L28.5 14.5M28.5 14.5H23.5M28.5 14.5V19.5"
        stroke={fg}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Active pulse node */}
      <circle cx="13" cy="25" r="2.2" fill={fg} />
    </svg>
  );
}
