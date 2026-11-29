import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build` produces the CrazyGames upload: ONE self-contained dist/index.html
// (scripts, styles and fonts inlined), because portals may only serve the html file.
// `vite build --mode artifact` produces a standalone preview (dist-artifact/): no SDK, Google-hosted fonts.
export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    base: './',
    define: { 'import.meta.env.VITE_ARTIFACT': JSON.stringify(artifact) },
    plugins: artifact ? [] : [viteSingleFile({ removeViteModuleLoader: true })],
    resolve: {
      alias: artifact ? [{ find: /^\.\/ui\/fonts\.css$/, replacement: fileURLToPath(new URL('./src/ui/no-fonts.css', import.meta.url)) }] : [],
    },
    build: {
      outDir: artifact ? 'dist-artifact' : 'dist',
      assetsInlineLimit: artifact ? 0 : 100000000,
      cssCodeSplit: artifact,
      chunkSizeWarningLimit: 2500,
      target: 'es2020',
    },
    server: { host: true },
  };
});
