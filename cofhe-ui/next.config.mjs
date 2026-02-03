import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const workspaceRoot = path.resolve(__dirname, '..');

/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: false,
    outputFileTracingRoot: workspaceRoot,
    
    // Build optimizasyonları
    swcMinify: true,
    
    // Turbopack için boş config (Next.js 16 uyumluluk)
    turbopack: {},
    
    // Gereksiz modülleri dışla
    transpilePackages: ['@coral-xyz/anchor', '@solana/web3.js'],
    
    webpack: (config, { isServer }) => {
        config.experiments = {
            ...config.experiments,
            asyncWebAssembly: true,
            layers: true,
        };
        
        // Client-side için gereksiz node modüllerini dışla
        if (!isServer) {
            config.resolve.fallback = {
                ...config.resolve.fallback,
                fs: false,
                net: false,
                tls: false,
                crypto: false,
            };
        }
        
        // Cache'i optimize et
        config.cache = {
            type: 'filesystem',
            buildDependencies: {
                config: [__filename],
            },
        };
        
        return config;
    },
};

export default nextConfig;