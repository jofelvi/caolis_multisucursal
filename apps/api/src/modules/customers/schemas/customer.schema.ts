import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { IdentificationType } from '@arena/types';

export type CustomerDocument = HydratedDocument<Customer>;

@Schema({ timestamps: true, collection: 'customers' })
export class Customer {
  @Prop({ type: String, default: () => new Types.ObjectId().toString() })
  _id: string;

  @Prop({ required: true, index: true, default: 'arena' })
  storeId: string;

  @Prop({ required: true })
  name: string;

  @Prop()
  email: string;

  @Prop()
  phone: string;

  @Prop()
  address: string;

  @Prop()
  identificationId: string;

  @Prop({
    enum: Object.values(IdentificationType),
  })
  identificationType: string;

  @Prop()
  rif: string;

  @Prop({ default: true })
  isActive: boolean;

  @Prop()
  linkedUserId: string;

  @Prop()
  memberAction: string;

  @Prop()
  memberCreditLimit: number;

  @Prop()
  memberCreditUsed: number;

  @Prop()
  memberCreditMonthsPaid: number;
}

export const CustomerSchema = SchemaFactory.createForClass(Customer);
