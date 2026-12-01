import { config } from 'dotenv';
import { resolve } from 'node:path';

// pnpm runs scripts from apps/api; Compose injects the same variables directly.
config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });
config({ quiet: true });
