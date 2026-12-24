import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes } from 'mongoose';
import type { Aura, CardSetId, CardType, Color, Rarity, SpellStats, Tribe, UnitStats, WeaponStats } from '../domain/card';

@Schema({ collection: 'cards', versionKey: false })
export class CardDocument {
  @Prop({ required: true, unique: true }) code: string;
  @Prop({ required: true }) name: string;
  @Prop({ required: true, type: String }) type: CardType;
  @Prop({ type: [String], default: [] }) colors: Color[];
  @Prop({ default: '' }) manaCost: string;
  @Prop({ default: 0 }) manaValue: number;
  @Prop({ default: 0 }) power: number;
  @Prop({ default: 0 }) toughness: number;
  @Prop({ required: true, type: String }) rarity: Rarity;
  @Prop({ type: String }) produces?: Color;
  @Prop({ default: '' }) flavor: string;
  @Prop({ default: '' }) art: string;
  @Prop({ type: SchemaTypes.Mixed }) unit?: UnitStats;
  @Prop({ type: SchemaTypes.Mixed }) spell?: SpellStats;
  @Prop({ type: String, default: 'genesis' }) set: CardSetId;
  @Prop({ type: String }) tribe?: Tribe;
  @Prop({ type: SchemaTypes.Mixed }) aura?: Aura;
  @Prop({ type: SchemaTypes.Mixed }) weapon?: WeaponStats;
}

export type CardDocumentHydrated = HydratedDocument<CardDocument>;
export const CardSchema = SchemaFactory.createForClass(CardDocument);
