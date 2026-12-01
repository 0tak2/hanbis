import { config } from 'dotenv';
import { resolve } from 'node:path';

// 로컬 CLI는 루트 환경 파일을 읽고 Compose에서는 주입된 환경 변수를 사용한다.
config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });
config({ quiet: true });
