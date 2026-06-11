import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Delete,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { UpdatePaymentDto } from './dto/update-payment.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('payments')
@Controller('api/payments')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get()
  @ApiOperation({ summary: 'List payments with optional filters' })
  @ApiQuery({ name: 'orderId', required: false })
  @ApiResponse({ status: 200, description: 'Payments listed' })
  async findAll(@Query('orderId') orderId?: string) {
    return this.paymentsService.findAll({ orderId });
  }

  @Get('by-order/:orderId')
  @ApiOperation({ summary: 'Get payments for specific order' })
  @ApiResponse({ status: 200, description: 'Payments retrieved' })
  async findByOrderId(@Param('orderId') orderId: string) {
    return this.paymentsService.findByOrderId(orderId);
  }

  @Get('check-reference/:ref')
  @ApiOperation({ summary: 'Check if reference/transaction already used' })
  @ApiResponse({ status: 200, description: 'Reference status checked' })
  async checkReference(@Param('ref') ref: string) {
    return this.paymentsService.checkReference(ref);
  }

  @Get('check-reference-used/:ref')
  @ApiOperation({ summary: 'Check if reference is used in payments or pagoMoviles (with excludeOrderId)' })
  @ApiResponse({ status: 200, description: 'Conflict info or null' })
  async checkReferenceUsed(
    @Param('ref') ref: string,
    @Query('excludeOrderId') excludeOrderId?: string,
    @Query('method') method?: string,
  ) {
    return this.paymentsService.checkReferenceUsed(ref, excludeOrderId, method);
  }

  @Post()
  @ApiOperation({ summary: 'Create new payment' })
  @ApiResponse({ status: 201, description: 'Payment created' })
  async create(@Body() createPaymentDto: CreatePaymentDto) {
    return this.paymentsService.create(createPaymentDto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get payment by ID' })
  @ApiResponse({ status: 200, description: 'Payment retrieved' })
  @ApiResponse({ status: 404, description: 'Payment not found' })
  async findById(@Param('id') id: string) {
    return this.paymentsService.findById(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update payment' })
  @ApiResponse({ status: 200, description: 'Payment updated' })
  @ApiResponse({ status: 404, description: 'Payment not found' })
  async update(
    @Param('id') id: string,
    @Body() updatePaymentDto: UpdatePaymentDto,
  ) {
    return this.paymentsService.update(id, updatePaymentDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete payment' })
  @ApiResponse({ status: 200, description: 'Payment deleted' })
  @ApiResponse({ status: 404, description: 'Payment not found' })
  async remove(@Param('id') id: string) {
    return this.paymentsService.remove(id);
  }
}
