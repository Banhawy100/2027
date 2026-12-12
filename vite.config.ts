import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'inject-pwa-precache',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const swPath = path.resolve(distDir, 'sw.js');
          if (!fs.existsSync(distDir) || !fs.existsSync(swPath)) {
            return;
          }

          const collectAssets = (dir: string): string[] => {
            const entries = fs.readdirSync(dir, {withFileTypes: true});
            const urls: string[] = [];
            for (const entry of entries) {
              const fullPath = path.join(dir, entry.name);
              if (entry.isDirectory()) {
                urls.push(...collectAssets(fullPath));
              } else {
                const rel = path
                  .relative(distDir, fullPath)
                  .split(path.sep)
                  .join('/');
                if (rel === 'sw.js' || rel.endsWith('.map')) {
                  continue;
                }
                if (
                  /\.(html|js|css|png|svg|ico|woff|woff2|json|webp)$/i.test(
                    entry.name
                  )
                ) {
                  urls.push(`/${rel}`);
                }
              }
            }
            return urls;
          };

          const precacheList = Array.from(
            new Set(['/', '/index.html', ...collectAssets(distDir)])
          );
          const buildVersion = `quality-pwa-${Date.now()}`;
          let swContent = fs.readFileSync(swPath, 'utf8');
          swContent = swContent.replace(
            /'__PWA_CACHE_VERSION__'/g,
            JSON.stringify(buildVersion)
          );
          swContent = swContent.replace(
            /\/\*__PWA_PRECACHE_ASSETS_START__\*\/[\s\S]*?\/\*__PWA_PRECACHE_ASSETS_END__\*\//,
            JSON.stringify(precacheList, null, 2)
          );
          fs.writeFileSync(swPath, swContent, 'utf8');
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
