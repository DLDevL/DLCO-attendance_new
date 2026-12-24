/*
 * Browsers can't run .jsx, so this compiles every page in frontend/assets/js/pages/*.jsx
 * into one file: frontend/assets/js/build/react-pages.js. Run it after editing a .jsx file:
 *
 *   npm run jsx          (once)
 *   npm run jsx:watch    (again on every save)
 */
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const JS = path.join(__dirname, '../frontend/assets/js');
const outfile = path.join(JS, 'build/react-pages.js');
const pages = fs.readdirSync(path.join(JS, 'pages')).filter((f) => f.endsWith('.jsx'));

// The app's plain .js modules hold shared state (login, data), so import them instead of copying them in.
const keepJsSeparate = {
  name: 'keep-js-separate',
  setup(build) {
    build.onResolve({ filter: /^\.\.?\/.*\.js$/ }, (args) => ({
      path: '../' + path.relative(JS, path.resolve(args.resolveDir, args.path)).replace(/\\/g, '/'),
      external: true
    }));
  }
};

const options = {
  stdin: {
    contents: pages.map((f) => `export { default as ${JSON.stringify(f.replace('.jsx', ''))} } from './pages/${f}';`).join('\n'),
    resolveDir: JS
  },
  outfile,
  bundle: true,
  format: 'esm',
  charset: 'utf8',
  banner: { js: '/* Generated from the .jsx files by `npm run jsx` (in backend/). Do not edit. */' },
  plugins: [keepJsSeparate],
  logLevel: 'info'
};

(async () => {
  if (process.argv.includes('--watch')) await (await esbuild.context(options)).watch();
  else await esbuild.build(options);
})().catch(() => process.exit(1));
