import '../src/env';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

async function main() {
  const seeds = [
    {
      id: '00000000-0000-4000-8000-000000000001',
      name: '밥플러스 서울숲점',
      type: 'kakao_channel',
      url: 'https://pf.kakao.com/_jxjLzn/posts',
      config: {},
    },
    {
      id: '00000000-0000-4000-8000-000000000002',
      name: '그린한식뷔페',
      type: 'instagram',
      url: 'https://www.instagram.com/green_food_buffet/',
      config: { username: 'green_food_buffet' },
    },
  ];
  for (const seed of seeds) {
    await db.$transaction(async (tx) => {
      const hanbi = await tx.hanbi.upsert({ where: { id: seed.id }, update: {}, create: { id: seed.id, name: seed.name } });
      await tx.scrapeSource.upsert({
        where: { id: seed.id.replace(/^0/, '1') },
        update: {},
        create: { id: seed.id.replace(/^0/, '1'), hanbiId: hanbi.id, type: seed.type, url: seed.url, config: seed.config },
      });
    });
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
