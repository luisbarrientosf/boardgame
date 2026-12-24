import { RuleViolationError } from '../../../shared/domain/domain-error';
import { GameAction, MAX_BOARD_SIZE } from '../domain/game-state';

const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9-]{1,36}$/.test(v);

/** Any square of the biggest board; the engine checks the real size of the game. */
export const isCoord = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < MAX_BOARD_SIZE;

/** Validates untrusted socket payloads into a typed GameAction. */
export function parseAction(raw: unknown): GameAction {
  if (!raw || typeof raw !== 'object') throw new RuleViolationError('Invalid action');
  const a = raw as Record<string, unknown>;
  switch (a.type) {
    case 'play_land':
    case 'tap_land':
    case 'cancel_attack':
      if (!isId(a.iid)) throw new RuleViolationError('Invalid card id');
      return { type: a.type, iid: a.iid };
    case 'ability':
      if (!isId(a.iid)) throw new RuleViolationError('Invalid card id');
      if (a.x === undefined && a.y === undefined) return { type: a.type, iid: a.iid };
      if (!isCoord(a.x) || !isCoord(a.y)) throw new RuleViolationError('Invalid square');
      return { type: a.type, iid: a.iid, x: a.x, y: a.y };
    case 'cast':
    case 'move':
    case 'attack':
      if (!isId(a.iid)) throw new RuleViolationError('Invalid card id');
      if (!isCoord(a.x) || !isCoord(a.y)) throw new RuleViolationError('Invalid square');
      return { type: a.type, iid: a.iid, x: a.x, y: a.y };
    case 'combat':
    case 'pass':
    case 'end_turn':
    case 'concede':
      return { type: a.type };
    default:
      throw new RuleViolationError('Unknown action');
  }
}

export const isRoomCode = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9]{6}$/.test(v);
