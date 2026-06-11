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
} from '@nestjs/swagger';
import { PagoMovilService } from './pago-movil.service';
import { CreatePagoMovilDto } from './dto/create-pago-movil.dto';
import {
  UpdatePagoMovilDto,
  VerifyPagoMovilDto,
} from './dto/update-pago-movil.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('pago-movil')
@Controller('api/pago-movil')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PagoMovilController {
  constructor(private readonly pagoMovilService: PagoMovilService) {}

  @Get()
  @ApiOperation({ summary: 'List PagoMovil records (filterable by orderId, status)' })
  @ApiResponse({ status: 200, description: 'PagoMovil records listed' })
  async findAll(@Query('orderId') orderId?: string, @Query('status') status?: string) {
    return this.pagoMovilService.findAll({ orderId, status });
  }

  @Get('by-reference/:ref')
  @ApiOperation({ summary: 'Find PagoMovil by reference number (returns null if not found)' })
  @ApiResponse({ status: 200, description: 'PagoMovil found or null' })
  async findByReference(@Param('ref') ref: string) {
    return this.pagoMovilService.findByReference(ref);
  }

  @Get('is-verified/:ref')
  @ApiOperation({ summary: 'Check if reference is verified, returns existing payment if so' })
  @ApiResponse({ status: 200, description: 'Verification status checked' })
  async isVerified(@Param('ref') ref: string) {
    return this.pagoMovilService.isVerified(ref);
  }

  @Post()
  @ApiOperation({ summary: 'Create new PagoMovil record' })
  @ApiResponse({ status: 201, description: 'PagoMovil created' })
  async create(@Body() createPagoMovilDto: CreatePagoMovilDto) {
    return this.pagoMovilService.create(createPagoMovilDto);
  }

  @Post('verify')
  @ApiOperation({ summary: 'Verify PagoMovil transaction with BDV API' })
  @ApiResponse({ status: 200, description: 'PagoMovil verified' })
  @ApiResponse({ status: 404, description: 'PagoMovil not found' })
  async verify(@Body() verifyDto: VerifyPagoMovilDto) {
    return this.pagoMovilService.verify(verifyDto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get PagoMovil by ID' })
  @ApiResponse({ status: 200, description: 'PagoMovil retrieved' })
  @ApiResponse({ status: 404, description: 'PagoMovil not found' })
  async findById(@Param('id') id: string) {
    return this.pagoMovilService.findById(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update PagoMovil record' })
  @ApiResponse({ status: 200, description: 'PagoMovil updated' })
  @ApiResponse({ status: 404, description: 'PagoMovil not found' })
  async update(
    @Param('id') id: string,
    @Body() updatePagoMovilDto: UpdatePagoMovilDto,
  ) {
    return this.pagoMovilService.update(id, updatePagoMovilDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete PagoMovil record' })
  @ApiResponse({ status: 200, description: 'PagoMovil deleted' })
  @ApiResponse({ status: 404, description: 'PagoMovil not found' })
  async remove(@Param('id') id: string) {
    return this.pagoMovilService.remove(id);
  }
}
