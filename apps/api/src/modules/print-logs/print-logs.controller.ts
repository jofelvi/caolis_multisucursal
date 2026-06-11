import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { PrintLogsService } from './print-logs.service';
import { CreatePrintLogDto } from './dto/create-print-log.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRoleEnum } from '@arena/types';

@ApiTags('print-logs')
@Controller('api/print-logs')
export class PrintLogsController {
  constructor(private readonly printLogsService: PrintLogsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create print log' })
  @ApiResponse({ status: 201, description: 'Print log created successfully' })
  async create(@Body() createPrintLogDto: CreatePrintLogDto) {
    return this.printLogsService.create(createPrintLogDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'List print logs' })
  @ApiResponse({ status: 200, description: 'Print logs retrieved successfully' })
  async findAll(@Query('orderId') orderId?: string) {
    if (orderId) {
      return this.printLogsService.findByOrderId(orderId);
    }
    return this.printLogsService.findAll();
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get print log by ID' })
  @ApiResponse({ status: 200, description: 'Print log retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Print log not found' })
  async findById(@Param('id') id: string) {
    return this.printLogsService.findById(id);
  }
}
