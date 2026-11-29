import { build as viteBuild } from 'vite';
import * as esbuild from 'esbuild';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const watch = process.argv.includes('--watch');

await viteBuild({
  configFile: resolve(root, 'vite.config.ts'),
  mode: watch ? 'development' : 'production',
});

const contentConfig = {
  entryPoints: [resolve(root, 'src/content/index.tsx')],
  bundle: true,
  format: 'iife',
  target: 'chrome116',
  outfile: resolve(root, 'dist/content.js'),
  minify: !watch,
  define: {
    'process.env.NODE_ENV': JSON.stringify(watch ? 'development' : 'production'),
  },
  loader: {
    '.css': 'css',
  },
};

if (watch) {
  const ctx = await esbuild.context(contentConfig);
  await ctx.watch();
  console.log('Watching content script...');
} else {
  await esbuild.build(contentConfig);
}
