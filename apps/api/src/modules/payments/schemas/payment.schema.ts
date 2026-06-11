import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { PaymentMethodEnum } from '@arena/types';

export type PaymentDocument = HydratedDocument<Payment>;

@Schema({ timestamps: true, collection: 'payments' })
export class Payment {
  @Prop({ type: String, default: () => new Types.ObjectId().toString() })
  _id: string;

  @Prop({ required: true, index: true, default: 'arena' })
  storeId: string;

  @Prop({ required: true })
  orderId: string;

  @Prop({ required: true })
  amount: number;

  @Prop({
    required: true,
    enum: Object.values(PaymentMethodEnum),
  })
  method: string;

  @Prop()
  transactionId?: string;

  @Prop()
  status?: string;

  @Prop()
  notes?: string;

  @Prop({ required: true })
  userId: string;

  @Prop()
  bcvRate?: number;

  @Prop()
  expectedAmountBS?: number;

  @Prop()
  proofImageUrl?: string;
}

export const PaymentSchema = SchemaFactory.createForClass(Payment);
