import { fileURLToPath } from 'node:url';
export default {
  outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)),
  images: { unoptimized: true },
  env: { ORDEX_HOSTED: process.env.NETLIFY === 'true' ? '1' : '0' },
  productionBrowserSourceMaps: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; connect-src 'self'",
          },
        ],
      },
    ];
  },
  poweredByHeader: false,
  experimental: { cpus: 1 },
  eslint: { ignoreDuringBuilds: true },
};
