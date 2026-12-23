export function Brand() {
  return (
    <div className="wordmark" aria-label="Ordex Intelligence">
      <svg width="58" height="56" viewBox="0 0 58 56" aria-hidden="true">
        <defs>
          <linearGradient id="blue" x2="1" y2="1">
            <stop stopColor="#0754ff" />
            <stop offset="1" stopColor="#009bff" />
          </linearGradient>
          <linearGradient id="aqua" x2="1" y2="1">
            <stop stopColor="#00afff" />
            <stop offset="1" stopColor="#00e6d2" />
          </linearGradient>
        </defs>
        <path d="M12 13 25 0H46L57 11V31L44 44V18L39 12H30L12 30Z" fill="url(#blue)" />
        <path d="M0 24 12 11V37L17 43H27L44 26V43L32 55H11L0 44Z" fill="url(#aqua)" />
        <path d="m44 26 13-13v18L44 43Z" fill="#00bafd" />
        <path d="M12 13 25 0H46L34 12H30L12 30Z" fill="#075fff" />
        <path d="M0 24 12 11V30L0 42Z" fill="#00aaff" />
      </svg>
      <div>
        Ordex<small>Intelligence</small>
      </div>
    </div>
  );
}
