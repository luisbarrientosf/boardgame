import { RuleViolationError } from '../../../shared/domain/domain-error';
import { GameAction } from '../domain/game-state';

const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9-]{1,36}$/.test(v);
const idList = (v: unknown, max = 40): string[] => {
  if (!Array.isArray(v) || v.length > max || !v.every(isId)) throw new RuleViolationError('Invalid id list');
  return v;
};

/** Validates untrusted socket payloads into a typed GameAction. */
export function parseAction(raw: unknown): GameAction {
  if (!raw || typeof raw !== 'object') throw new RuleViolationError('Invalid action');
  const a = raw as Record<string, unknown>;
  switch (a.type) {
    case 'play_land':
    case 'tap_land':
    case 'cast':
      if (!isId(a.iid)) throw new RuleViolationError('Invalid card id');
      return { type: a.type, iid: a.iid };
    case 'declare_attackers':
      return { type: 'declare_attackers', attackers: idList(a.attackers) };
    case 'declare_blockers': {
      if (!Array.isArray(a.blocks) || a.blocks.length > 40) throw new RuleViolationError('Invalid blocks');
      const blocks = a.blocks.map((b: { blocker?: unknown; attacker?: unknown }) => {
        if (!isId(b?.blocker) || !isId(b?.attacker)) throw new RuleViolationError('Invalid block');
        return { blocker: b.blocker, attacker: b.attacker };
      });
      return { type: 'declare_blockers', blocks };
    }
    case 'next_phase':
    case 'concede':
      return { type: a.type };
    default:
      throw new RuleViolationError('Unknown action');
  }
}

export const isRoomCode = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9]{6}$/.test(v);
