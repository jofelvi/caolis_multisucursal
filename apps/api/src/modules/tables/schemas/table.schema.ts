import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { TableStatusEnum } from '@arena/types';

export type TableDocument = HydratedDocument<Table>;

@Schema({ timestamps: true, collection: 'tables' })
export class Table {
  @Prop({ type: String, default: () => new Types.ObjectId().toString() })
  _id: string;

  @Prop({ required: true, index: true, default: 'arena' })
  storeId: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  number: number;

  @Prop()
  capacity: number;

  @Prop({
    required: true,
    enum: Object.values(TableStatusEnum),
    default: TableStatusEnum.ISAVAILABLE,
  })
  status: string;

  @Prop({ default: true })
  isAvailable: boolean;

  @Prop({ type: String, default: null })
  orderId: string | null;

  // Reserva temporal: un mesonero "toma" la mesa antes de armar el pedido.
  // Si no crea orden y no envia heartbeat en AUTO_RELEASE_MS, el cron la libera.
  @Prop({ type: String, default: null })
  claimedBy: string | null;

  @Prop({ type: String, default: null })
  claimedByName: string | null;

  @Prop({ type: Date, default: null })
  claimedAt: Date | null;
}

export const TableSchema = SchemaFactory.createForClass(Table);
