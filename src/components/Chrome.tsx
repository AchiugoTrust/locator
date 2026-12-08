import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function Compass() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M16 4.2 L19.2 16 L16 13.7 L12.8 16 Z" fill="#d9772c" />
      <path d="M16 27.8 L12.8 16 L16 18.3 L19.2 16 Z" fill="currentColor" />
    </svg>
  );
}

export function Brand() {
  return (
    <Link to="/" className="brand">
      <Compass />
      <span>Locator</span>
    </Link>
  );
}

export function TopBar({ children }: { children?: ReactNode }) {
  return (
    <header className="topbar">
      <Brand />
      <div className="topbar-actions">{children}</div>
    </header>
  );
}
