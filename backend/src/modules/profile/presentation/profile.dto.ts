import { IsIn, IsOptional } from 'class-validator';
import { CARD_BACKS, CardBack, DICE_SKINS, DiceSkin } from '../domain/cosmetics';

export class CosmeticsDto {
  /** Dice shown when this player rolls */
  diceSkin: DiceSkin;
  /** Back of this player's cards */
  cardBack: CardBack;
}
export class UpdateProfileDto {
  /** nexus | obsidian | ivory | jade | lava | frost | sakura | cosmos */
  @IsOptional() @IsIn(DICE_SKINS) diceSkin?: DiceSkin;
  /** classic | dragon | moon | tide | forest | sun | sakura | clockwork */
  @IsOptional() @IsIn(CARD_BACKS) cardBack?: CardBack;
}
