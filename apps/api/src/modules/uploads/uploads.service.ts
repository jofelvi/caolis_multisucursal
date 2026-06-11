import { BadRequestException, Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { UploadImageDto } from './dto/upload-image.dto';

const UPLOADS_DIR = path.resolve(
  process.env.UPLOADS_DIR || path.join(process.cwd(), 'uploads'),
);
const PUBLIC_BASE_URL =
  process.env.PUBLIC_BASE_URL || 'https://arena-api.odincodex.com';
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

@Injectable()
export class UploadsService {
  uploadImage(dto: UploadImageDto): { url: string } {
    const cleaned = dto.imageBase64.replace(/^data:image\/[^;]+;base64,/, '');
    const buffer = Buffer.from(cleaned, 'base64');
    if (buffer.length === 0) {
      throw new BadRequestException('imageBase64 invalido');
    }
    if (buffer.length > MAX_SIZE_BYTES) {
      throw new BadRequestException('La imagen excede 10MB');
    }

    const ext = dto.extension ?? 'jpg';
    const subPath = (dto.subPath ?? '').replace(/[^a-zA-Z0-9_\-/]/g, '');
    const targetDir = path.join(UPLOADS_DIR, dto.category, subPath);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const filename = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const fullPath = path.join(targetDir, filename);
    fs.writeFileSync(fullPath, buffer);

    const urlPath = [
      'uploads',
      dto.category,
      subPath,
      filename,
    ]
      .filter(Boolean)
      .join('/');
    return { url: `${PUBLIC_BASE_URL}/${urlPath}` };
  }
}
