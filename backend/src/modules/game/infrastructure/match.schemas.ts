import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

/** Latest full state of a match (used to resume games after a server restart). */
@Schema({ collection: 'game_snapshots', versionKey: false, timestamps: true })
export class GameSnapshotDoc {
  @Prop({ required: true, unique: true }) gameId: string;
  @Prop({ required: true, index: true }) roomCode: string;
  @Prop({ required: true, index: true }) status: string;
  @Prop({ type: [String], index: true }) playerIds: string[];
  @Prop({ type: MongooseSchema.Types.Mixed, required: true }) room: Record<string, unknown>;
  @Prop({ type: MongooseSchema.Types.Mixed, required: true }) state: Record<string, unknown>;
  @Prop() finishedAt?: Date;
}
export const GameSnapshotSchema = SchemaFactory.createForClass(GameSnapshotDoc);

/** Append-only log of every accepted action (audit / replay). */
@Schema({ collection: 'game_events', versionKey: false })
export class GameEventDoc {
  @Prop({ required: true, index: true }) gameId: string;
  @Prop({ required: true }) version: number;
  @Prop({ required: true }) playerId: string;
  @Prop({ type: MongooseSchema.Types.Mixed, required: true }) action: Record<string, unknown>;
  @Prop({ default: () => new Date() }) at: Date;
}
export const GameEventSchema = SchemaFactory.createForClass(GameEventDoc);
GameEventSchema.index({ gameId: 1, version: 1 }, { unique: true });
