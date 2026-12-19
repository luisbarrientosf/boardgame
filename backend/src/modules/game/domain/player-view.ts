import { TerrainMap } from './board-geometry';
import { CardInstance, DiceRoll, GameState, LogEntry, ManaPool, Phase, Square } from './game-state';

export interface PublicPlayerView {
  id: string;
  username: string;
  deckName: string;
  life: number;
  nexus: Square;
  homeRow: number;
  libraryCount: number;
  handCount: number;
  battlefield: CardInstance[];
  graveyard: CardInstance[];
  manaPool: ManaPool;
  landPlayed: boolean;
}

export interface GameView {
  id: string;
  turn: number;
  phase: Phase;
  status: GameState['status'];
  winnerId: string | null;
  endReason: string | null;
  activePlayerId: string;
  awaitingPlayerId: string | null;
  version: number;
  you: PublicPlayerView & { hand: CardInstance[] };
  opponent: PublicPlayerView;
  log: LogEntry[];
  lastRoll: DiceRoll | null;
  terrain: TerrainMap | null;
  /** Match clock (epoch ms): start, current turn start, end (null while playing) and the server's clock now */
  clock: { startedAt: number; turnStartedAt: number; finishedAt: number | null; serverNow: number };
}

/** Projects the full game state into what one player is allowed to see (hides opponent hand & libraries). */
export function toPlayerView(state: GameState, viewerId: string, awaitingPlayerId: string | null): GameView {
  const me = state.players.find((p) => p.id === viewerId)!;
  const opponent = state.players.find((p) => p.id !== viewerId)!;
  const pub = (p: typeof me): PublicPlayerView => ({
    id: p.id,
    username: p.username,
    deckName: p.deckName,
    life: p.life,
    nexus: p.nexus,
    homeRow: p.homeRow,
    libraryCount: p.library.length,
    handCount: p.hand.length,
    battlefield: p.battlefield,
    graveyard: p.graveyard,
    manaPool: p.manaPool,
    landPlayed: p.landPlayed,
  });
  return {
    id: state.id,
    turn: state.turn,
    phase: state.phase,
    status: state.status,
    winnerId: state.winnerId,
    endReason: state.endReason,
    activePlayerId: state.players[state.activeIndex].id,
    awaitingPlayerId,
    version: state.version,
    you: { ...pub(me), hand: me.hand },
    opponent: pub(opponent),
    log: state.log.slice(-60),
    lastRoll: state.lastRoll,
    terrain: state.terrain ?? null,
    clock: {
      startedAt: state.startedAt,
      turnStartedAt: state.turnStartedAt ?? state.startedAt,
      finishedAt: state.finishedAt ?? null,
      serverNow: Date.now(),
    },
  };
}
