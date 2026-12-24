import { IsInt, Max, Min } from 'class-validator';

export class AddCoinsDto {
  /** Coins to add (1-100000) */
  @IsInt() @Min(1) @Max(100_000) amount: number;
}
export class CoinsDto {
  /** Balance after adding them */
  coins: number;
}
