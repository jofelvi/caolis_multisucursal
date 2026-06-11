import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { DeliveryNotesService } from './delivery-notes.service';
import { CreateDeliveryNoteDto } from './dto/create-delivery-note.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('delivery-notes')
@Controller('api/delivery-notes')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DeliveryNotesController {
  constructor(private readonly service: DeliveryNotesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar notas de entrega' })
  findAll(@Query('storeId') storeId?: string) {
    return this.service.findAll(storeId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener nota de entrega por ID' })
  findById(@Param('id') id: string) {
    return this.service.findById(id);
  }

  @Post()
  @ApiOperation({ summary: 'Crear nota de entrega (borrador)' })
  create(@Body() dto: CreateDeliveryNoteDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualizar nota de entrega (solo borradores)' })
  update(@Param('id') id: string, @Body() dto: Partial<CreateDeliveryNoteDto>) {
    return this.service.update(id, dto);
  }

  @Patch(':id/confirm')
  @ApiOperation({ summary: 'Confirmar nota y descontar stock del almacén origen' })
  confirm(@Param('id') id: string) {
    return this.service.confirm(id);
  }

  @Patch(':id/deliver')
  @ApiOperation({ summary: 'Marcar nota como entregada' })
  deliver(@Param('id') id: string) {
    return this.service.markDelivered(id);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancelar nota de entrega (revierte stock si aplica)' })
  cancel(@Param('id') id: string) {
    return this.service.cancel(id);
  }

  @Post(':id/invoice')
  @ApiOperation({ summary: 'Generar factura a partir de la nota de entrega' })
  generateInvoice(@Param('id') id: string) {
    return this.service.generateInvoice(id);
  }
}
