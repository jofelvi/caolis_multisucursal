import { IsString, IsNumber, IsOptional, IsArray, IsEnum, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CurrencyEnum,
  ProductTypeEnum,
  ProductStationEnum,
} from '@arena/types';

export class CreateProductDto {
  @ApiProperty({ example: 'Ceviche' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: 'Ceviche de camarones fresco' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 25.99 })
  @IsNumber()
  price: number;

  @ApiPropertyOptional({ enum: CurrencyEnum, default: CurrencyEnum.USD })
  @IsOptional()
  @IsEnum(CurrencyEnum)
  currency?: string;

  @ApiPropertyOptional({ enum: ProductTypeEnum, default: ProductTypeEnum.BASE })
  @IsOptional()
  @IsEnum(ProductTypeEnum)
  type?: string;

  @ApiPropertyOptional({ enum: ProductStationEnum })
  @IsOptional()
  @IsEnum(ProductStationEnum)
  station?: string;

  @ApiProperty({ example: 'cat-001' })
  @IsString()
  categoryId: string;

  @ApiPropertyOptional({ type: [String], example: ['sup-001', 'sup-002'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supplierIds?: string[];

  @ApiPropertyOptional({ example: 15.5 })
  @IsOptional()
  @IsNumber()
  cost?: number;

  @ApiPropertyOptional({ example: 'CEV-001' })
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiPropertyOptional({ example: '5012345678901' })
  @IsOptional()
  @IsString()
  barcode?: string;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @IsNumber()
  stock?: number;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsNumber()
  minStock?: number;

  @ApiPropertyOptional({ example: 'Caja' })
  @IsOptional()
  @IsString()
  presentation?: string;

  @ApiPropertyOptional({ example: 24 })
  @IsOptional()
  @IsNumber()
  presentationQuantity?: number;

  @ApiPropertyOptional({ example: 'https://...' })
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional({
    type: 'array',
    items: {
      type: 'object',
      properties: {
        productId: { type: 'string' },
        quantity: { type: 'number' },
        unit: { type: 'string' },
        wastePercentage: { type: 'number' },
      },
    },
  })
  @IsOptional()
  @IsArray()
  ingredients?: Array<{
    productId: string;
    quantity: number;
    unit: string;
    wastePercentage: number;
  }>;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  nivel?: number;

  @ApiPropertyOptional({ example: false, description: 'Si el producto es un insumo trackeable en inventario de cocina' })
  @IsOptional()
  @IsBoolean()
  isForInventory?: boolean;

  @IsOptional()
  @IsString()
  storeId?: string;
}
