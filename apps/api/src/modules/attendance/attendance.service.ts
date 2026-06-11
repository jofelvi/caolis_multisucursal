import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as fs from 'fs';
import * as path from 'path';
import { Attendance, AttendanceDocument } from './schemas/attendance.schema';
import {
  CreateAttendanceDto,
  CheckInDto,
  CheckOutDto,
} from './dto/create-attendance.dto';
import { UpdateAttendanceDto } from './dto/update-attendance.dto';
import { UploadSelfieDto } from './dto/upload-selfie.dto';

const UPLOADS_DIR = path.resolve(
  process.env.UPLOADS_DIR || path.join(process.cwd(), 'uploads'),
);
const ATTENDANCE_DIR = path.join(UPLOADS_DIR, 'attendance');
const PUBLIC_BASE_URL =
  process.env.PUBLIC_BASE_URL || 'https://arena-api.odincodex.com';

@Injectable()
export class AttendanceService {
  constructor(
    @InjectModel(Attendance.name)
    private attendanceModel: Model<AttendanceDocument>,
  ) {}

  async checkIn(checkInDto: CheckInDto) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const existingRecord = await this.attendanceModel
      .findOne({
        employeeId: checkInDto.employeeId,
        date: {
          $gte: today,
          $lt: new Date(today.getTime() + 24 * 60 * 60 * 1000),
        },
      })
      .exec();

    if (existingRecord) {
      throw new BadRequestException(
        'Ya existe un registro de asistencia para hoy',
      );
    }

    const attendance = await this.attendanceModel.create({
      employeeId: checkInDto.employeeId,
      userId: checkInDto.userId,
      date: today,
      checkIn: new Date(),
      status: 'present',
      location: checkInDto.location,
      device: checkInDto.device,
      photoUrl: checkInDto.photoUrl,
    });

    const obj = attendance.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async checkOut(checkOutDto: CheckOutDto) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const record = await this.attendanceModel
      .findOne({
        employeeId: checkOutDto.employeeId,
        date: {
          $gte: today,
          $lt: new Date(today.getTime() + 24 * 60 * 60 * 1000),
        },
      })
      .exec();

    if (!record) {
      throw new NotFoundException('No hay registro de check-in para hoy');
    }

    const checkOutTime = new Date();
    record.checkOut = checkOutTime;

    if (record.checkIn) {
      const hours =
        (checkOutTime.getTime() - record.checkIn.getTime()) / (1000 * 60 * 60);
      record.totalHours = Math.max(0, hours);
      record.hoursWorked = Math.max(0, hours);

      if (hours > 8) {
        record.overtimeHours = hours - 8;
      }
    }

    record.location = checkOutDto.location;
    record.device = checkOutDto.device;
    if (checkOutDto.photoUrl) {
      record.checkOutPhotoUrl = checkOutDto.photoUrl;
    }

    await record.save();
    const obj = record.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async findAll(filters?: {
    employeeId?: string;
    date?: Date;
    from?: Date;
    to?: Date;
  }) {
    let query = this.attendanceModel.find();

    if (filters?.employeeId) {
      query = query.where('employeeId').equals(filters.employeeId);
    }

    if (filters?.date) {
      const startOfDay = new Date(filters.date);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(filters.date);
      endOfDay.setHours(23, 59, 59, 999);

      query = query
        .where('date')
        .gte(startOfDay.getTime())
        .lt(endOfDay.getTime());
    }

    if (filters?.from && filters?.to) {
      const from = new Date(filters.from);
      from.setHours(0, 0, 0, 0);
      const to = new Date(filters.to);
      to.setHours(23, 59, 59, 999);

      query = query.where('date').gte(from.getTime()).lte(to.getTime());
    }

    const records = await query.lean().exec();
    return records.map((record) => ({ ...record, id: record._id }));
  }

  async findById(id: string) {
    const record = await this.attendanceModel
      .findOne({ _id: id })
      .lean()
      .exec();
    if (!record) {
      throw new NotFoundException(
        `Registro de asistencia con id ${id} no encontrado`,
      );
    }
    return { ...record, id: record._id };
  }

  async uploadSelfie(dto: UploadSelfieDto): Promise<{ url: string }> {
    if (!dto.imageBase64) {
      throw new BadRequestException('imageBase64 es requerido');
    }

    const ext = dto.extension ?? 'jpg';
    const cleaned = dto.imageBase64.replace(/^data:image\/[^;]+;base64,/, '');
    const buffer = Buffer.from(cleaned, 'base64');

    if (buffer.length === 0) {
      throw new BadRequestException('imageBase64 invalido');
    }

    // 8MB limit
    if (buffer.length > 8 * 1024 * 1024) {
      throw new BadRequestException('La imagen excede 8MB');
    }

    if (!fs.existsSync(ATTENDANCE_DIR)) {
      fs.mkdirSync(ATTENDANCE_DIR, { recursive: true });
    }

    const safeEmployeeId = dto.employeeId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `${safeEmployeeId}_${Date.now()}.${ext}`;
    const fullPath = path.join(ATTENDANCE_DIR, filename);
    fs.writeFileSync(fullPath, buffer);

    return { url: `${PUBLIC_BASE_URL}/uploads/attendance/${filename}` };
  }

  async update(id: string, updateAttendanceDto: UpdateAttendanceDto) {
    const record = await this.attendanceModel
      .findOneAndUpdate({ _id: id }, updateAttendanceDto, { new: true })
      .lean()
      .exec();

    if (!record) {
      throw new NotFoundException(
        `Registro de asistencia con id ${id} no encontrado`,
      );
    }

    return { ...record, id: record._id };
  }
}
