import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsString, Length, Matches, Max, Min, ValidateNested } from 'class-validator';

export class DeckEntryDto {
  @Matches(/^[A-Z]{3}-[A-Z0-9]{1,4}$/) cardCode: string;
  @IsInt() @Min(1) @Max(60) quantity: number;
}

export class SaveDeckDto {
  @IsString() @Length(1, 40) name: string;
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => DeckEntryDto) cards: DeckEntryDto[];
}

export class DeckDto {
  id: string;
  name: string;
  cards: DeckEntryDto[];
  /** True when the deck can be used to play */
  valid: boolean;
  cardCount: number;
  landCount: number;
  issues: string[];
  createdAt: Date;
  updatedAt: Date;
}
