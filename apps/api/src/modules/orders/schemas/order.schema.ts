import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { OrderStatusEnum, PaymentStatusEnum } from '@arena/types';

export type OrderDocument = HydratedDocument<Order>;

@Schema({ _id: true, timestamps: true })
class OrderItem {
  @Prop({ required: true })
  productId: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  quantity: number;

  @Prop({ required: true })
  unitPrice: number;

  @Prop({ required: true })
  total: number;

  @Prop()
  notes?: string;

  @Prop()
  station?: string;

  @Prop()
  sentQty?: number;

  @Prop()
  printedQty?: number;

  @Prop()
  printedAt?: Date;

  @Prop()
  deliveredQty?: number;

  @Prop()
  addedAt?: Date;

  @Prop()
  addedBy?: string;

  // ───────── Borrado logico (item nunca entregado) ─────────
  // Solo aplica si deliveredQty == 0 al momento del cancel.
  // El item permanece en el array (auditoria) pero se ignora al recalcular
  // subtotal/total. Para entregados se usa noCharge en su lugar.
  @Prop()
  cancelledAt?: Date;

  @Prop()
  cancelledBy?: string;

  @Prop()
  cancelReason?: string;

  // ───────── Cortesia (item entregado pero no cobrado) ─────────
  // El item sigue en factura para inventario y trackeo, pero su precio
  // no suma al subtotal cobrado. Requiere PIN admin obligatorio.
  @Prop({ default: false })
  noCharge?: boolean;

  @Prop()
  noChargeAt?: Date;

  @Prop()
  noChargeBy?: string;

  @Prop()
  noChargeReason?: string;

  @Prop()
  noChargePinValidatedByUserId?: string;

  // Snapshot de deliveredQty al momento de aplicar la cortesia, para auditoria
  // (saber si el cajero la aplico antes o despues de que cocina entregara)
  @Prop()
  noChargeDeliveredQtyAtTime?: number;
}

@Schema({ _id: false, timestamps: false })
class AdditionalNote {
  @Prop({ required: true })
  text: string;

  @Prop({ required: true })
  createdAt: Date;

  @Prop()
  authorId?: string;

  @Prop()
  authorName?: string;
}

@Schema({ _id: true, timestamps: true })
class PendingPayment {
  @Prop({ required: true })
  method: string;

  @Prop({ required: true })
  amount: number;

  @Prop()
  amountBs?: number;

  @Prop()
  reference?: string;

  // Comprobantes + datos Pago Movil por entry (la APK los manda por pago)
  @Prop({ type: [String], default: [] })
  proofUrls?: string[];

  @Prop()
  pagoMovilPhone?: string;

  @Prop()
  pagoMovilCedula?: string;

  @Prop()
  pagoMovilBanco?: string;

  // Resultado del OCR sobre las imagenes del proof. Sin @Prop el strict mode
  // de Mongoose lo descarta silenciosamente y la UI queda en "OCR procesando…"
  // para siempre. Tipado como objeto generico porque el shape lo arma
  // processOcrForOrder y puede evolucionar.
  @Prop({ type: Object })
  ocr?: any;
}

@Schema({ timestamps: true, collection: 'orders' })
export class Order {
  @Prop({ type: String, default: () => new Types.ObjectId().toString() })
  _id: string;

  @Prop({ required: true, index: true, default: 'arena' })
  storeId: string;

  @Prop()
  orderNumber?: string;

  @Prop()
  tableId?: string;

  @Prop()
  waiterId?: string;

  @Prop()
  customerAlias?: string;

  @Prop()
  associateNumber?: string;

  @Prop()
  sector?: string;

  @Prop()
  customerId?: string;

  @Prop({ required: true })
  userId: string;

  @Prop({
    required: true,
    enum: Object.values(OrderStatusEnum),
    default: OrderStatusEnum.PENDING,
  })
  status: string;

  @Prop({ type: [OrderItem], required: true, default: [] })
  items: OrderItem[];

  @Prop({ required: true })
  subtotal: number;

  @Prop({ default: 0 })
  serviceCharge: number;

  @Prop({ required: true })
  tax: number;

  @Prop({ required: true })
  total: number;

  // Suma de items con noCharge:true (cortesias). Sin @Prop el strict mode
  // de Mongoose lo descarta y el frontend no puede mostrar el desglose.
  // Se calcula en recomputeOrderTotals() al cancelar / no-charge / etc.
  @Prop({ default: 0 })
  noChargeAmount?: number;

  @Prop()
  tipAmount?: number;

  @Prop()
  liquidacionId?: string;

  @Prop()
  paymentMethod?: string;

  @Prop()
  orderType?: string;

  @Prop({
    enum: Object.values(PaymentStatusEnum),
    default: PaymentStatusEnum.PENDING,
  })
  paymentStatus?: string;

  @Prop()
  notes?: string;

  @Prop({ type: [AdditionalNote], default: [] })
  additionalNotes?: AdditionalNote[];

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop()
  deletedAt?: Date;

  @Prop()
  deletedBy?: string;

  @Prop()
  deletedReason?: string;

  @Prop()
  paymentReference?: string;

  @Prop()
  bcvRate?: number;

  @Prop()
  paymentAmountBs?: number;

  @Prop({ type: [String], default: [] })
  paymentProofUrls?: string[];

  @Prop()
  pagoMovilPhone?: string;

  @Prop()
  pagoMovilCedula?: string;

  @Prop()
  pagoMovilBanco?: string;

  @Prop({ type: [PendingPayment], default: [] })
  pendingPayments?: PendingPayment[];

  @Prop({ default: false })
  paymentRejected?: boolean;

  @Prop()
  paymentRejectionReason?: string;

  @Prop()
  paymentRejectedAt?: Date;

  @Prop()
  paymentRejectedBy?: string;

  @Prop()
  tableName?: string;

  // Flags de pago de comision al mesonero. Sin estos @Prop el strict mode de
  // Mongoose descarta el $set silenciosamente y la orden sigue apareciendo
  // como pendiente en /private/comisiones aunque el pago ya se registro.
  @Prop({ default: false })
  comisionPagada?: boolean;

  @Prop()
  comisionPagadaAt?: Date;

  @Prop()
  comisionPagoId?: string;
}

export const OrderSchema = SchemaFactory.createForClass(Order);
