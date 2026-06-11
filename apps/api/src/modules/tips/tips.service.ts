import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Tip, TipDocument } from './schemas/tip.schema';
import { CreateTipDto } from './dto/create-tip.dto';
import { UpdateTipDto } from './dto/update-tip.dto';

@Injectable()
export class TipsService {
  constructor(@InjectModel(Tip.name) private tipModel: Model<TipDocument>) {}

  async create(createTipDto: CreateTipDto) {
    const tip = await this.tipModel.create({
      ...createTipDto,
      createdAt: new Date(),
    });

    const obj = tip.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async findAll(filters?: {
    waiterId?: string;
    fromDate?: Date;
    toDate?: Date;
  }) {
    const query: any = {};

    if (filters?.waiterId) {
      query.waiterId = filters.waiterId;
    }

    if (filters?.fromDate || filters?.toDate) {
      query.createdAt = {};
      if (filters.fromDate) {
        query.createdAt.$gte = filters.fromDate;
      }
      if (filters.toDate) {
        query.createdAt.$lte = filters.toDate;
      }
    }

    const tips = await this.tipModel.find(query).lean().sort({ createdAt: -1 }).exec();
    return tips.map((tip) => ({ ...tip, id: tip._id }));
  }

  async findById(id: string) {
    const tip = await this.tipModel.findOne({ _id: id }).lean().exec();
    if (!tip) {
      throw new NotFoundException(`Tip with ID ${id} not found`);
    }
    return { ...tip, id: tip._id };
  }

  async update(id: string, updateTipDto: UpdateTipDto) {
    const tip = await this.tipModel.findOneAndUpdate(
      { _id: id },
      { ...updateTipDto, updatedAt: new Date() },
      { new: true },
    ).lean().exec();
    if (!tip) {
      throw new NotFoundException(`Tip with ID ${id} not found`);
    }
    return { ...tip, id: tip._id };
  }

  async remove(id: string) {
    const tip = await this.tipModel.findOne({ _id: id }).exec();
    if (!tip) {
      throw new NotFoundException(`Tip with ID ${id} not found`);
    }

    await this.tipModel.deleteOne({ _id: id });
    return { message: 'Tip deleted successfully' };
  }
}
