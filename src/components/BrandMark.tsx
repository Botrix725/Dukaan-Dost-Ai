import React from 'react';

interface BrandMarkProps {
  size?: number;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ size = 36 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="18" fill="#7C6AE6" />
      <rect x="17" y="14" width="30" height="36" rx="8" fill="#FAF8F4" />
      <rect x="28" y="21" width="8" height="13" rx="4" fill="#7C6AE6" />
      <path
        d="M25 30.5C25 34.37 28.13 37.5 32 37.5C35.87 37.5 39 34.37 39 30.5"
        stroke="#7C6AE6"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M32 37.5V43M27.5 43H36.5"
        stroke="#7C6AE6"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="45" cy="19" r="4" fill="#F7EAB8" />
    </svg>
  );
};
