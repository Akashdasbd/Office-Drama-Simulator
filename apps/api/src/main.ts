import { ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { AppLogger } from "./common/logging/logger.service";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get(ConfigService);
  const logger = app.get(AppLogger);
  app.useLogger(logger);

  const apiPort = config.get<number>("API_PORT", 4000);
  const corsOrigin = config.get<string>("CORS_ORIGIN", "http://localhost:3000");
  const trustProxy = config.get<boolean>("TRUST_PROXY", false);

  app.setGlobalPrefix("api/v1");
  if (trustProxy) {
    app.getHttpAdapter().getInstance().set("trust proxy", 1);
  }
  app.use(cookieParser());
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "same-site" },
    }),
  );
  app.enableCors({
    origin: corsOrigin.split(",").map((origin) => origin.trim()),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle("Office Drama Simulator API")
    .setDescription("Multi-tenant office awards, nominations, voting, and leaderboards.")
    .setVersion("1.0.0")
    .addBearerAuth()
    .addCookieAuth("refresh_token")
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("api/docs", app, document);

  await app.listen(apiPort);
}

void bootstrap();
