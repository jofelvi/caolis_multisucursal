import type { NextConfig } from 'next';

const nextConfig: NextConfig & { eslint?: { ignoreDuringBuilds?: boolean } } = {
  // Generar bundle standalone para deployment en VPS (PM2 + nginx).
  // Produce .next/standalone/server.js autocontenido con solo las deps usadas.
  output: 'standalone',

  // En monorepo pnpm, standalone necesita saber el root del workspace para
  // colectar correctamente symlinks de node_modules.
  outputFileTracingRoot: process.cwd(),

  images: {
    // VPS tiene disco y CPU libre → activar optimizer (sirve WebP/AVIF con resize
    // automatico y cache en .next/cache/images). Reduce bandwidth del navegador
    // y el egress de Firebase una sola vez por variante+ttl.
    formats: ['image/avif', 'image/webp'],
    // TTL del cache de imagenes optimizadas en el VPS (1 semana)
    minimumCacheTTL: 60 * 60 * 24 * 7,
    // Tamanos tipicos que usamos en UI (cards 48-128, previews hasta 640, hero 1200)
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [64, 96, 128, 256, 384],
    remotePatterns: [
      // Firebase Storage — cualquier bucket (arena + caolis + futuros clientes)
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
        port: '',
        pathname: '/v0/b/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      // API uploads: arena y caolis
      {
        protocol: 'https',
        hostname: 'arena-api.odincodex.com',
        pathname: '/uploads/**',
      },
      {
        protocol: 'https',
        hostname: 'caolis-api.odincodex.com',
        pathname: '/uploads/**',
      },
      // IP directa del VPS (dev local apuntando al VPS sin DNS)
      {
        protocol: 'http',
        hostname: '147.93.183.76',
        pathname: '/uploads/**',
      },
    ],
  },

  // TypeScript configuration
  typescript: {
    ignoreBuildErrors: true,
  },

  // ESLint configuration
  eslint: {
    ignoreDuringBuilds: true,
  },

  };

export default nextConfig;
