import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { User, UserDocument } from './schemas/user.schema';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { UserRoleEnum } from '@arena/types';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    private jwtService: JwtService,
  ) {}

  async login(loginDto: LoginDto) {
    const user = await this.userModel.findOne({ email: loginDto.email });
    if (!user) {
      throw new UnauthorizedException('Credenciales invalidas');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Usuario desactivado');
    }

    if (user.passwordHash) {
      // Usuario ya tiene hash — verificar normalmente
      const isPasswordValid = await bcrypt.compare(
        loginDto.password,
        user.passwordHash,
      );
      if (!isPasswordValid) {
        throw new UnauthorizedException('Credenciales invalidas');
      }
    } else {
      // Usuario migrado de Firebase sin passwordHash —
      // Guardar el hash de la contraseña proporcionada (migración al primer login)
      user.passwordHash = await bcrypt.hash(loginDto.password, 10);
      await user.save();
    }

    // Actualizar ultimo login
    user.lastLoginAt = new Date();
    await user.save();

    const accessToken = this.generateToken(user);

    return {
      accessToken,
      user: this.sanitizeUser(user),
    };
  }

  async register(registerDto: RegisterDto) {
    const existing = await this.userModel.findOne({
      email: registerDto.email,
    });
    if (existing) {
      throw new BadRequestException('El email ya esta registrado');
    }

    const passwordHash = await bcrypt.hash(registerDto.password, 10);

    const user = await this.userModel.create({
      email: registerDto.email,
      name: registerDto.name,
      passwordHash,
      role: registerDto.role || UserRoleEnum.CUSTOMER,
    });

    const accessToken = this.generateToken(user);

    return {
      accessToken,
      user: this.sanitizeUser(user),
    };
  }

  async refreshToken(userId: string) {
    const user = await this.userModel.findOne({ _id: userId }).lean().exec();
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Usuario no encontrado');
    }

    const accessToken = this.generateToken(user);
    return { accessToken };
  }

  async getMe(userId: string) {
    const user = await this.userModel.findOne({ _id: userId }).lean().exec();
    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado');
    }
    return this.sanitizeUser(user);
  }

  async verifyAdminPin(pin: string): Promise<{
    valid: boolean;
    adminName: string | null;
    adminId?: string | null;
    adminRole?: string | null;
  }> {
    const trimmed = pin.trim();
    if (!trimmed) return { valid: false, adminName: null, adminId: null };
    const admin = await this.userModel
      .findOne({
        role: { $in: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER] },
        pin: trimmed,
      })
      .lean()
      .exec();
    if (!admin) return { valid: false, adminName: null, adminId: null };
    return {
      valid: true,
      adminName: (admin.name as string) ?? 'Admin',
      adminId: String(admin._id),
      adminRole: (admin.role as string) ?? null,
    };
  }

  private generateToken(user: UserDocument | any): string {
    const payload = {
      sub: typeof user._id === 'string' ? user._id : user._id.toString(),
      email: user.email,
      role: user.role,
    };
    return this.jwtService.sign(payload);
  }

  private sanitizeUser(user: UserDocument | any) {
    const obj = user.toObject ? user.toObject() : user;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash, __v, ...sanitized } = obj;
    return { ...sanitized, id: String(obj._id || obj.id || '') };
  }
}
