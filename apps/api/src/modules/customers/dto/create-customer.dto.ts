import {
  IsString,
  IsEmail,
  IsOptional,
  IsNumber,
  IsPhoneNumber,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateCustomerDto {
  @ApiProperty({ example: 'Juan Pérez' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: 'juan@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '+58123456789' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'Calle 5, Apt 10' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ example: '12345678' })
  @IsOptional()
  @IsString()
  identificationId?: string;

  @ApiPropertyOptional({ example: 'V' })
  @IsOptional()
  @IsString()
  identificationType?: string;

  @ApiPropertyOptional({ example: 'J-12345678-9' })
  @IsOptional()
  @IsString()
  rif?: string;

  @ApiPropertyOptional({ example: 'user-123' })
  @IsOptional()
  @IsString()
  linkedUserId?: string;

  @ApiPropertyOptional({ example: '00590' })
  @IsOptional()
  @IsString()
  memberAction?: string;

  @ApiPropertyOptional({ example: 10000 })
  @IsOptional()
  @IsNumber()
  memberCreditLimit?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  memberCreditUsed?: number;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @IsNumber()
  memberCreditMonthsPaid?: number;

  @IsOptional()
  @IsString()
  storeId?: string;
}
