import { Injectable } from '@nestjs/common';
import { Cosmetics, toCosmetics } from '../domain/cosmetics';
import { ProfileRepository } from '../domain/ports';

@Injectable()
export class ProfileService {
  constructor(private readonly profiles: ProfileRepository) {}

  async cosmetics(userId: string): Promise<Cosmetics> {
    return toCosmetics(await this.profiles.find(userId));
  }

  /** Changes only the looks that are given. Matches already started keep the look they began with. */
  async choose(userId: string, change: Partial<Cosmetics>): Promise<Cosmetics> {
    const current = await this.cosmetics(userId);
    const next: Cosmetics = { diceSkin: change.diceSkin ?? current.diceSkin, cardBack: change.cardBack ?? current.cardBack };
    await this.profiles.save(userId, next);
    return next;
  }
}
