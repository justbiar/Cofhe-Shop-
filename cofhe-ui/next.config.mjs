/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  transpilePackages: ['@coral-xyz/anchor', '@solana/web3.js'],
};

export default nextConfig;