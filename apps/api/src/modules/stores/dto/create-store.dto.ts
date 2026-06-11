import { IsString, IsOptional, IsBoolean, IsNumber } from 'class-validator';

export class CreateStoreDto {
  @IsString()
  storeId: string;

  @IsString()
  name: string;

  @IsOptional() @IsString()
  legalName?: string;

  @IsOptional() @IsString()
  rif?: string;

  @IsOptional() @IsString()
  address?: string;

  @IsOptional() @IsString()
  phone?: string;

  @IsOptional() @IsString()
  email?: string;

  @IsOptional() @IsString()
  website?: string;

  @IsOptional() @IsString()
  logoUrl?: string;

  @IsOptional() @IsString()
  pagoMovilPhone?: string;

  @IsOptional() @IsString()
  pagoMovilCedula?: string;

  @IsOptional() @IsString()
  pagoMovilBank?: string;

  @IsOptional() @IsString()
  receiptSubtitle?: string;

  @IsOptional() @IsString()
  receiptFooter?: string;

  @IsOptional() @IsNumber()
  taxPercent?: number;

  @IsOptional() @IsBoolean()
  isActive?: boolean;
}
