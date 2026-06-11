import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PrintLog, PrintLogDocument } from './schemas/print-log.schema';
import { CreatePrintLogDto } from './dto/create-print-log.dto';

@Injectable()
export class PrintLogsService {
  constructor(
    @InjectModel(PrintLog.name) private printLogModel: Model<PrintLogDocument>,
  ) {}

  async create(createPrintLogDto: CreatePrintLogDto) {
    const printLog = await this.printLogModel.create(createPrintLogDto);
    const obj = printLog.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async findByOrderId(orderId: string) {
    const printLogs = await this.printLogModel
      .find({ orderId })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    return printLogs.map((log) => ({ ...log, id: log._id }));
  }

  async findAll() {
    const printLogs = await this.printLogModel
      .find()
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    return printLogs.map((log) => ({ ...log, id: log._id }));
  }

  async findById(id: string) {
    const printLog = await this.printLogModel.findOne({ _id: id }).lean().exec();
    if (!printLog) {
      throw new NotFoundException(`Print log with id ${id} not found`);
    }
    return { ...printLog, id: printLog._id };
  }
}
