import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../auth/schemas/user.schema';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
  ) {}

  async findAll() {
    const users = await this.userModel.find().lean().exec();
    return users.map((user) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { passwordHash, ...sanitized } = user;
      return { ...sanitized, id: user._id };
    });
  }

  async findById(id: string) {
    const user = await this.userModel.findOne({ _id: id }).lean().exec();
    if (!user) {
      throw new NotFoundException(`Usuario con id ${id} no encontrado`);
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash, ...sanitized } = user;
    return { ...sanitized, id: user._id };
  }

  async findByEmail(email: string) {
    const user = await this.userModel.findOne({ email }).lean().exec();
    if (!user) {
      throw new NotFoundException(`Usuario con email ${email} no encontrado`);
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash, ...sanitized } = user;
    return { ...sanitized, id: user._id };
  }

  async update(id: string, updateUserDto: UpdateUserDto) {
    if (updateUserDto.email) {
      const existing = await this.userModel
        .findOne({ email: updateUserDto.email })
        .lean()
        .exec();
      if (existing && String(existing._id) !== id) {
        throw new BadRequestException('El email ya esta registrado');
      }
    }

    const user = await this.userModel
      .findOneAndUpdate({ _id: id }, updateUserDto, { new: true })
      .lean()
      .exec();

    if (!user) {
      throw new NotFoundException(`Usuario con id ${id} no encontrado`);
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash, ...sanitized } = user;
    return { ...sanitized, id: user._id };
  }

  async softDelete(id: string) {
    const user = await this.userModel
      .findOneAndUpdate({ _id: id }, { isActive: false }, { new: true })
      .lean()
      .exec();

    if (!user) {
      throw new NotFoundException(`Usuario con id ${id} no encontrado`);
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash, ...sanitized } = user;
    return { ...sanitized, id: user._id };
  }
}
