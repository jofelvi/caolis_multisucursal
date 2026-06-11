import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type TipDocument = HydratedDocument<Tip>;

@Schema({ timestamps: true, collection: 'tips' })
export class Tip {
  @Prop({ type: String, default: () => new Types.ObjectId().toString() })
  _id: string;

  @Prop({ required: true, index: true, default: 'arena' })
  storeId: string;

  @Prop({ required: true })
  orderId: string;

  @Prop({ required: true })
  waiterId: string;

  @Prop({ required: true })
  waiterName: string;

  @Prop({ required: true })
  amount: number;

  @Prop({ required: true })
  userId: string;
}

export const TipSchema = SchemaFactory.createForClass(Tip);
