// Loads the project's root .env (one level up), so the panel uses the same DATABASE_URL and secrets as the scripts.
// Variables already set (for example by Coolify) win. On Coolify there is no root .env; the app's environment is used.
import { existsSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const here = dirname(fileURLToPath(import.meta.url));
const rootEnv = join(here, '..', '.env');
if (existsSync(rootEnv)) {
  for (const line of readFileSync(rootEnv, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[2].trim() !== '' && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim();
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: here,
  serverExternalPackages: ['pg'],
  experimental: { serverActions: { bodySizeLimit: '12mb' } },   // patient file uploads (10 MB + form fields)
};

export default nextConfig;
