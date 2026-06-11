import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type StoreDocument = HydratedDocument<Store>;

@Schema({ timestamps: true, collection: 'stores' })
export class Store {
  @Prop({ required: true, unique: true, index: true })
  storeId: string;

  @Prop({ required: true })
  name: string;

  @Prop()
  legalName?: string;

  @Prop()
  rif?: string;

  @Prop()
  address?: string;

  @Prop()
  phone?: string;

  @Prop()
  email?: string;

  @Prop()
  website?: string;

  @Prop()
  logoUrl?: string;

  @Prop()
  pagoMovilPhone?: string;

  @Prop()
  pagoMovilCedula?: string;

  @Prop()
  pagoMovilBank?: string;

  @Prop()
  receiptSubtitle?: string;

  @Prop()
  receiptFooter?: string;

  @Prop({ default: 16 })
  taxPercent?: number;

  @Prop({ default: true })
  isActive: boolean;
}

export const StoreSchema = SchemaFactory.createForClass(Store);
