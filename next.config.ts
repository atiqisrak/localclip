import type { NextConfig } from 'next';

// Works on Next 15 (webpack) and Next 16 (Turbopack default).
const nextConfig: NextConfig = {
  output: 'export',
  reactStrictMode: true,
  images: { unoptimized: true },
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
    resolveAlias: {
      sharp: './src/lib/empty-module.ts',
      'onnxruntime-node': './src/lib/empty-module.ts',
    },
  },
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      sharp$: false,
      'onnxruntime-node$': false,
    };
    return config;
  },
};

export default nextConfig;
