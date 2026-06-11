import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type DeliveryNoteDocument = HydratedDocument<DeliveryNote>;

export type DeliveryNoteStatus = 'draft' | 'confirmed' | 'delivered' | 'cancelled';
export type DeliveryDestType = 'internal' | 'external';

export interface DeliveryItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

@Schema({ timestamps: true, collection: 'delivery-notes' })
export class DeliveryNote {
  @Prop({ type: String, default: () => new Types.ObjectId().toString() })
  _id: string;

  @Prop({ required: true, index: true, default: 'la-soledad' })
  storeId: string;

  @Prop({ required: true, unique: true })
  noteNumber: string; // ND-000001

  @Prop({ required: true, enum: ['internal', 'external'] })
  destType: DeliveryDestType;

  // Destino interno (otra sucursal Caolis)
  @Prop()
  destStoreId?: string;

  @Prop()
  destStoreName?: string;

  // Destino externo (cliente)
  @Prop()
  customerId?: string;

  @Prop()
  customerName?: string;

  @Prop()
  customerRif?: string;

  @Prop()
  customerAddress?: string;

  @Prop({ type: [Object], default: [] })
  items: DeliveryItem[];

  @Prop({ default: 0 })
  subtotal: number;

  @Prop({ default: 0 })
  tax: number;

  @Prop({ default: 0 })
  total: number;

  @Prop({ default: 'USD' })
  currency: string;

  @Prop({ default: 16 })
  taxPercent: number;

  @Prop({ default: 'draft', enum: ['draft', 'confirmed', 'delivered', 'cancelled'] })
  status: DeliveryNoteStatus;

  @Prop()
  invoiceId?: string;

  @Prop()
  notes?: string;

  @Prop()
  confirmedAt?: Date;

  @Prop()
  deliveredAt?: Date;
}

export const DeliveryNoteSchema = SchemaFactory.createForClass(DeliveryNote);
