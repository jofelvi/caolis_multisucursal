import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Payment, PaymentDocument } from './schemas/payment.schema';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { UpdatePaymentDto } from './dto/update-payment.dto';
import { PaymentStatusEnum } from '@arena/types';
import { ProductsService } from '../products/products.service';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectModel(Payment.name) private paymentModel: Model<PaymentDocument>,
    @InjectModel('Order') private orderModel: any,
    @InjectModel('PagoMovil') private pagoMovilModel: Model<any>,
    private readonly productsService: ProductsService,
  ) {}

  async create(createPaymentDto: CreatePaymentDto) {
    // Merge paymentMethod (APK) → method (campo canonico).
    const method = createPaymentDto.method ?? createPaymentDto.paymentMethod;
    if (!method) {
      throw new BadRequestException('method o paymentMethod es requerido');
    }
    // reference (APK) → transactionId (canonico) si no viene transactionId
    const transactionId = createPaymentDto.transactionId ?? createPaymentDto.reference;

    const payment = await this.paymentModel.create({
      ...createPaymentDto,
      method,
      transactionId,
      createdAt: new Date(),
    });

    // Update order's paymentStatus + descontar inventario al pagar
    const order = await this.orderModel.findOne({ _id: createPaymentDto.orderId });
    if (order) {
      const allPayments = await this.paymentModel.find({
        orderId: createPaymentDto.orderId,
      });
      const totalPaid = allPayments.reduce((sum, p) => sum + p.amount, 0);
      const wasAlreadyPaid = order.paymentStatus === PaymentStatusEnum.PAID;

      if (totalPaid >= order.total) {
        await this.orderModel.updateOne(
          { _id: createPaymentDto.orderId },
          { paymentStatus: PaymentStatusEnum.PAID },
        );

        // Descontar inventario solo si la orden acaba de pasar a PAID
        // (evita doble descuento si se registran más pagos sobre una orden ya pagada)
        if (!wasAlreadyPaid && order.items?.length > 0) {
          await this.productsService.decrementStockForItems(order.items).catch(
            (err) => console.warn('[PaymentsService] decrementStock error:', err?.message),
          );
        }
      } else if (totalPaid > 0) {
        await this.orderModel.updateOne(
          { _id: createPaymentDto.orderId },
          { paymentStatus: PaymentStatusEnum.PARTIAL },
        );
      }
    }

    const obj = payment.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async findAll(filters?: { orderId?: string }) {
    const query: any = {};

    if (filters?.orderId) {
      query.orderId = filters.orderId;
    }

    const payments = await this.paymentModel
      .find(query)
      .lean()
      .sort({ createdAt: -1 })
      .exec();
    return payments.map((payment) => ({ ...payment, id: payment._id }));
  }

  async findByOrderId(orderId: string) {
    const payments = await this.paymentModel
      .find({ orderId })
      .lean()
      .sort({ createdAt: -1 })
      .exec();
    return payments.map((payment) => ({ ...payment, id: payment._id }));
  }

  async checkReference(reference: string) {
    const payment = await this.paymentModel.findOne({
      transactionId: reference,
    });
    return { exists: !!payment };
  }

  /**
   * Parsea una referencia que puede venir concatenada por el mesonero
   * (ej: "5987/5986/4492" cuando paga con 3 vouchers en una sola entrada).
   * Devuelve cada parte individual >= 4 chars, sin duplicados.
   */
  private splitReferences(reference: string): string[] {
    if (!reference) return [];
    // Separadores aceptados: / , ; | + - espacios y saltos de linea.
    // Cualquier ruido no-numerico se descarta. Luego nos quedamos con
    // tokens de 4+ digitos (referencias bancarias estandar).
    const parts = reference
      .split(/[\/,;|+\-\s\n\r]+/)
      .map((s) => s.replace(/[^0-9]/g, '').trim())
      .filter((s) => s.length >= 4);
    return Array.from(new Set(parts));
  }

  /**
   * Check si una referencia (o cada una de sus partes si viene concatenada)
   * ya esta usada. Busca en 3 fuentes:
   *   1) payments.transactionId / reference
   *   2) pagoMoviles.referenceNumber
   *   3) orders.pendingPayments[].reference (cobros pendientes verificacion)
   *
   * Devuelve { conflicts: [...] } con TODOS los conflictos encontrados, o
   * { conflicts: [] } si esta limpia. El frontend itera y muestra cada uno.
   *
   * Mantiene compat con consumidores existentes que esperan el primer
   * conflicto: si llaman como `if (await checkReferenceUsed(...))` el
   * objeto siempre es truthy, asi que se chequea `.conflicts.length > 0`
   * o se accede al primer elemento via `.conflicts[0]`.
   */
  async checkReferenceUsed(reference: string, excludeOrderId?: string, method?: string) {
    const conflicts: any[] = [];
    const parts = this.splitReferences(reference);
    if (parts.length === 0) return null;

    // PAGO_MOVIL usa un sistema de numeracion independiente al de tarjetas/transferencias.
    // Si se indica el metodo, solo comparamos contra registros del mismo metodo para
    // evitar falsos positivos (ej: ref "0087" de Pago Movil no bloquea ref "0087" de tarjeta).
    const isPagoMovil = method === 'PAGO_MOVIL';
    const skipPagoMovil = !!method && !isPagoMovil;
    const skipCards = !!method && isPagoMovil;

    for (const part of parts) {
      // 1. payments por transactionId O reference
      if (!skipCards) {
        const methodFilter = method ? { method } : {};
        const payments: any[] = await this.paymentModel
          .find({
            ...methodFilter,
            $or: [
              { transactionId: part },
              { reference: part },
              { transactionId: { $regex: `(^|[\\/,;\\s])${part}($|[\\/,;\\s])` } },
              { reference: { $regex: `(^|[\\/,;\\s])${part}($|[\\/,;\\s])` } },
            ],
          })
          .lean()
          .exec();
        for (const p of payments) {
          if (excludeOrderId && p.orderId === excludeOrderId) continue;
          conflicts.push({
            part,
            source: 'payments',
            paymentId: p._id,
            orderId: p.orderId,
            amount: p.amount,
            method: p.method,
            createdAt: p.createdAt,
          });
        }
      }

      // 2. pagoMoviles — solo si el metodo es PAGO_MOVIL o no se especifica metodo
      if (!skipPagoMovil) {
        const pagoMoviles: any[] = await this.pagoMovilModel
          .find({ referenceNumber: part })
          .lean()
          .exec();
        for (const pm of pagoMoviles) {
          if (excludeOrderId && pm.orderId === excludeOrderId) continue;
          conflicts.push({
            part,
            source: 'pagoMoviles',
            paymentId: pm._id,
            orderId: pm.orderId,
            amount: pm.expectedAmount ?? pm.expectedAmountUSD ?? 0,
            method: 'PAGO_MOVIL',
            createdAt: pm.createdAt,
          });
        }
      }

      // 3. orders.pendingPayments[].reference (cobros pendientes de verificacion)
      const pendingQuery: any = {
        'pendingPayments.reference': {
          $regex: `(^|[\\/,;\\s])${part}($|[\\/,;\\s])`,
        },
      };
      // Si se especifica metodo, filtrar tambien por metodo en el array
      if (method) {
        pendingQuery['pendingPayments.method'] = method;
      }
      const ordersPend: any[] = await this.orderModel
        .find(pendingQuery)
        .lean()
        .exec();
      for (const o of ordersPend) {
        if (excludeOrderId && o._id === excludeOrderId) continue;
        const matchPp = (o.pendingPayments || []).find((pp: any) => {
          const refMatch = (pp.reference || '').includes(part);
          const methodMatch = !method || pp.method === method;
          return refMatch && methodMatch;
        });
        if (!matchPp) continue;
        conflicts.push({
          part,
          source: 'pendingPayments',
          orderId: o._id,
          amount: matchPp?.amount ?? o.total,
          method: matchPp?.method,
          reference: matchPp?.reference,
          createdAt: o.createdAt,
        });
      }
    }

    if (conflicts.length === 0) return null;
    return { ...conflicts[0], conflicts };
  }

  async findById(id: string) {
    const payment = await this.paymentModel.findOne({ _id: id }).lean().exec();
    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }
    return { ...payment, id: payment._id };
  }

  async update(id: string, updatePaymentDto: UpdatePaymentDto) {
    const payment = await this.paymentModel.findOneAndUpdate(
      { _id: id },
      { ...updatePaymentDto, updatedAt: new Date() },
      { new: true },
    ).lean().exec();
    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }
    return { ...payment, id: payment._id };
  }

  async remove(id: string) {
    const payment = await this.paymentModel.findOne({ _id: id }).exec();
    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }

    await this.paymentModel.deleteOne({ _id: id });
    return { message: 'Payment deleted successfully' };
  }
}
