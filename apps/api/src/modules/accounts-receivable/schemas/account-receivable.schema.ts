import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type AccountReceivableDocument = HydratedDocument<AccountReceivable>;

@Schema({ timestamps: true, collection: 'accountReceivables' })
export class AccountReceivable {
  @Prop({ type: String, default: () => new Types.ObjectId().toString() })
  _id: string;

  @Prop({ required: true, index: true, default: 'arena' })
  storeId: string;

  @Prop()
  customerId?: string;

  @Prop({ required: true })
  customerName: string;

  @Prop()
  orderId: string;

  @Prop({ required: true })
  invoiceNumber: string;

  @Prop({ required: true })
  amount: number;

  @Prop({ default: 0 })
  paidAmount: number;

  @Prop({ required: true })
  dueDate: Date;

  @Prop({ default: 'pending' })
  status: string;

  @Prop()
  description: string;

  @Prop()
  isMerged: boolean;

  @Prop()
  mergedIntoId: string;

  @Prop()
  isConsolidated: boolean;

  @Prop([String])
  mergedAccountIds: string[];

  @Prop([String])
  mergedOrderIds: string[];

  @Prop()
  lastNotificationAt: Date;

  @Prop()
  lastNotificationChannel: string;

  @Prop()
  budgetId?: string;
}

export const AccountReceivableSchema =
  SchemaFactory.createForClass(AccountReceivable);
