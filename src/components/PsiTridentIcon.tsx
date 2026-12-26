import * as React from 'react';

export const PsiTridentIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path d="M32 4L37 14H33.8V56H30.2V14H27L32 4Z" fill="currentColor" />
    <path d="M14 10L19 20H15.8V28C15.8 33.4 20.6 36.8 30.2 37.2V40.8C18.4 40.3 12.2 35.6 12.2 28V20H9L14 10Z" fill="currentColor" />
    <path d="M50 10L45 20H48.2V28C48.2 33.4 43.4 36.8 33.8 37.2V40.8C45.6 40.3 51.8 35.6 51.8 28V20H55L50 10Z" fill="currentColor" />
    <rect x="26" y="42" width="12" height="3" rx="1" fill="currentColor" />
    <path d="M32 61L28.5 55H35.5L32 61Z" fill="currentColor" />
  </svg>
);
