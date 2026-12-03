import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AuthService', () => {
  let service: AuthService;
  const prisma = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const jwt = { signAsync: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwt },
      ],
    }).compile();
    service = module.get(AuthService);
  });

  it('creates a client account with a client profile and issues a JWT', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    const transaction = {
      user: {
        create: jest.fn().mockResolvedValue({
          id: 'user-id',
          email: 'person@example.com',
          name: 'Person',
          role: 'CLIENT',
          createdAt: new Date(),
        }),
      },
    };
    prisma.$transaction.mockImplementation(async (callback) =>
      callback(transaction),
    );
    jwt.signAsync.mockResolvedValue('signed-token');

    await expect(
      service.register({
        email: ' Person@Example.com ',
        name: ' Person ',
        password: 'a-strong-password',
      }),
    ).resolves.toEqual({ access_token: 'signed-token' });
    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'person@example.com',
        role: 'client',
      }),
    );
  });

  it('rejects duplicate email addresses', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'existing-user' });

    await expect(
      service.register({
        email: 'person@example.com',
        name: 'Person',
        password: 'a-strong-password',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('does not disclose whether an email or password was incorrect', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.login({ email: 'person@example.com', password: 'wrong-password' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
