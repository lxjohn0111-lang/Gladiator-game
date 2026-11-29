import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// `vite build` produces the CrazyGames upload (dist/).
// `vite build --mode artifact` produces a standalone preview (dist-artifact/): no SDK, Google-hosted fonts.
export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    base: './',
    define: { 'import.meta.env.VITE_ARTIFACT': JSON.stringify(artifact) },
    resolve: {
      alias: artifact ? [{ find: /^\.\/ui\/fonts\.css$/, replacement: fileURLToPath(new URL('./src/ui/no-fonts.css', import.meta.url)) }] : [],
    },
    build: {
      outDir: artifact ? 'dist-artifact' : 'dist',
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 1500,
      target: 'es2020',
    },
    server: { host: true },
  };
});
