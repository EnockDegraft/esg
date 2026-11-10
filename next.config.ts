import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // These use Node APIs (and pdfkit reads its font files from disk); keep them out of the bundler.
  serverExternalPackages: ['ldapts', 'mysql2', 'pdfkit', 'nodemailer'],
  experimental: {
    // Middleware buffers request bodies; uploads are up to 10 MB plus form-data overhead.
    middlewareClientMaxBodySize: '11mb',
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
