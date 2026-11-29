import 'reflect-metadata';
import './env';
import { NestFactory } from '@nestjs/core';
import { ChallengeRequiredError, CHALLENGE_EMAIL, selectChallengeMethod, startChallenge, submitChallengeCode } from 'igflare';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { z } from 'zod';
import { CoreModule } from './app.module';
import { settings } from './config';
import { Database } from './db';
import { OcrService } from './ocr.service';
import { ScrapeService } from './scrape.service';
import { InstagramClient } from './scrapers/instagram';

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const usage = 'scrape (--source <uuid> | --all) | ocr:retry (--image <uuid> | --failed) | instagram:login';
  if (!['scrape', 'ocr:retry', 'instagram:login'].includes(command ?? '')) throw new Error(usage);
  if (command === 'instagram:login' && args.length) throw new Error(usage);
  const selector = command === 'scrape' ? '--source' : '--image';
  const allFlag = command === 'scrape' ? '--all' : '--failed';
  let id: string | undefined;
  if (command !== 'instagram:login') {
    if (args.length === 2 && args[0] === selector) id = z.uuid().parse(args[1]);
    else if (!(args.length === 1 && args[0] === allFlag)) throw new Error(usage);
  }
  // No scheduler is installed in a CLI context.
  const app = await NestFactory.createApplicationContext(CoreModule, { logger: ['warn', 'error'] });
  try {
    const db = app.get(Database);
    if (command === 'scrape') {
      const sources = await db.scrapeSource.findMany({ where: { ...(id ? { id } : {}), active: true, hanbi: { active: true } } });
      if (!sources.length) throw new Error('활성 수집 소스가 없습니다.');
      for (const source of sources) {
        const result = await app.get(ScrapeService).run(source.id);
        console.log(JSON.stringify({ sourceId: source.id, runId: result?.id, status: result?.status ?? 'BUSY' }));
        if (!result || result.status === 'FAILED') process.exitCode = 1;
      }
    } else if (command === 'ocr:retry') {
      const result = await app.get(OcrService).retry(id);
      if (!result) throw new Error('OCR 처리 중입니다. 잠시 뒤 다시 실행하세요.');
      console.log(`${result.count}개 이미지를 재처리 대기 상태로 변경했습니다.`);
    } else {
      const result = await db.withLock('hanbis:instagram-session', async () => {
        if (!settings.INSTAGRAM_USERNAME || !settings.INSTAGRAM_PASSWORD) throw new Error('Instagram 계정과 비밀번호를 .env에 설정하세요.');
        const readline = createInterface({ input: stdin, output: stdout });
        try {
          const ig = await app.get(InstagramClient).get();
          try {
            await ig.login({ username: settings.INSTAGRAM_USERNAME, password: settings.INSTAGRAM_PASSWORD,
              twoFactor: settings.INSTAGRAM_TOTP_SECRET
                ? { totpSecret: settings.INSTAGRAM_TOTP_SECRET }
                : { provider: () => readline.question('Instagram 2FA 인증 코드: ') },
            });
          } catch (error) {
            if (!(error instanceof ChallengeRequiredError)) throw error;
            const challenge = await startChallenge(ig.client, error);
            await selectChallengeMethod(ig.client, challenge, CHALLENGE_EMAIL);
            await submitChallengeCode(ig.client, challenge, await readline.question('이메일 인증 코드: '));
          }
          console.log('Instagram 세션을 저장했습니다.');
          return true;
        } finally { readline.close(); }
      });
      if (!result) throw new Error('Instagram 세션이 사용 중입니다.');
    }
  } finally { await app.close(); }
}

main().catch((error: unknown) => {
  // Library auth errors can contain raw session payloads; never dump the error object.
  console.error(error instanceof Error ? `${error.name}: ${error.name === 'Error' ? error.message : '명령 실행 실패. 설정과 계정 상태를 확인하세요.'}` : '명령 실행 실패');
  process.exitCode = 1;
});
