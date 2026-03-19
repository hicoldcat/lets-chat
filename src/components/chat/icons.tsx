export function LogoIcon() {
  return (
    <svg viewBox="0 0 28 28" className="h-7 w-7" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="26" height="26" rx="8" fill="url(#logo-bg)" />
      <path d="M6.3 8.4h12.8a3 3 0 0 1 3 3v4.2a3 3 0 0 1-3 3h-4.4l-3.2 2.6v-2.6H6.3a3 3 0 0 1-3-3v-4.2a3 3 0 0 1 3-3Z" fill="#ffffff" />
      <circle cx="10.4" cy="13.5" r="1.1" fill="#6366f1" />
      <circle cx="14" cy="13.5" r="1.1" fill="#06b6d4" />
      <circle cx="17.6" cy="13.5" r="1.1" fill="#f59e0b" />
      <path d="M21.8 6.3 24.2 4l-.8 3.1L26 9l-3 .5-.8 3-1.4-2.7-3 .4 2-2.3-1.4-2.8 2.8 1.2Z" fill="#fde047" />
      <defs>
        <linearGradient id="logo-bg" x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fb7185" />
          <stop offset="0.55" stopColor="#f59e0b" />
          <stop offset="1" stopColor="#facc15" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-5 w-5" aria-hidden="true">
      <path d="M10.3 3.1a1.6 1.6 0 0 1 3.4 0l.2 1a7.8 7.8 0 0 1 1.8.8l.9-.6a1.6 1.6 0 0 1 2.3.5l.8 1.4a1.6 1.6 0 0 1-.4 2.1l-.7.6c.1.6.2 1.2.2 1.8s-.1 1.2-.2 1.8l.7.6a1.6 1.6 0 0 1 .4 2.1l-.8 1.4a1.6 1.6 0 0 1-2.3.5l-.9-.6a7.8 7.8 0 0 1-1.8.8l-.2 1a1.6 1.6 0 0 1-3.4 0l-.2-1a7.8 7.8 0 0 1-1.8-.8l-.9.6a1.6 1.6 0 0 1-2.3-.5l-.8-1.4a1.6 1.6 0 0 1 .4-2.1l.7-.6A7.8 7.8 0 0 1 5 12c0-.6.1-1.2.2-1.8l-.7-.6a1.6 1.6 0 0 1-.4-2.1l.8-1.4a1.6 1.6 0 0 1 2.3-.5l.9.6a7.8 7.8 0 0 1 1.8-.8l.2-1Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

export function RefreshIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true">
      <path d="M20 4v6h-6" />
      <path d="M4 20v-6h6" />
      <path d="M19 14a7 7 0 0 1-12 3l-3 3" />
      <path d="M5 10a7 7 0 0 1 12-3l3-3" />
    </svg>
  );
}
