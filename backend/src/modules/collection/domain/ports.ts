export interface OwnedCard {
  cardCode: string;
  quantity: number;
}

export abstract class WalletRepository {
  abstract create(userId: string, coins: number): Promise<void>;
  abstract balance(userId: string): Promise<number>;
  abstract credit(userId: string, amount: number): Promise<void>;
  /** Atomic conditional debit. Returns false when funds are insufficient. */
  abstract tryDebit(userId: string, amount: number): Promise<boolean>;
}

export abstract class CardOwnershipRepository {
  abstract list(userId: string): Promise<OwnedCard[]>;
  abstract grant(userId: string, cards: OwnedCard[]): Promise<void>;
}

export const STARTING_COINS = 1000;
export const COINS_PER_WIN = 100;
export const COINS_PER_LOSS = 25;
export const COINS_PER_BOT_WIN = 50;
export const COINS_PER_BOT_LOSS = 10;
