import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { UserRole } from '@prisma/client';

describe('Acros Fit API (e2e)', () => {
  let app: INestApplication<App>;
  const users = new Map<string, any>();

  const mockPrisma = {
    $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    $transaction: jest.fn(async (cb: (tx: any) => Promise<any>) => cb(mockPrisma)),
    user: {
      findUnique: jest.fn(async ({ where }: any) => {
        if (where.email) return users.get(`email:${where.email}`) ?? null;
        if (where.id) return users.get(`id:${where.id}`) ?? null;
        return null;
      }),
      create: jest.fn(async ({ data }: any) => {
        const record = {
          id: `usr-${users.size + 1}`,
          email: data.email,
          name: data.name,
          passwordHash: data.passwordHash,
          role: data.role ?? UserRole.CLIENT,
          createdAt: new Date(),
        };
        users.set(`email:${record.email}`, record);
        users.set(`id:${record.id}`, record);
        return record;
      }),
    },
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-e2e-secret-acros-fit';
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health returns connected status', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect({
        status: 'ok',
        service: 'acros-fit-api',
        database: 'connected',
      });
  });

  it('POST /api/auth/register -> POST /api/auth/login -> GET /api/auth/me E2E flow', async () => {
    // 1. Validation check (invalid email / short password)
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'Laura', email: 'invalid-email', password: '123' })
      .expect(400);

    // 2. Register new client
    const regRes = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'Laura Gómez', email: 'laura@acrosfit.es', password: 'Password123!' })
      .expect(201);

    expect(regRes.body.access_token).toBeDefined();

    // 3. Duplicate registration returns 409 Conflict
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'Laura Gómez', email: 'laura@acrosfit.es', password: 'Password123!' })
      .expect(409);

    // 4. Login with valid credentials
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'laura@acrosfit.es', password: 'Password123!' })
      .expect(201);

    const token = loginRes.body.access_token;
    expect(token).toBeDefined();

    // 5. Protected /api/auth/me rejects missing token
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .expect(401);

    // 6. Protected /api/auth/me returns user profile with valid JWT
    const meRes = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(meRes.body.email).toBe('laura@acrosfit.es');
    expect(meRes.body.role).toBe('client');
  });
});
