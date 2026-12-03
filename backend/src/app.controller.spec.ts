import { ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './prisma/prisma.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        {
          provide: PrismaService,
          useValue: { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) },
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });

    it('reports the API and database as healthy', async () => {
      await expect(appController.getHealth()).resolves.toEqual({
        status: 'ok',
        service: 'acros-fit-api',
        database: 'connected',
      });
    });

    it('reports a degraded service when PostgreSQL is unavailable', async () => {
      const prisma = appController['prisma'] as {
        $queryRaw: jest.Mock;
      };
      prisma.$queryRaw.mockRejectedValueOnce(new Error('database unavailable'));

      await expect(appController.getHealth()).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });
  });
});
