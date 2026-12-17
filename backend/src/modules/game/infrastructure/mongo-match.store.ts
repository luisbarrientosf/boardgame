import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { GameState } from '../domain/game-state';
import { MatchStore, MatchSummary, Room } from '../domain/room';
import { GameEventDoc, GameSnapshotDoc } from './match.schemas';

@Injectable()
export class MongoMatchStore extends MatchStore {
  constructor(
    @InjectModel(GameSnapshotDoc.name) private readonly snapshots: Model<GameSnapshotDoc>,
    @InjectModel(GameEventDoc.name) private readonly events: Model<GameEventDoc>,
  ) {
    super();
  }

  async saveSnapshot(room: Room, state: GameState): Promise<void> {
    await this.snapshots.updateOne(
      { gameId: state.id },
      {
        $set: {
          roomCode: room.code,
          status: state.status,
          playerIds: room.players.map((p) => p.userId),
          room,
          state,
          ...(state.status === 'finished' ? { finishedAt: new Date() } : {}),
        },
      },
      { upsert: true },
    );
  }

  async appendEvent(gameId: string, version: number, playerId: string, action: unknown): Promise<void> {
    await this.events.create({ gameId, version, playerId, action: action as Record<string, unknown> });
  }

  async loadUnfinished(): Promise<{ room: Room; state: GameState }[]> {
    const docs = await this.snapshots.find({ status: 'playing' }).lean().exec();
    return docs.map((d) => ({ room: d.room as unknown as Room, state: d.state as unknown as GameState }));
  }

  async history(userId: string, limit: number): Promise<MatchSummary[]> {
    const docs = await this.snapshots
      .find({ playerIds: userId, status: 'finished' })
      .sort({ finishedAt: -1 })
      .limit(limit)
      .lean()
      .exec();
    return docs.map((d) => {
      const state = d.state as unknown as GameState;
      const room = d.room as unknown as Room;
      return {
        gameId: d.gameId,
        roomCode: d.roomCode,
        players: room.players.map(({ userId, username, deckName }) => ({ userId, username, deckName })),
        winnerId: state.winnerId,
        endReason: state.endReason,
        turns: state.turn,
        startedAt: new Date(state.startedAt),
        finishedAt: d.finishedAt ?? null,
      };
    });
  }
}
