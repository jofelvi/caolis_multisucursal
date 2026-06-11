import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

const CATEGORIES = ['payment-proofs', 'avatars', 'products', 'generic'] as const;
const EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;

export class UploadImageDto {
  @ApiProperty({ enum: CATEGORIES })
  @IsIn(CATEGORIES as unknown as string[])
  category: (typeof CATEGORIES)[number];

  @ApiPropertyOptional({
    description: 'Sub-ruta opcional dentro de la categoria (ej: orderId)',
  })
  @IsOptional()
  @IsString()
  subPath?: string;

  @ApiProperty({ description: 'Imagen en base64 (sin prefijo data:image/...)' })
  @IsString()
  @IsNotEmpty()
  imageBase64: string;

  @ApiPropertyOptional({ enum: EXTENSIONS, default: 'jpg' })
  @IsOptional()
  @IsIn(EXTENSIONS as unknown as string[])
  extension?: (typeof EXTENSIONS)[number];
}
