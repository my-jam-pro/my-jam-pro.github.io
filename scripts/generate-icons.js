import { execSync } from 'child_process';

try {
  execSync('node scripts/build-frozen-icons.cjs', { stdio: 'inherit' });
} catch (err) {
  console.error('Failed running build-frozen-icons.cjs:', err);
  process.exit(1);
}
