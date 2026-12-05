import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import path from 'node:path';
import { AuthModule } from './auth/auth.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { createDataSourceOptions } from './database/data-source.js';
import { HealthModule } from './health/health.module.js';
import { LoadModule } from './load/load.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: path.resolve(process.cwd(), '../.env'),
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        createDataSourceOptions(config.getOrThrow<string>('DATABASE_URL')),
    }),
    LoadModule,
    AuthModule,
    CatalogModule,
    HealthModule,
  ],
})
export class AppModule {}
