import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Customer, CustomerDocument } from './schemas/customer.schema';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Injectable()
export class CustomersService {
  constructor(
    @InjectModel(Customer.name) private customerModel: Model<CustomerDocument>,
  ) {}

  async create(createCustomerDto: CreateCustomerDto) {
    const customer = await this.customerModel.create(createCustomerDto);
    const obj = customer.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async findAll() {
    const customers = await this.customerModel.find().lean().exec();
    return customers.map((customer) => ({ ...customer, id: customer._id }));
  }

  async findById(id: string) {
    const customer = await this.customerModel.findOne({ _id: id }).lean().exec();
    if (!customer) {
      throw new NotFoundException(`Cliente con id ${id} no encontrado`);
    }
    return { ...customer, id: customer._id };
  }

  async search(query: string) {
    const customers = await this.customerModel
      .find({
        $or: [
          { name: { $regex: query, $options: 'i' } },
          { email: { $regex: query, $options: 'i' } },
          { phone: { $regex: query, $options: 'i' } },
          { identificationId: { $regex: query, $options: 'i' } },
          { memberAction: { $regex: query, $options: 'i' } },
        ],
      })
      .lean()
      .exec();
    return customers.map((customer) => ({ ...customer, id: customer._id }));
  }

  async findByMemberAction(action: string) {
    const customers = await this.customerModel
      .find({ memberAction: action })
      .lean()
      .exec();
    return customers.map((customer) => ({ ...customer, id: customer._id }));
  }

  async update(id: string, updateCustomerDto: UpdateCustomerDto) {
    const customer = await this.customerModel
      .findOneAndUpdate({ _id: id }, updateCustomerDto, { new: true })
      .lean()
      .exec();

    if (!customer) {
      throw new NotFoundException(`Cliente con id ${id} no encontrado`);
    }

    return { ...customer, id: customer._id };
  }

  async softDelete(id: string) {
    const customer = await this.customerModel
      .findOneAndUpdate({ _id: id }, { isActive: false }, { new: true })
      .lean()
      .exec();

    if (!customer) {
      throw new NotFoundException(`Cliente con id ${id} no encontrado`);
    }

    return { ...customer, id: customer._id };
  }
}
