import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

const nextConfig: NextConfig = {
  agentRules: false,
  serverExternalPackages: ['sharp', 'fontkit', '@myriaddreamin/typst-ts-node-compiler'],
  outputFileTracingIncludes: {
    '/api/**': ['./public/fonts/PEYDA-MEDIUM.TTF'],
    '/**': ['./public/fonts/*.ttf', './public/assets/*'],
  },
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname, '../../'),
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
