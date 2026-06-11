import { IsString, IsOptional, IsArray, IsNumber, IsEnum, IsNotEmpty, ValidateNested, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class DeliveryItemDto {
  @IsString() @IsNotEmpty()
  productId: string;

  @IsString() @IsNotEmpty()
  name: string;

  @IsNumber() @Min(0.001)
  quantity: number;

  @IsNumber() @Min(0)
  unitPrice: number;

  @IsNumber() @Min(0)
  total: number;
}

export class CreateDeliveryNoteDto {
  @IsOptional() @IsString()
  storeId?: string;

  @IsEnum(['internal', 'external'])
  destType: 'internal' | 'external';

  @IsOptional() @IsString()
  destStoreId?: string;

  @IsOptional() @IsString()
  destStoreName?: string;

  @IsOptional() @IsString()
  customerId?: string;

  @IsOptional() @IsString()
  customerName?: string;

  @IsOptional() @IsString()
  customerRif?: string;

  @IsOptional() @IsString()
  customerAddress?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeliveryItemDto)
  items: DeliveryItemDto[];

  @IsOptional() @IsNumber() @Min(0)
  taxPercent?: number;

  @IsOptional() @IsString()
  currency?: string;

  @IsOptional() @IsString()
  notes?: string;
}
