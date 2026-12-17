/** @type {import('next').NextConfig} */
const nextConfig = {
  // pdf-parse must run in the Node runtime (it reads PDFs from buffers).
  serverExternalPackages: ['pdf-parse'],
  // Server actions carry PDF uploads to the ingestion pipeline.
  experimental: {
    serverActions: {
      bodySizeLimit: '30mb'
    }
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
          { key: 'X-DNS-Prefetch-Control', value: 'off' },
          // Clickjacking protection (frame-ancestors is the modern control;
          // X-Frame-Options covers legacy browsers).
          { key: 'X-Frame-Options', value: 'DENY' },
          // HSTS is only meaningful over HTTPS; browsers ignore it on http://
          // (localhost dev), and production is always HTTPS on Vercel.
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          {
            // CSP notes:
            // - 'unsafe-inline' script-src is required by Next.js hydration
            //   inline runtime scripts (no nonce streaming in this setup).
            // - unpkg.com serves the ElevenLabs help-widget script; the
            //   widget talks to api.elevenlabs.io over wss/https and embeds
            //   an iframe + audio - hence frame-src/connect-src/media-src.
            // - Supabase (REST, auth, realtime websocket, storage) is the
            //   only other remote origin the app talks to.
            // - object-src none + base-uri self + form-action self lock down
            //   plugin/object injection, base-tag hijacks and form exfil.
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' https://unpkg.com",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob:",
              "font-src 'self' data:",
              "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.elevenlabs.io wss://api.elevenlabs.io",
              "frame-src https://api.elevenlabs.io",
              "media-src 'self' blob: https://api.elevenlabs.io",
              "worker-src 'self' blob:",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
              'upgrade-insecure-requests'
            ].join('; ')
          }
        ]
      }
    ]
  }
}

export default nextConfig
