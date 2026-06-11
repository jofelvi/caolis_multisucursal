import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel, InjectConnection } from '@nestjs/mongoose';
import { Model, Connection } from 'mongoose';
import { Invoice, InvoiceDocument } from './schemas/invoice.schema';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';

@Injectable()
export class InvoicesService {
  constructor(
    @InjectModel(Invoice.name) private invoiceModel: Model<InvoiceDocument>,
    @InjectModel('Order') private orderModel: any,
    @InjectModel('User') private userModel: any,
    @InjectModel('Payment') private paymentModel: any,
    @InjectModel('Product') private productModel: any,
    @InjectModel('Customer') private customerModel: any,
    @InjectConnection() private connection: Connection,
  ) {}

  /**
   * Devuelve el siguiente numero de control fiscal correlativo.
   * Usa la collection 'counters' con findOneAndUpdate atomico ($inc) para
   * garantizar unicidad sin importar concurrencia.
   * Formato: NN-NNNNNNNN (default 8 digitos con padding 0).
   */
  async getNextControlNumber(): Promise<{ controlNumber: string; seq: number }> {
    const result = await this.connection.collection('counters').findOneAndUpdate(
      { _id: 'invoice_control_number' as unknown as never },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after' },
    );
    const seq = (result?.seq as number) ?? 1;
    const controlNumber = `00-${String(seq).padStart(8, '0')}`;
    return { controlNumber, seq };
  }

  async create(createInvoiceDto: CreateInvoiceDto) {
    const invoice = await this.invoiceModel.create({
      ...createInvoiceDto,
      createdAt: new Date(),
    });

    const obj = invoice.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async findAll() {
    const invoices = await this.invoiceModel.find().lean().sort({ createdAt: -1 }).exec();
    return invoices.map((invoice) => ({ ...invoice, id: invoice._id }));
  }

  async findById(id: string) {
    const invoice = await this.invoiceModel.findOne({ _id: id }).lean().exec();
    if (!invoice) {
      throw new NotFoundException(`Invoice with ID ${id} not found`);
    }
    return { ...invoice, id: invoice._id };
  }

  async findByNumber(number: string) {
    const invoice = await this.invoiceModel.findOne({
      invoiceNumber: number,
    }).lean().exec();
    if (!invoice) {
      throw new NotFoundException(`Invoice with number ${number} not found`);
    }
    return { ...invoice, id: invoice._id };
  }

  async findByOrderId(orderId: string) {
    const invoice = await this.invoiceModel.findOne({
      orderId,
    }).lean().exec();
    if (!invoice) {
      throw new NotFoundException(
        `Invoice for order ${orderId} not found`,
      );
    }
    return { ...invoice, id: invoice._id };
  }

  async findDetails(id: string) {
    const invoice = await this.invoiceModel.findOne({ _id: id }).lean().exec();
    if (!invoice) {
      throw new NotFoundException(`Invoice with ID ${id} not found`);
    }

    const invoiceObj = { ...invoice, id: invoice._id };

    let order: any = null;
    let customer: any = null;
    let user: any = null;
    let enrichedItems: any[] = [];
    let payments: any[] = [];

    if (invoice.orderId) {
      order = await this.orderModel.findOne({ _id: invoice.orderId }).lean().exec();

      if (order) {
        // Enrich items with product data
        const productIds = (order.items || []).map((i: any) => i.productId).filter(Boolean);
        const products = await this.productModel.find({ _id: { $in: productIds } }).lean().exec();
        const productMap = new Map(products.map((p: any) => [String(p._id), { ...p, id: p._id }]));

        enrichedItems = (order.items || []).map((item: any) => ({
          ...item,
          product: productMap.get(item.productId) || null,
        }));

        // Fetch payments for this order
        const paymentDocs = await this.paymentModel.find({ orderId: invoice.orderId }).lean().exec();
        payments = paymentDocs.map((p: any) => ({ ...p, id: p._id }));

        // Fetch customer
        if (order.customerId) {
          try {
            customer = await this.customerModel.findOne({ _id: order.customerId }).lean().exec();
            if (customer) customer = { ...customer, id: customer._id };
          } catch { /* ignore */ }
        }

        // Fetch user who created the order
        if (order.userId) {
          try {
            user = await this.userModel.findOne({ _id: order.userId }).lean().exec();
            if (user) user = { ...user, id: user._id };
          } catch { /* ignore */ }
        }

        order = { ...order, id: order._id };
      }
    } else if (invoice.customerId) {
      try {
        customer = await this.customerModel.findOne({ _id: invoice.customerId }).lean().exec();
        if (customer) customer = { ...customer, id: customer._id };
      } catch { /* ignore */ }
    }

    const totalPaid = payments.reduce((sum: number, p: any) => sum + (p.amount || 0), 0);

    return {
      invoice: invoiceObj,
      order,
      customer,
      user,
      enrichedItems,
      payments,
      totalPaid,
    };
  }

  async update(id: string, updateInvoiceDto: UpdateInvoiceDto) {
    const invoice = await this.invoiceModel.findOneAndUpdate(
      { _id: id },
      { ...updateInvoiceDto, updatedAt: new Date() },
      { new: true },
    ).lean().exec();
    if (!invoice) {
      throw new NotFoundException(`Invoice with ID ${id} not found`);
    }
    return { ...invoice, id: invoice._id };
  }

  async remove(id: string) {
    const invoice = await this.invoiceModel.findOne({ _id: id }).exec();
    if (!invoice) {
      throw new NotFoundException(`Invoice with ID ${id} not found`);
    }

    await this.invoiceModel.deleteOne({ _id: id });
    return { message: 'Invoice deleted successfully' };
  }
}
