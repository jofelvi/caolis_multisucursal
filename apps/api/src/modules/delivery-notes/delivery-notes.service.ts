import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DeliveryNote, DeliveryNoteDocument } from './schemas/delivery-note.schema';
import { CreateDeliveryNoteDto } from './dto/create-delivery-note.dto';
import { ProductsService } from '../products/products.service';
import { InvoicesService } from '../invoices/invoices.service';

@Injectable()
export class DeliveryNotesService {
  constructor(
    @InjectModel(DeliveryNote.name) private noteModel: Model<DeliveryNoteDocument>,
    private readonly productsService: ProductsService,
    private readonly invoicesService: InvoicesService,
  ) {}

  // ── Generador de número correlativo ─────────────────────────────────────
  private async generateNoteNumber(storeId: string): Promise<string> {
    const count = await this.noteModel.countDocuments({ storeId });
    return `ND-${String(count + 1).padStart(6, '0')}`;
  }

  // ── CRUD básico ──────────────────────────────────────────────────────────

  async findAll(storeId?: string) {
    const query = storeId ? { storeId } : {};
    return this.noteModel.find(query).sort({ createdAt: -1 }).lean();
  }

  async findById(id: string) {
    const note = await this.noteModel.findOne({ _id: id }).lean();
    if (!note) throw new NotFoundException(`Nota de entrega ${id} no encontrada`);
    return note;
  }

  async create(dto: CreateDeliveryNoteDto) {
    const storeId = dto.storeId || 'la-soledad';
    const noteNumber = await this.generateNoteNumber(storeId);
    const taxPercent = dto.taxPercent ?? 16;

    const subtotal = dto.items.reduce((s, i) => s + i.total, 0);
    const tax = Math.round(subtotal * taxPercent / 100 * 100) / 100;
    const total = Math.round((subtotal + tax) * 100) / 100;

    const note = new this.noteModel({
      ...dto,
      storeId,
      noteNumber,
      subtotal,
      tax,
      total,
      taxPercent,
      status: 'draft',
    });
    const saved = await note.save();
    return { ...saved.toObject(), id: String(saved._id) };
  }

  async update(id: string, dto: Partial<CreateDeliveryNoteDto>) {
    const note = await this.noteModel.findOne({ _id: id });
    if (!note) throw new NotFoundException(`Nota ${id} no encontrada`);
    if (note.status !== 'draft') throw new BadRequestException('Solo se pueden editar notas en borrador');

    const taxPercent = dto.taxPercent ?? note.taxPercent ?? 16;
    const items = dto.items ?? note.items;
    const subtotal = items.reduce((s, i) => s + i.total, 0);
    const tax = Math.round(subtotal * taxPercent / 100 * 100) / 100;
    const total = Math.round((subtotal + tax) * 100) / 100;

    Object.assign(note, { ...dto, subtotal, tax, total, taxPercent });
    const saved = await note.save();
    return { ...saved.toObject(), id: String(saved._id) };
  }

  // ── Confirmar: descuenta stock en origen ─────────────────────────────────
  async confirm(id: string) {
    const note = await this.noteModel.findOne({ _id: id });
    if (!note) throw new NotFoundException(`Nota ${id} no encontrada`);
    if (note.status !== 'draft') throw new BadRequestException('La nota ya fue confirmada o cancelada');

    // Descontar stock del almacén origen
    await Promise.all(
      note.items.map(item =>
        this.productsService.decrementStock(item.productId, item.quantity).catch(
          err => console.warn(`[DeliveryNotes] decrementStock error ${item.productId}:`, err?.message),
        ),
      ),
    );

    note.status = 'confirmed';
    note.confirmedAt = new Date();
    const saved = await note.save();
    return { ...saved.toObject(), id: String(saved._id) };
  }

  // ── Marcar entregada: incrementa stock en destino (si es interno) ────────
  async markDelivered(id: string) {
    const note = await this.noteModel.findOne({ _id: id });
    if (!note) throw new NotFoundException(`Nota ${id} no encontrada`);
    if (note.status !== 'confirmed') throw new BadRequestException('La nota debe estar confirmada antes de marcar como entregada');

    // Si es interna, sumar stock en la sucursal destino
    // (el storeId de los productos se mantiene único; el stock es global por productId)
    if (note.destType === 'internal') {
      await Promise.all(
        note.items.map(item =>
          this.productsService.incrementStock(item.productId, item.quantity).catch(
            err => console.warn(`[DeliveryNotes] incrementStock dest error ${item.productId}:`, err?.message),
          ),
        ),
      );
    }

    note.status = 'delivered';
    note.deliveredAt = new Date();
    const saved = await note.save();
    return { ...saved.toObject(), id: String(saved._id) };
  }

  // ── Cancelar: revierte stock si ya estaba confirmada ────────────────────
  async cancel(id: string) {
    const note = await this.noteModel.findOne({ _id: id });
    if (!note) throw new NotFoundException(`Nota ${id} no encontrada`);
    if (note.status === 'delivered') throw new BadRequestException('No se puede cancelar una nota ya entregada');
    if (note.status === 'cancelled') throw new BadRequestException('La nota ya está cancelada');

    // Si estaba confirmada, revertir el stock descontado
    if (note.status === 'confirmed') {
      await Promise.all(
        note.items.map(item =>
          this.productsService.incrementStock(item.productId, item.quantity).catch(
            err => console.warn(`[DeliveryNotes] revert stock error ${item.productId}:`, err?.message),
          ),
        ),
      );
    }

    note.status = 'cancelled';
    const saved = await note.save();
    return { ...saved.toObject(), id: String(saved._id) };
  }

  // ── Generar factura a partir de la nota ──────────────────────────────────
  async generateInvoice(id: string) {
    const note = await this.noteModel.findOne({ _id: id }).lean();
    if (!note) throw new NotFoundException(`Nota ${id} no encontrada`);
    if (note.invoiceId) throw new BadRequestException('Esta nota ya tiene una factura asociada');
    if (!['confirmed', 'delivered'].includes(note.status)) {
      throw new BadRequestException('La nota debe estar confirmada o entregada para generar factura');
    }

    const invoice = await this.invoicesService.create({
      invoiceNumber: note.noteNumber.replace('ND-', 'FAC-'),
      customerId: note.customerId,
      customerName: note.customerName || note.destStoreName || 'Sin nombre',
      customerRif: note.customerRif,
      customerAddress: note.customerAddress,
      subtotal: note.subtotal,
      tax: note.tax,
      total: note.total,
      currency: note.currency,
      items: note.items.map(i => ({
        productId: i.productId,
        name: i.name,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        total: i.total,
      })),
      storeId: note.storeId,
    } as any);

    await this.noteModel.updateOne({ _id: id }, { $set: { invoiceId: invoice.id || (invoice as any)._id } });

    return { note: { ...note, invoiceId: invoice.id }, invoice };
  }
}
