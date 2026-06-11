import { Controller, Get, Post, Patch, Body, Param, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { StoresService } from './stores.service';
import { CreateStoreDto } from './dto/create-store.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('stores')
@Controller('api/stores')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class StoresController {
  constructor(private readonly storesService: StoresService) {}

  @Get()
  @ApiOperation({ summary: 'List all active stores' })
  findAll() {
    return this.storesService.findAll();
  }

  @Get('me')
  @ApiOperation({ summary: 'Get config of current store (from X-Store-Id header)' })
  getMe(@Req() req: { storeId?: string }) {
    const storeId = req.storeId ?? 'arena';
    return this.storesService.findByStoreId(storeId);
  }

  @Get(':storeId')
  @ApiOperation({ summary: 'Get store config by storeId' })
  findOne(@Param('storeId') storeId: string) {
    return this.storesService.findByStoreId(storeId);
  }

  @Post()
  @ApiOperation({ summary: 'Create new store' })
  create(@Body() dto: CreateStoreDto) {
    return this.storesService.create(dto);
  }

  @Patch(':storeId')
  @ApiOperation({ summary: 'Update store config' })
  update(@Param('storeId') storeId: string, @Body() dto: Partial<CreateStoreDto>) {
    return this.storesService.update(storeId, dto);
  }
}
