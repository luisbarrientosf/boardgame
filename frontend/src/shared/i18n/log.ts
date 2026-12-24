import type { LogEntry } from '../api/types';
import { useCatalog } from '../store/catalog';
import { t, type Params } from './index';

/** Battle log: the server sends a key and its values, the words are chosen here (spec 010). */
const LOG: Record<string, string> = {
  first: '{player} goes first',
  turn: 'Turn {turn}: {player}',
  land: '{player} plays {card}',
  mana: '{player} taps {card}',
  deploy: '{player} plays {card} ({cost})',
  equip: '{player} gives {weapon} to {card}',
  move: '{card} moves {squares}',
  declare: '{card} aims at {target}',
  declareNexus: '{card} aims at the Nexus of {target}',
  hit: '{card} hits {target}: {damage} damage',
  hitShielded: '{card} hits {target}, but its shield holds',
  hitNexus: "{card} hits {player}'s Nexus: {damage} damage ({hp} HP left)",
  destroy: '{card} destroys {target}',
  root: '{card} roots {target}: it cannot move',
  stun: '{card} seals {target}: it cannot move or attack',
  disarm: "{card} disarms {target}: its attacks are cancelled",
  cast: '{player} casts {card}',
  heal: '{card} heals {target}: +{hp} HP',
  empower: "{card}: {target}'s next attack deals +{dice}",
  haste: '{card}: {target} gains {squares} movement',
  shield: '{card} shields {target}',
  abilityEmpower: '{card} empowers its next attack: +{dice}',
  abilityHeal: '{card} heals itself: +{hp} HP',
  abilityMove: '{card} gains {squares} movement',
  ability: '{card} uses its ability',
  combat: '{player} attacks!',
  pass: '{player} passes',
  timeout: "{player}'s time is up",
  denied: '{card} is disarmed: its attack is cancelled',
  fizzle: "{card}'s attack finds no target",
  death: '{card} is destroyed',
  auraHeal: '{card} heals {target}: +{hp} HP',
  draw: '{player} draws ({count})',
  drawFrom: '{card}: {player} draws ({count})',
  end_nexus: "{loser}'s Nexus is destroyed. {winner} wins!",
  end_concede: '{loser} concedes. {winner} wins!',
  end_library: '{loser} has no cards left to draw. {winner} wins!',
};

export function logText(entry: LogEntry): string {
  const template = entry.key && LOG[entry.key];
  if (!template) return entry.message ?? '';
  const { cards } = useCatalog.getState();
  const params: Params = {};
  // A value like "#DAW-01" names a card
  for (const [name, value] of Object.entries(entry.params ?? {})) params[name] = typeof value === 'string' && value.startsWith('#') ? (cards[value.slice(1)]?.name ?? value) : value;
  return t(template, params);
}

const END: Record<string, string> = {
  nexus: 'The Nexus has been destroyed.',
  concede: 'The game ended by concession.',
  library: 'There were no cards left to draw.',
};
export const endReasonText = (reason: string | null) => (reason ? t(END[reason] ?? reason) : '');
