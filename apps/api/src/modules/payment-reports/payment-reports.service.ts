import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  PaymentReport,
  PaymentReportDocument,
} from './schemas/payment-report.schema';
import { CreatePaymentReportDto } from './dto/create-payment-report.dto';
import {
  ApprovePaymentReportDto,
  RejectPaymentReportDto,
} from './dto/review-payment-report.dto';

@Injectable()
export class PaymentReportsService {
  constructor(
    @InjectModel(PaymentReport.name)
    private paymentReportModel: Model<PaymentReportDocument>,
  ) {}

  async create(createPaymentReportDto: CreatePaymentReportDto) {
    const report = await this.paymentReportModel.create({
      ...createPaymentReportDto,
      status: 'pending_review',
      reportedAt: new Date(),
    });
    const obj = report.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async findAll(filters?: { status?: string }) {
    let query = this.paymentReportModel.find();

    if (filters?.status) {
      query = query.where('status').equals(filters.status);
    }

    const reports = await query.lean().exec();
    return reports.map((report) => ({ ...report, id: report._id }));
  }

  async findById(id: string) {
    const report = await this.paymentReportModel.findOne({ _id: id }).lean().exec();
    if (!report) {
      throw new NotFoundException(
        `Reporte de pago con id ${id} no encontrado`,
      );
    }
    return { ...report, id: report._id };
  }

  async approve(id: string, approvePaymentReportDto: ApprovePaymentReportDto) {
    const report = await this.paymentReportModel
      .findOneAndUpdate(
        { _id: id },
        {
          status: 'approved',
          reviewedAt: new Date(),
        },
        { new: true },
      )
      .lean()
      .exec();

    if (!report) {
      throw new NotFoundException(
        `Reporte de pago con id ${id} no encontrado`,
      );
    }

    return { ...report, id: report._id };
  }

  async reject(id: string, rejectPaymentReportDto: RejectPaymentReportDto) {
    const report = await this.paymentReportModel
      .findOneAndUpdate(
        { _id: id },
        {
          status: 'rejected',
          rejectionReason: rejectPaymentReportDto.rejectionReason,
          reviewedAt: new Date(),
        },
        { new: true },
      )
      .lean()
      .exec();

    if (!report) {
      throw new NotFoundException(
        `Reporte de pago con id ${id} no encontrado`,
      );
    }

    return { ...report, id: report._id };
  }
}
