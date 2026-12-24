import { Cosmetics } from './cosmetics';

export abstract class ProfileRepository {
  /** Null when the player never picked anything */
  abstract find(userId: string): Promise<{ diceSkin: string; cardBack: string } | null>;
  abstract save(userId: string, cosmetics: Cosmetics): Promise<void>;
}
