import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Delete,
  Param,
  UseGuards,
  HttpCode,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AccountsReceivableService } from './accounts-receivable.service';
import { CreateAccountReceivableDto } from './dto/create-account-receivable.dto';
import { UpdateAccountReceivableDto } from './dto/update-account-receivable.dto';
import { MergeAccountsDto, UnmergeAccountDto } from './dto/merge-accounts.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRoleEnum } from '@arena/types';

@ApiTags('accounts-receivable')
@Controller('api/accounts-receivable')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AccountsReceivableController {
  constructor(
    private readonly accountsReceivableService: AccountsReceivableService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List accounts receivable' })
  @ApiResponse({ status: 200, description: 'Accounts retrieved successfully' })
  async findAll(@Query('customerId') customerId?: string) {
    return this.accountsReceivableService.findAll({ customerId });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get account by ID' })
  @ApiResponse({ status: 200, description: 'Account retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Account not found' })
  async findById(@Param('id') id: string) {
    return this.accountsReceivableService.findById(id);
  }

  @Post()
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER, UserRoleEnum.CASHIER)
  @ApiOperation({
    summary: 'Create new account receivable (ADMIN, MANAGER, CASHIER)',
  })
  @ApiResponse({ status: 201, description: 'Account created successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async create(@Body() createAccountReceivableDto: CreateAccountReceivableDto) {
    return this.accountsReceivableService.create(createAccountReceivableDto);
  }

  @Patch(':id')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER, UserRoleEnum.CASHIER)
  @ApiOperation({ summary: 'Update account (ADMIN, MANAGER, CASHIER)' })
  @ApiResponse({ status: 200, description: 'Account updated successfully' })
  @ApiResponse({ status: 404, description: 'Account not found' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async update(
    @Param('id') id: string,
    @Body() updateAccountReceivableDto: UpdateAccountReceivableDto,
  ) {
    return this.accountsReceivableService.update(
      id,
      updateAccountReceivableDto,
    );
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Soft delete account (ADMIN, MANAGER)' })
  @ApiResponse({ status: 204, description: 'Account deleted successfully' })
  @ApiResponse({ status: 404, description: 'Account not found' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async softDelete(@Param('id') id: string) {
    await this.accountsReceivableService.softDelete(id);
  }

  @Post('merge')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Merge multiple accounts (ADMIN, MANAGER)' })
  @ApiResponse({ status: 201, description: 'Accounts merged successfully' })
  @ApiResponse({ status: 400, description: 'Invalid merge request' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async mergeAccounts(@Body() mergeAccountsDto: MergeAccountsDto) {
    return this.accountsReceivableService.mergeAccounts(mergeAccountsDto);
  }

  @Post('unmerge')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Unmerge consolidated account (ADMIN, MANAGER)' })
  @ApiResponse({ status: 201, description: 'Account unmerged successfully' })
  @ApiResponse({ status: 400, description: 'Invalid unmerge request' })
  @ApiResponse({ status: 404, description: 'Account not found' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async unmergeAccounts(@Body() unmergeAccountDto: UnmergeAccountDto) {
    return this.accountsReceivableService.unmergeAccounts(unmergeAccountDto);
  }
}
