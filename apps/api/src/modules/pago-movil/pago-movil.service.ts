import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PagoMovil, PagoMovilDocument } from './schemas/pago-movil.schema';
import { CreatePagoMovilDto } from './dto/create-pago-movil.dto';
import {
  UpdatePagoMovilDto,
  VerifyPagoMovilDto,
} from './dto/update-pago-movil.dto';

@Injectable()
export class PagoMovilService {
  constructor(
    @InjectModel(PagoMovil.name)
    private pagoMovilModel: Model<PagoMovilDocument>,
  ) {}

  async create(createPagoMovilDto: CreatePagoMovilDto) {
    const pagoMovil = await this.pagoMovilModel.create({
      ...createPagoMovilDto,
      createdAt: new Date(),
    });

    const obj = pagoMovil.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async findAll(filters?: { orderId?: string; status?: string }) {
    const query: any = {};
    if (filters?.orderId) query.orderId = filters.orderId;
    if (filters?.status) query.status = filters.status;

    const pagoMoviles = await this.pagoMovilModel.find(query).sort({ createdAt: -1 }).lean().exec();
    return pagoMoviles.map((pm) => ({ ...pm, id: pm._id }));
  }

  async findByReference(ref: string) {
    const pagoMovil = await this.pagoMovilModel.findOne({
      referenceNumber: ref,
    }).lean().exec();
    if (!pagoMovil) return null;
    return { ...pagoMovil, id: pagoMovil._id };
  }

  async isVerified(ref: string) {
    const pagoMovil = await this.pagoMovilModel.findOne({
      referenceNumber: ref,
      status: 'verified',
    }).lean().exec();
    if (!pagoMovil) {
      return { isVerified: false, existingPayment: null };
    }
    return { isVerified: true, existingPayment: { ...pagoMovil, id: pagoMovil._id } };
  }

  async verify(verifyDto: VerifyPagoMovilDto) {
    const pagoMovil = await this.pagoMovilModel.findOne({
      referenceNumber: verifyDto.referenceNumber,
    }).lean().exec();

    if (!pagoMovil) {
      throw new NotFoundException(
        `PagoMovil with reference ${verifyDto.referenceNumber} not found`,
      );
    }

    const updated = await this.pagoMovilModel.findOneAndUpdate(
      { _id: pagoMovil._id },
      {
        ...verifyDto,
        verificationDate: new Date(),
        updatedAt: new Date(),
      },
      { new: true },
    ).lean().exec();

    if (!updated) {
      throw new NotFoundException(`Failed to update PagoMovil with ID ${pagoMovil._id}`);
    }

    return { ...updated, id: updated._id };
  }

  async findById(id: string) {
    const pagoMovil = await this.pagoMovilModel.findOne({ _id: id }).lean().exec();
    if (!pagoMovil) {
      throw new NotFoundException(`PagoMovil with ID ${id} not found`);
    }
    return { ...pagoMovil, id: pagoMovil._id };
  }

  async update(id: string, updatePagoMovilDto: UpdatePagoMovilDto) {
    const pagoMovil = await this.pagoMovilModel.findOneAndUpdate(
      { _id: id },
      { ...updatePagoMovilDto, updatedAt: new Date() },
      { new: true },
    ).lean().exec();
    if (!pagoMovil) {
      throw new NotFoundException(`PagoMovil with ID ${id} not found`);
    }
    return { ...pagoMovil, id: pagoMovil._id };
  }

  async remove(id: string) {
    const pagoMovil = await this.pagoMovilModel.findOne({ _id: id }).lean().exec();
    if (!pagoMovil) {
      throw new NotFoundException(`PagoMovil with ID ${id} not found`);
    }

    await this.pagoMovilModel.deleteOne({ _id: id });
    return { message: 'PagoMovil record deleted successfully' };
  }
}
