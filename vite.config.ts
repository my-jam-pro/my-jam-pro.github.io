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
        'react': path.resolve(__dirname, 'node_modules/react'),
        'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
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
            const normalized = id.replace(/\\/g, '/');
            if (!normalized.includes('/node_modules/')) return;
            if (normalized.includes('/node_modules/firebase/') || normalized.includes('/node_modules/@firebase/')) return 'vendor-firebase';
            if (normalized.includes('/node_modules/xlsx/')) return 'vendor-xlsx';
            if (normalized.includes('/node_modules/jspdf') || normalized.includes('/node_modules/html2canvas/')) return 'vendor-pdf';
            if (normalized.includes('/node_modules/recharts/') || normalized.includes('/node_modules/d3-')) return 'vendor-charts';
            if (normalized.includes('/node_modules/html5-qrcode/') || normalized.includes('/node_modules/@zxing/') || normalized.includes('/node_modules/jsbarcode/')) return 'vendor-scanner';
            if (normalized.includes('/node_modules/lucide-react/')) return 'vendor-icons';
            if (normalized.includes('/node_modules/motion/') || normalized.includes('/node_modules/framer-motion/')) return 'vendor-motion';
            if (
              normalized.includes('/node_modules/react/') ||
              normalized.includes('/node_modules/react-dom/') ||
              normalized.includes('/node_modules/scheduler/') ||
              normalized.includes('/node_modules/react-is/') ||
              normalized.includes('/node_modules/use-sync-external-store/') ||
              normalized.includes('/node_modules/react-router')
            ) {
              return 'vendor-react';
            }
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
