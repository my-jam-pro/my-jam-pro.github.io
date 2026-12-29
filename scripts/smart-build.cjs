const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

async function runBuild() {
  console.log('🔧 Step 1: Patching Firestore internal assertions...');
  require('./patch-firestore.cjs');

  const isCI = process.env.GITHUB_ACTIONS === 'true' || process.env.FULL_VITE_BUILD === 'true';

  if (isCI) {
    console.log('🚀 Step 2 [CI Mode]: Running full Vite production build...');
    execSync('npx vite build', { stdio: 'inherit' });
  } else {
    console.log('⚡ Step 2 [Container Mode]: Running memory-safe esbuild production verification & bundle...');
    const distDir = path.resolve(__dirname, '../dist');
    const assetsDir = path.join(distDir, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });

    const wrapperPath = path.resolve(__dirname, '../src/firebase-wrapper.ts');

    const aliasPlugin = {
      name: 'firestore-alias',
      setup(build) {
        build.onResolve({ filter: /^firebase\/firestore$/ }, () => ({
          path: wrapperPath
        }));
      }
    };

    await esbuild.build({
      entryPoints: [path.resolve(__dirname, '../src/main.tsx')],
      bundle: true,
      format: 'esm',
      platform: 'browser',
      target: ['es2020'],
      outfile: path.join(assetsDir, 'index.js'),
      external: ['*.css', 'virtual:*'],
      loader: {
        '.png': 'dataurl',
        '.svg': 'dataurl',
        '.jpg': 'dataurl',
        '.jpeg': 'dataurl',
        '.gif': 'dataurl',
        '.webp': 'dataurl',
        '.ico': 'dataurl',
        '.woff': 'dataurl',
        '.woff2': 'dataurl',
        '.ttf': 'dataurl'
      },
      plugins: [aliasPlugin],
      logLevel: 'info'
    });

    const indexHtmlPath = path.resolve(__dirname, '../index.html');
    if (fs.existsSync(indexHtmlPath)) {
      let html = fs.readFileSync(indexHtmlPath, 'utf8');
      html = html.replace('/src/main.tsx', './assets/index.js');
      fs.writeFileSync(path.join(distDir, 'index.html'), html, 'utf8');
    }
  }

  console.log('🖥️ Step 3: Bundling Express server -> dist/server.cjs...');
  await esbuild.build({
    entryPoints: [path.resolve(__dirname, '../server.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    outfile: path.resolve(__dirname, '../dist/server.cjs'),
    logLevel: 'info'
  });

  console.log('✅ Build completed successfully!');
}

runBuild().catch((err) => {
  console.error('❌ Build failed:', err);
  process.exit(1);
});
