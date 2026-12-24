import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './modules/admin/admin.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { CollectionModule } from './modules/collection/collection.module';
import { DecksModule } from './modules/decks/decks.module';
import { GameModule } from './modules/game/game.module';
import { IdentityModule } from './modules/identity/identity.module';
import { ProfileModule } from './modules/profile/profile.module';
import { StoreModule } from './modules/store/store.module';
import { AuthSharedModule } from './shared/auth/auth-shared.module';
import { DatabaseModule } from './shared/database/database.module';
import { MailModule } from './shared/mail/mail.module';
import { HttpThrottlerGuard } from './shared/presentation/http-throttler.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    EventEmitterModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ uri: config.getOrThrow<string>('MONGO_URI') }),
    }),
    DatabaseModule,
    AuthSharedModule,
    MailModule,
    CatalogModule,
    IdentityModule,
    CollectionModule,
    StoreModule,
    DecksModule,
    ProfileModule,
    GameModule,
    AdminModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: HttpThrottlerGuard }],
})
export class AppModule {}
