import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const userSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });

    if (existing) {
      throw new ConflictException('Ya existe una cuenta con ese correo.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const roleMap = {
      client: UserRole.CLIENT,
      trainer: UserRole.TRAINER,
      nutritionist: UserRole.NUTRITIONIST,
    } as const;
    const assignedRole = dto.role ? roleMap[dto.role] : UserRole.CLIENT;

    try {
      const user = await this.prisma.$transaction(async (transaction) => {
        return transaction.user.create({
          data: {
            email,
            name: dto.name.trim(),
            passwordHash,
            role: assignedRole,
            ...(assignedRole === UserRole.CLIENT
              ? { clientProfile: { create: {} } }
              : {
                  professionalProfile: {
                    create: {
                      active: true,
                      specialty: dto.specialty?.trim() || null,
                    },
                  },
                }),
          },
          select: userSelect,
        });
      });

      return this.issueAccessToken(user);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Ya existe una cuenta con ese correo.');
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }

    if (user.isBlocked) {
      throw new ForbiddenException('Tu cuenta ha sido bloqueada por el administrador.');
    }

    return this.issueAccessToken(user);
  }

  async getMe(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { ...userSelect, isBlocked: true },
    });
    if (!user) {
      throw new UnauthorizedException('La sesión ya no es válida.');
    }
    if (user.isBlocked) {
      throw new ForbiddenException('Tu cuenta ha sido bloqueada por el administrador.');
    }
    const { isBlocked: _, ...safeUser } = user;
    return {
      ...safeUser,
      role: safeUser.role.toLowerCase(),
    };
  }

  private async issueAccessToken(user: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
  }) {
    const access_token = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role.toLowerCase(),
    });
    return { access_token };
  }
}
