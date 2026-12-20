interface AgniLogoProps {
  size?: number;
  className?: string;
}

export function AgniLogo({ size = 28, className = '' }: AgniLogoProps) {
  const gradOuter = `agni-flame-outer-${size}`;
  const gradInner = `agni-flame-inner-${size}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Agni fire logo"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={gradOuter} x1="18" y1="2" x2="18" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="48%" stopColor="#F97316" />
          <stop offset="100%" stopColor="#DC2626" />
        </linearGradient>
        <linearGradient id={gradInner} x1="18" y1="14" x2="18" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF3C7" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <path
        d="M18.6 2.5C18.6 2.5 23.8 7.7 23.8 12.8C23.8 14.3 23.2 15.6 22.3 16.6C24.8 15.1 26.2 12.5 26.4 9.8C29.3 13 31 17.2 31 21.1C31 28.2 25.2 33.5 18 33.5C10.8 33.5 5 28.2 5 21.1C5 14.9 9.5 10.6 13.7 7.1C15.8 5.4 17.6 3.7 18.6 2.5Z"
        fill={`url(#${gradOuter})`}
      />
      <path
        d="M18.2 15.2C18.2 15.2 21.4 18.2 21.4 21.4C21.4 22.4 21 23.3 20.4 24C21.8 23.1 22.6 21.7 22.8 20.2C24.1 21.9 24.8 23.8 24.8 25.6C24.8 29.4 21.7 32.1 18 32.1C14.3 32.1 11.2 29.4 11.2 25.6C11.2 22 14.2 19.3 16.5 17.1C17.2 16.4 17.8 15.8 18.2 15.2Z"
        fill={`url(#${gradInner})`}
      />
    </svg>
  );
}
