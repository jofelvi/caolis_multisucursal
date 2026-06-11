import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Payroll, PayrollDocument } from './schemas/payroll.schema';
import { CreatePayrollDto } from './dto/create-payroll.dto';
import { UpdatePayrollDto } from './dto/update-payroll.dto';
import { UpdatePayrollStatusDto } from './dto/update-payroll-status.dto';

@Injectable()
export class PayrollService {
  constructor(
    @InjectModel(Payroll.name) private payrollModel: Model<PayrollDocument>,
  ) {}

  async create(createPayrollDto: CreatePayrollDto) {
    const payroll = await this.payrollModel.create(createPayrollDto);
    const obj = payroll.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async findAll(filters?: {
    employeeId?: string;
    month?: number;
    year?: number;
  }) {
    let query = this.payrollModel.find();

    if (filters?.employeeId) {
      query = query.where('employeeId').equals(filters.employeeId);
    }

    if (filters?.month) {
      query = query.where('period.month').equals(filters.month);
    }

    if (filters?.year) {
      query = query.where('period.year').equals(filters.year);
    }

    const payrolls = await query.lean().exec();
    return payrolls.map((payroll) => ({ ...payroll, id: payroll._id }));
  }

  async findById(id: string) {
    const payroll = await this.payrollModel.findOne({ _id: id }).lean().exec();
    if (!payroll) {
      throw new NotFoundException(`Nómina con id ${id} no encontrada`);
    }
    return { ...payroll, id: payroll._id };
  }

  async update(id: string, updatePayrollDto: UpdatePayrollDto) {
    const payroll = await this.payrollModel
      .findOneAndUpdate({ _id: id }, updatePayrollDto, { new: true })
      .lean()
      .exec();

    if (!payroll) {
      throw new NotFoundException(`Nómina con id ${id} no encontrada`);
    }

    return { ...payroll, id: payroll._id };
  }

  async updateStatus(id: string, updatePayrollStatusDto: UpdatePayrollStatusDto) {
    const payroll = await this.payrollModel
      .findOneAndUpdate(
        { _id: id },
        { status: updatePayrollStatusDto.status },
        { new: true },
      )
      .lean()
      .exec();

    if (!payroll) {
      throw new NotFoundException(`Nómina con id ${id} no encontrada`);
    }

    return { ...payroll, id: payroll._id };
  }

  async softDelete(id: string) {
    const payroll = await this.payrollModel
      .findOneAndUpdate({ _id: id }, { status: 'cancelled' }, { new: true })
      .lean()
      .exec();

    if (!payroll) {
      throw new NotFoundException(`Nómina con id ${id} no encontrada`);
    }

    return { ...payroll, id: payroll._id };
  }
}
