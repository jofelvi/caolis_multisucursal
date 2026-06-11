import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Member, MemberDocument } from './schemas/member.schema';

@Injectable()
export class PublicService {
  constructor(
    @InjectModel('AccountReceivable')
    private accountReceivableModel: Model<any>,
    @InjectModel('Order') private orderModel: Model<any>,
    @InjectModel('Customer') private customerModel: Model<any>,
    @InjectModel(Member.name) private memberModel: Model<MemberDocument>,
  ) {}

  async getAccountReceivableInfo(id: string) {
    const ar: any = await this.accountReceivableModel
      .findOne({ _id: id })
      .select(
        'customerId totalAmount paidAmount pendingAmount status createdAt updatedAt',
      )
      .lean()
      .exec();

    if (!ar) {
      throw new NotFoundException(
        `Accounts Receivable with id ${id} not found`,
      );
    }

    return { ...ar, id: ar._id };
  }

  async getOrderByIdOrInvoiceNumber(identifier: string) {
    let order: any = await this.orderModel
      .findOne({ _id: identifier })
      .lean()
      .exec();

    if (!order) {
      order = await this.orderModel
        .findOne({ invoiceNumber: identifier })
        .lean()
        .exec();
    }

    if (!order) {
      throw new NotFoundException(`Order with identifier ${identifier} not found`);
    }

    return { ...order, id: order._id };
  }

  async getAccountReceivableByInvoiceNumber(invoiceNumber: string) {
    const ar: any = await this.accountReceivableModel
      .findOne({ invoiceNumber, isMerged: { $ne: true } })
      .lean()
      .exec();

    if (!ar) {
      throw new NotFoundException(
        `Account receivable with invoiceNumber ${invoiceNumber} not found`,
      );
    }

    const orderIds: string[] =
      ar.isConsolidated && Array.isArray(ar.mergedOrderIds)
        ? ar.mergedOrderIds
        : ar.orderId
          ? [ar.orderId]
          : [];

    const orders: any[] = orderIds.length
      ? await this.orderModel
          .find({ _id: { $in: orderIds } })
          .lean()
          .exec()
      : [];

    const normalizedOrders = orders.map((o) => ({ ...o, id: o._id }));

    let customer: any = null;
    if (ar.customerId) {
      customer = await this.customerModel
        .findOne({ _id: ar.customerId })
        .select('name phone email')
        .lean()
        .exec();
      if (customer) customer = { ...customer, id: customer._id };
    }

    return {
      account: { ...ar, id: ar._id },
      orders: normalizedOrders,
      customer,
    };
  }

  async getMemberLookupByAction(action: string) {
    // Primero buscar en coleccion `members` (socios pre-registrados)
    const member = await this.memberModel
      .findOne({ _id: action })
      .lean()
      .exec();
    if (member) {
      return {
        accion: member.accion,
        cedula: member.cedula,
        nombre: member.nombre,
      };
    }

    // Fallback: customers con actionNumber
    const customer: any = await this.customerModel
      .findOne({ actionNumber: action })
      .select('id name email phone actionNumber isMember createdAt')
      .lean()
      .exec();

    if (!customer) {
      throw new NotFoundException(`Member with action number ${action} not found`);
    }

    return { ...customer, id: customer._id };
  }

  async getMemberLookupByCedula(cedula: string) {
    const member = await this.memberModel
      .findOne({ cedula })
      .lean()
      .exec();
    if (!member) {
      throw new NotFoundException(`Member with cedula ${cedula} not found`);
    }
    return {
      accion: member.accion,
      cedula: member.cedula,
      nombre: member.nombre,
    };
  }
}
