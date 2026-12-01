import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

describe('AppController', () =>
{
  let appController: AppController;

  beforeEach(async () =>
  {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () =>
  {
    it('기본 인사 응답을 반환한다', () =>
    {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });
});
