import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PrintJob, PrintJobDocument, PrintJobStatus } from './schemas/print-job.schema';
import { CreatePrintJobDto } from './dto/create-print-job.dto';
import { UpdatePrintJobStatusDto } from './dto/update-print-job-status.dto';
import { PrintGateway } from '../websockets/gateways/print.gateway';

@Injectable()
export class PrintQueueService {
  constructor(
    @InjectModel(PrintJob.name) private printJobModel: Model<PrintJobDocument>,
    private readonly printGateway: PrintGateway,
  ) {}

  async create(createPrintJobDto: CreatePrintJobDto) {
    const printJob = await this.printJobModel.create(createPrintJobDto);
    const obj = printJob.toObject();
    const serialized = { ...obj, id: String(obj._id) };
    // Notifica a los print-services conectados por WebSocket
    this.printGateway.emitNewJob(serialized);
    return serialized;
  }

  async findAll() {
    const printJobs = await this.printJobModel.find().lean().exec();
    return printJobs.map((job) => ({ ...job, id: job._id }));
  }

  async findPending() {
    const printJobs = await this.printJobModel
      .find({ status: PrintJobStatus.PENDING })
      .lean()
      .exec();
    return printJobs.map((job) => ({ ...job, id: job._id }));
  }

  async findById(id: string) {
    const printJob = await this.printJobModel.findOne({ _id: id }).lean().exec();
    if (!printJob) {
      throw new NotFoundException(`Print job with id ${id} not found`);
    }
    return { ...printJob, id: printJob._id };
  }

  async updateStatus(id: string, updateDto: UpdatePrintJobStatusDto) {
    const printJob = await this.printJobModel
      .findOneAndUpdate({ _id: id }, updateDto, { new: true })
      .lean()
      .exec();

    if (!printJob) {
      throw new NotFoundException(`Print job with id ${id} not found`);
    }

    const serialized = { ...printJob, id: printJob._id };
    this.printGateway.emitStatusChanged(serialized);
    return serialized;
  }
}
