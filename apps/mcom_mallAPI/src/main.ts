import { NestFactory, Reflector } from '@nestjs/core';
import { AppModule } from './app.module';
import {
  ClassSerializerInterceptor,
  Logger,
  ValidationPipe,
} from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { CamelCaseInterceptor } from './interceptors/camel-case.interceptor';
import { json, urlencoded } from 'express';
import * as cookieParser from 'cookie-parser';

// 1. Shared Configuration Function
// This setup applies to both Local and Vercel environments
async function configureApp(app: any) {
  // API responses must never be served from the browser HTTP cache with a
  // 304: some clients reject conditional responses instead of replaying the
  // cached body.
  app.getHttpAdapter?.().getInstance?.().set?.('etag', false);
  app.use(
    json({
      limit: '50mb',
      verify: (req: any, _res: any, buf: Buffer) => {
        req.rawBody = buf.toString('utf8');
      },
    }),
  );
  app.use(urlencoded({ limit: '50mb', extended: true }));
  const cookieSecret = process.env.COOKIE_SECRET;
  if (!cookieSecret) {
    throw new Error('COOKIE_SECRET environment variable must be set!');
  }
  app.use(cookieParser(cookieSecret));

  const allowedOrigins: (string | RegExp)[] = [
    'https://mcommall.vercel.app',
    'https://mcom-mall.vercel.app',
    'https://mcommall.centralhubsolution.com',
    'https://mall-admin.centralhubsolution.com',
    'https://mcomreward.centralhubsolution.com',
    'https://www.centralhubsolution.com',
    'https://centralhubsolution.com',
  ];
  if (process.env.NODE_ENV !== 'production') {
    allowedOrigins.push(
      'http://localhost:3000',
      'http://localhost:3001',
      'http://localhost:3002',
      'http://localhost:3003',
    );
  }

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  app.setGlobalPrefix('api/v1');

  // JwtAuthGuard is registered as the first APP_GUARD in AppModule so it runs
  // before SubscriptionGuard and DashboardAccessGuard.
  const reflector = app.get(Reflector);

  app.useGlobalPipes(new ValidationPipe({ transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(
    new ClassSerializerInterceptor(reflector),
    new CamelCaseInterceptor(),
  );

  // Swagger document generation reflects over the entire application (every
  // controller and DTO) and is memory/latency heavy for an app this size. It is
  // opt-in so it never bloats the dev server or serverless boot by default.
  // Enable with ENABLE_SWAGGER=true when /api-docs is needed.
  if (process.env.ENABLE_SWAGGER === 'true') {
    const config = new DocumentBuilder()
      .setTitle('McomMall API')
      .setDescription('API documentation for Mcomall')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('/api-docs', app, document, {
      customfavIcon:
        'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.11.0/favicon-16x16.png',
      customCssUrl:
        'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.11.0/swagger-ui.min.css',
      customJs: [
        'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.11.0/swagger-ui-bundle.min.js',
        'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.11.0/swagger-ui-standalone-preset.min.js',
      ],
      swaggerOptions: {
        persistAuthorization: true,
      },
    });
  }
}

// 2. Local Development Bootstrap
// This only runs if you execute the file directly (e.g., `nest start` or `node dist/main`)
if (require.main === module) {
  async function bootstrap() {
    const logger = new Logger('Bootstrap');
    const app = await NestFactory.create(AppModule, {
      logger: ['error', 'warn', 'log', 'debug', 'verbose'],
      bodyParser: false,
    });

    await configureApp(app);

    const port = process.env.PORT ?? 3000;
    await app.listen(port);
    logger.log(`Application is running on: http://localhost:${port}`);
  }
  bootstrap();
}

// 3. Vercel Serverless Handler
// Vercel imports this file and calls the default export
let cachedApp: any;

export default async (req: any, res: any) => {
  if (!cachedApp) {
    const app = await NestFactory.create(AppModule, { bodyParser: false });
    await configureApp(app);
    await app.init();
    cachedApp = app.getHttpAdapter().getInstance();
  }
  return cachedApp(req, res);
};
