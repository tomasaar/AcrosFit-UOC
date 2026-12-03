export function validateEnvironment(
  environment: Record<string, string | undefined>,
): Record<string, string | undefined> {
  if (!environment.DATABASE_URL) {
    throw new Error('DATABASE_URL es obligatoria para conectar con PostgreSQL.');
  }
  if (!environment.DIRECT_URL) {
    throw new Error('DIRECT_URL es obligatoria para ejecutar migraciones Prisma.');
  }
  if (!environment.JWT_ACCESS_SECRET || environment.JWT_ACCESS_SECRET.length < 32) {
    throw new Error('JWT_ACCESS_SECRET debe tener al menos 32 caracteres.');
  }
  return environment;
}
