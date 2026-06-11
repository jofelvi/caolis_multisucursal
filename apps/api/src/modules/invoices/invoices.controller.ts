import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Delete,
  Param,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { InvoicesService } from './invoices.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('invoices')
@Controller('api/invoices')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Get()
  @ApiOperation({ summary: 'List all invoices' })
  @ApiResponse({ status: 200, description: 'Invoices listed' })
  async findAll() {
    return this.invoicesService.findAll();
  }

  @Get('next-control-number')
  @ApiOperation({ summary: 'Get next sequential control number for invoice' })
  @ApiResponse({ status: 200, description: 'Next control number' })
  async getNextControlNumber() {
    return this.invoicesService.getNextControlNumber();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get invoice by ID' })
  @ApiResponse({ status: 200, description: 'Invoice retrieved' })
  @ApiResponse({ status: 404, description: 'Invoice not found' })
  async findById(@Param('id') id: string) {
    return this.invoicesService.findById(id);
  }

  @Get(':id/details')
  @ApiOperation({
    summary: 'Get invoice with enriched data (order, customer, payments)',
  })
  @ApiResponse({ status: 200, description: 'Invoice details retrieved' })
  @ApiResponse({ status: 404, description: 'Invoice not found' })
  async findDetails(@Param('id') id: string) {
    return this.invoicesService.findDetails(id);
  }

  @Get('by-number/:num')
  @ApiOperation({ summary: 'Find invoice by invoice number' })
  @ApiResponse({ status: 200, description: 'Invoice found' })
  @ApiResponse({ status: 404, description: 'Invoice not found' })
  async findByNumber(@Param('num') num: string) {
    return this.invoicesService.findByNumber(num);
  }

  @Get('by-order/:orderId')
  @ApiOperation({ summary: 'Find invoice by order ID' })
  @ApiResponse({ status: 200, description: 'Invoice found' })
  @ApiResponse({ status: 404, description: 'Invoice not found' })
  async findByOrderId(@Param('orderId') orderId: string) {
    return this.invoicesService.findByOrderId(orderId);
  }

  @Post()
  @ApiOperation({ summary: 'Create new invoice' })
  @ApiResponse({ status: 201, description: 'Invoice created' })
  async create(@Body() createInvoiceDto: CreateInvoiceDto) {
    return this.invoicesService.create(createInvoiceDto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update invoice' })
  @ApiResponse({ status: 200, description: 'Invoice updated' })
  @ApiResponse({ status: 404, description: 'Invoice not found' })
  async update(
    @Param('id') id: string,
    @Body() updateInvoiceDto: UpdateInvoiceDto,
  ) {
    return this.invoicesService.update(id, updateInvoiceDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete invoice' })
  @ApiResponse({ status: 200, description: 'Invoice deleted' })
  @ApiResponse({ status: 404, description: 'Invoice not found' })
  async remove(@Param('id') id: string) {
    return this.invoicesService.remove(id);
  }
}
