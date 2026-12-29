import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
  return {
    base: mode === 'production' ? './' : '/',
    plugins: [react(), tailwindcss()],
    resolve: {
      dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
      alias: {
        '@': path.resolve(__dirname, '.'),
        'firebase/firestore': path.resolve(__dirname, './src/firebase-wrapper.ts'),
      },
    },
    optimizeDeps: {
      entries: ['index.html', 'src/main.tsx', 'src/App.tsx', 'src/components/SuperAdmin.tsx'],
      exclude: ['firebase/firestore'],
      include: [
        'react',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-dom',
        'react-dom/client',
        'react-is',
        'react-router-dom',
        'react-joyride',
        'react-markdown',
        'motion/react',
        'lucide-react',
        'firebase/app',
        'firebase/auth',
        'firebase/storage',
        '@firebase/firestore',
        'axios',
        'big.js',
        'canvas-confetti',
        'clsx',
        'crypto-js',
        'date-fns',
        'html2canvas',
        'html5-qrcode',
        'idb',
        'jsbarcode',
        'jspdf',
        'jspdf-autotable',
        'pako',
        'papaparse',
        'qrcode.react',
        'recharts',
        'tailwind-merge',
        'uuid',
        'xlsx',
        '@fingerprintjs/fingerprintjs',
        '@zxing/library',
      ],
      holdUntilCrawlEnd: true,
    },
    esbuild: mode === 'production' ? {
      drop: ['console', 'debugger'],
      legalComments: 'none'
    } : {},
    build: {
      outDir: 'dist',
      sourcemap: false,
      minify: 'esbuild',
      cssMinify: true,
      reportCompressedSize: false,
      target: ['es2020', 'chrome80', 'edge80', 'firefox78', 'safari14'],
      rollupOptions: {
        cache: false,
        maxParallelFileOps: 2,
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('firebase') || id.includes('@firebase')) return 'vendor-firebase';
            if (id.includes('xlsx')) return 'vendor-xlsx';
            if (id.includes('jspdf') || id.includes('html2canvas')) return 'vendor-pdf';
            if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts';
            if (id.includes('html5-qrcode') || id.includes('@zxing') || id.includes('jsbarcode')) return 'vendor-scanner';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('motion') || id.includes('framer-motion')) return 'vendor-motion';
            if (id.includes('react-dom') || id.includes('react-router') || id.includes('/react/')) return 'vendor-react';
          },
        },
      },
      chunkSizeWarningLimit: 10000,
    },
    server: {
      port: 3000,
      strictPort: true,
      host: '0.0.0.0',
      hmr: false,
      watch: {
        usePolling: false,
        ignored: ['**/node_modules/**', '**/dist/**', '**/.git/**']
      }
    },
  };
});
