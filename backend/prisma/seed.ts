import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const users = [
    {
      email: 'tacosta@uoc.edu',
      name: 'Tomás Acosta (Maestro)',
      role: UserRole.ADMIN,
      pass: 'AcrosFit!2027Master',
    },
    {
      email: 'laura@acrosfit.es',
      name: 'Laura Martínez',
      role: UserRole.CLIENT,
      pass: 'AcrosFit!2027',
    },
    {
      email: 'marcos@acrosfit.es',
      name: 'Marcos Vargas',
      role: UserRole.TRAINER,
      pass: 'AcrosFit!2027',
    },
    {
      email: 'raquel@acrosfit.es',
      name: 'Raquel Gómez',
      role: UserRole.NUTRITIONIST,
      pass: 'AcrosFit!2027',
    },
  ];

  for (const u of users) {
    const passwordHash = await bcrypt.hash(u.pass, 12);
    await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, role: u.role, passwordHash },
      create: {
        email: u.email,
        name: u.name,
        role: u.role,
        passwordHash,
      },
    });
  }

  console.log('Seed completado: 4 perfiles de evaluación creados/actualizados.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
