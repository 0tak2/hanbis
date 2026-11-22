import './env';
import { spawnSync } from 'node:child_process';

// Prisma runs from apps/api, while local configuration lives at the workspace root.
const result = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), ...process.argv.slice(2)], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
