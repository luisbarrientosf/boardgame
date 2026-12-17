export class CardDto {
  code: string;
  name: string;
  /** creature | land */
  type: string;
  /** Color identity: W, U, B, R, G */
  colors: string[];
  /** Compact notation, e.g. "2RR" (2 generic + 2 red) */
  manaCost: string;
  manaValue: number;
  power: number;
  toughness: number;
  /** common | uncommon | rare | mythic */
  rarity: string;
  /** Lands only: color of mana produced */
  produces?: string;
  flavor: string;
  art: string;
}
