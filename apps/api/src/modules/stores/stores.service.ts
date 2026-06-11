import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Store, StoreDocument } from './schemas/store.schema';
import { CreateStoreDto } from './dto/create-store.dto';

@Injectable()
export class StoresService {
  constructor(
    @InjectModel(Store.name) private storeModel: Model<StoreDocument>,
  ) {}

  async findAll(): Promise<Store[]> {
    return this.storeModel.find({ isActive: true }).lean();
  }

  async findByStoreId(storeId: string): Promise<Store> {
    const store = await this.storeModel.findOne({ storeId }).lean();
    if (!store) throw new NotFoundException(`Tienda '${storeId}' no encontrada`);
    return store;
  }

  async create(dto: CreateStoreDto): Promise<Store> {
    const store = new this.storeModel(dto);
    return store.save();
  }

  async update(storeId: string, dto: Partial<CreateStoreDto>): Promise<Store> {
    const store = await this.storeModel.findOneAndUpdate(
      { storeId },
      { $set: dto },
      { new: true },
    );
    if (!store) throw new NotFoundException(`Tienda '${storeId}' no encontrada`);
    return store;
  }
}
