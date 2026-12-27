import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');

  const defaultOrigins = [
    'http://localhost:4200',
    'http://127.0.0.1:4200',
    'http://localhost:4201',
    'https://acros-fit-web.vercel.app',
    'https://acrosfit.vercel.app',
  ];
  const envOrigins = process.env.FRONTEND_ORIGIN
    ? process.env.FRONTEND_ORIGIN.split(',').map(o => o.trim()).filter(Boolean)
    : [];

  app.enableCors({
    origin: [...new Set([...defaultOrigins, ...envOrigins])],
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.listen(process.env.PORT ?? 3001, '0.0.0.0');
}

void bootstrap();
