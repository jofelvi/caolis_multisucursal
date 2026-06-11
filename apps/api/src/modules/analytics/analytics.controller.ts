import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRoleEnum } from '@arena/types';

@ApiTags('analytics')
@Controller('api/analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('sales/weekly')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Get weekly sales data (ADMIN, MANAGER)' })
  @ApiResponse({ status: 200, description: 'Weekly sales data retrieved' })
  async getWeeklySales() {
    return this.analyticsService.getWeeklySales();
  }

  @Get('sales')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({
    summary: 'Get sales by interval: today|week|month (ADMIN, MANAGER)',
  })
  @ApiResponse({ status: 200, description: 'Sales data retrieved' })
  async getSalesByInterval(
    @Query('interval') interval: 'today' | 'week' | 'month' = 'today',
  ) {
    return this.analyticsService.getSalesByInterval(interval);
  }

  @Get('top-products')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Get top products by revenue (ADMIN, MANAGER)' })
  @ApiResponse({ status: 200, description: 'Top products retrieved' })
  async getTopProducts(@Query('from') from?: string, @Query('to') to?: string) {
    return this.analyticsService.getTopProducts(
      from ? new Date(from) : undefined,
      to ? new Date(to) : undefined,
    );
  }

  @Get('top-waiters')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Get top waiters by orders (ADMIN, MANAGER)' })
  @ApiResponse({ status: 200, description: 'Top waiters retrieved' })
  async getTopWaiters(@Query('from') from?: string, @Query('to') to?: string) {
    return this.analyticsService.getTopWaiters(
      from ? new Date(from) : undefined,
      to ? new Date(to) : undefined,
    );
  }
}
