import React from 'react';

interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = '' }: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="28" height="28" rx="8" fill="#111520" stroke="rgba(255,255,255,0.12)" />
        <path
          d="M7 9.5C7 8.39543 7.89543 7.5 9 7.5H12.5V20.5H9C7.89543 20.5 7 19.6046 7 18.5V9.5Z"
          fill="#2DD4BF"
        />
        <path
          d="M15.5 7.5H19C20.1046 7.5 21 8.39543 21 9.5V18.5C21 19.6046 20.1046 20.5 19 20.5H15.5V7.5Z"
          fill="#A78BFA"
          fillOpacity="0.88"
        />
        <line x1="14" y1="5" x2="14" y2="23" stroke="#07090E" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="font-display text-lg font-bold tracking-tight text-white">RoomSplit</span>
    </span>
  );
}
