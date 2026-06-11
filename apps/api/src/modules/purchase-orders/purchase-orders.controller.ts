import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Patch,
  Delete,
  Query,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { PurchaseOrdersService } from './purchase-orders.service';
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto';
import { UpdatePurchaseOrderDto } from './dto/update-purchase-order.dto';
import { ChangeStatusDto } from './dto/change-status.dto';
import { ReceiveMerchandiseDto } from './dto/receive-merchandise.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRoleEnum } from '@arena/types';
import { OcrService } from '../ocr/ocr.service';
import { IsString } from 'class-validator';

class ScanOcrDto {
  @IsString()
  imageUrl: string; // URL pública o path local del documento escaneado
}

@ApiTags('purchase-orders')
@Controller('api/purchase-orders')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class PurchaseOrdersController {
  constructor(
    private readonly purchaseOrdersService: PurchaseOrdersService,
    private readonly ocrService: OcrService,
  ) {}

  @Post('scan-ocr')
  @ApiOperation({ summary: 'Escanear imagen de orden de compra con OCR y extraer datos. Enviar imageUrl (URL pública o path local).' })
  @ApiResponse({ status: 200, description: 'Datos extraídos del documento' })
  async scanOcr(@Body() dto: ScanOcrDto) {
    if (!dto.imageUrl) throw new BadRequestException('Se requiere imageUrl');
    // Resolver path local si viene como URL de uploads
    const localPath = this.ocrService.resolveLocalPath(dto.imageUrl) || dto.imageUrl;
    const result = await this.ocrService.extractPurchaseOrderData(localPath);
    return result;
  }

  @Get()
  @ApiOperation({ summary: 'List all purchase orders with optional filters' })
  @ApiResponse({ status: 200, description: 'List of purchase orders' })
  findAll(
    @Query('supplierId') supplierId?: string,
    @Query('status') status?: string,
  ) {
    const filters = { supplierId, status };
    return this.purchaseOrdersService.findAll(filters);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get purchase order by ID' })
  @ApiResponse({ status: 200, description: 'Purchase order found' })
  @ApiResponse({ status: 404, description: 'Purchase order not found' })
  findById(@Param('id') id: string) {
    return this.purchaseOrdersService.findById(id);
  }

  @Post()
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Create a new purchase order' })
  @ApiResponse({ status: 201, description: 'Purchase order created' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  create(@Body() createPurchaseOrderDto: CreatePurchaseOrderDto) {
    return this.purchaseOrdersService.create(createPurchaseOrderDto);
  }

  @Patch(':id')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Update a purchase order' })
  @ApiResponse({ status: 200, description: 'Purchase order updated' })
  @ApiResponse({ status: 404, description: 'Purchase order not found' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  update(
    @Param('id') id: string,
    @Body() updatePurchaseOrderDto: UpdatePurchaseOrderDto,
  ) {
    return this.purchaseOrdersService.update(id, updatePurchaseOrderDto);
  }

  @Patch(':id/status')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Change purchase order status' })
  @ApiResponse({ status: 200, description: 'Status changed' })
  @ApiResponse({ status: 404, description: 'Purchase order not found' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  changeStatus(
    @Param('id') id: string,
    @Body() changeStatusDto: ChangeStatusDto,
  ) {
    return this.purchaseOrdersService.changeStatus(id, changeStatusDto);
  }

  @Post(':id/receive')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Receive merchandise for purchase order' })
  @ApiResponse({ status: 200, description: 'Merchandise received' })
  @ApiResponse({ status: 404, description: 'Purchase order not found' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  receiveMerchandise(
    @Param('id') id: string,
    @Body() receiveMerchandiseDto: ReceiveMerchandiseDto,
  ) {
    return this.purchaseOrdersService.receiveMerchandise(
      id,
      receiveMerchandiseDto,
    );
  }

  @Delete(':id')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Delete a purchase order' })
  @ApiResponse({ status: 200, description: 'Purchase order deleted' })
  @ApiResponse({ status: 404, description: 'Purchase order not found' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  remove(@Param('id') id: string) {
    return this.purchaseOrdersService.delete(id);
  }
}
