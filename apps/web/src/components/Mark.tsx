export default function Mark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="shiksha-aurora" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2FE0CE" />
          <stop offset="55%" stopColor="#8C9BFF" />
          <stop offset="100%" stopColor="#F18FD3" />
        </linearGradient>
      </defs>
      <path d="M3 6.2c3.2-1.6 6.4-1.6 9 .2v12.9c-2.6-1.8-5.8-1.8-9-.2z" fill="url(#shiksha-aurora)" />
      <path d="M21 6.2c-3.2-1.6-6.4-1.6-9 .2v12.9c2.6-1.8 5.8-1.8 9-.2z" fill="url(#shiksha-aurora)" opacity="0.55" />
    </svg>
  );
}
