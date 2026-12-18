import { RuleViolationError } from '../../../shared/domain/domain-error';
import { BOARD_SIZE, GameAction } from '../domain/game-state';

const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9-]{1,36}$/.test(v);

const isCoord = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < BOARD_SIZE;

/** Validates untrusted socket payloads into a typed GameAction. */
export function parseAction(raw: unknown): GameAction {
  if (!raw || typeof raw !== 'object') throw new RuleViolationError('Invalid action');
  const a = raw as Record<string, unknown>;
  switch (a.type) {
    case 'play_land':
    case 'tap_land':
    case 'ability':
      if (!isId(a.iid)) throw new RuleViolationError('Invalid card id');
      return { type: a.type, iid: a.iid };
    case 'cast':
    case 'move':
    case 'attack':
      if (!isId(a.iid)) throw new RuleViolationError('Invalid card id');
      if (!isCoord(a.x) || !isCoord(a.y)) throw new RuleViolationError('Invalid square');
      return { type: a.type, iid: a.iid, x: a.x, y: a.y };
    case 'end_turn':
    case 'concede':
      return { type: a.type };
    default:
      throw new RuleViolationError('Unknown action');
  }
}

export const isRoomCode = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9]{6}$/.test(v);
