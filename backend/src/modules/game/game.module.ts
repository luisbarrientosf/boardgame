import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CatalogModule } from '../catalog/catalog.module';
import { CollectionModule } from '../collection/collection.module';
import { DecksModule } from '../decks/decks.module';
import { ProfileModule } from '../profile/profile.module';
import { RoomService } from './application/room.service';
import { MatchStore } from './domain/room';
import { GameEventDoc, GameEventSchema, GameSnapshotDoc, GameSnapshotSchema } from './infrastructure/match.schemas';
import { MongoMatchStore } from './infrastructure/mongo-match.store';
import { GameGateway } from './presentation/game.gateway';
import { RoomController } from './presentation/room.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: GameSnapshotDoc.name, schema: GameSnapshotSchema },
      { name: GameEventDoc.name, schema: GameEventSchema },
    ]),
    CatalogModule,
    CollectionModule,
    DecksModule,
    ProfileModule,
  ],
  controllers: [RoomController],
  providers: [RoomService, GameGateway, { provide: MatchStore, useClass: MongoMatchStore }],
})
export class GameModule {}
