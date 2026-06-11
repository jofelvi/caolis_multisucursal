import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Delete,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import { CreateOrderDto, OrderItemDto } from './dto/create-order.dto';
import { UpdateOrderDto, UpdateOrderStatusDto } from './dto/update-order.dto';
import {
  DeliverItemDto,
  CancelItemDto,
  NoChargeItemDto,
} from './dto/item-actions.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

type AuthedRequest = { user?: { id: string; role: string; name?: string } };

@ApiTags('orders')
@Controller('api/orders')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get('pos-data')
  @ApiOperation({ summary: 'Get combined POS data: activeOrders, tables, waiters' })
  @ApiResponse({ status: 200, description: 'POS data retrieved' })
  async getPosData() {
    return this.ordersService.getPosData();
  }

  @Post('generate-order-number')
  @ApiOperation({ summary: 'Atomically generate next order number for today' })
  @ApiResponse({ status: 201, description: 'Order number generated' })
  async generateOrderNumber() {
    const orderNumber = await this.ordersService.generateOrderNumber();
    return { orderNumber };
  }

  @Get('pending-verification')
  @ApiOperation({ summary: 'Get orders with pending payment verification' })
  async getPendingVerification() {
    return this.ordersService.findPendingVerification();
  }

  @Get()
  @ApiOperation({ summary: 'List orders with optional filters' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'paymentStatus', required: false })
  @ApiQuery({ name: 'tableId', required: false })
  @ApiQuery({ name: 'waiterId', required: false })
  @ApiQuery({ name: 'orderType', required: false })
  @ApiQuery({ name: 'active', required: false, type: Boolean })
  @ApiQuery({ name: 'ids', required: false, description: 'Comma-separated order IDs' })
  @ApiResponse({ status: 200, description: 'Orders listed' })
  async findAll(
    @Query('status') status?: string,
    @Query('paymentStatus') paymentStatus?: string,
    @Query('tableId') tableId?: string,
    @Query('waiterId') waiterId?: string,
    @Query('orderType') orderType?: string,
    @Query('active') active?: boolean,
    @Query('ids') ids?: string,
  ) {
    return this.ordersService.findAll({
      status,
      paymentStatus,
      tableId,
      waiterId,
      orderType,
      active: active ? JSON.parse(String(active)) : undefined,
      ids: ids ? ids.split(',').filter(Boolean) : undefined,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get order by ID' })
  @ApiResponse({ status: 200, description: 'Order retrieved' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async findById(@Param('id') id: string) {
    return this.ordersService.findById(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create new order' })
  @ApiResponse({ status: 201, description: 'Order created' })
  async create(@Body() createOrderDto: CreateOrderDto) {
    return this.ordersService.create(createOrderDto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update order' })
  @ApiResponse({ status: 200, description: 'Order updated' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async update(
    @Param('id') id: string,
    @Body() updateOrderDto: UpdateOrderDto,
    @Req() req: AuthedRequest,
  ) {
    return this.ordersService.update(id, updateOrderDto, req.user);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update order status only' })
  @ApiResponse({ status: 200, description: 'Status updated' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async updateStatus(
    @Param('id') id: string,
    @Body() updateStatusDto: UpdateOrderStatusDto,
    @Req() req: AuthedRequest,
  ) {
    return this.ordersService.updateStatus(id, updateStatusDto, req.user);
  }

  @Post(':id/items')
  @ApiOperation({ summary: 'Add item to existing order' })
  @ApiResponse({ status: 200, description: 'Item added' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async addItem(
    @Param('id') id: string,
    @Body() addItemDto: OrderItemDto,
    @Req() req: AuthedRequest,
  ) {
    return this.ordersService.addItem(id, addItemDto, req.user);
  }

  @Delete(':id/items/:itemIndex')
  @ApiOperation({ summary: 'Remove item from order by index' })
  @ApiResponse({ status: 200, description: 'Item removed' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  @ApiResponse({ status: 400, description: 'Invalid item index' })
  async removeItem(
    @Param('id') id: string,
    @Param('itemIndex') itemIndex: string,
    @Req() req: AuthedRequest,
  ) {
    return this.ordersService.removeItem(id, parseInt(itemIndex, 10), req.user);
  }

  // ───────── Acciones atomicas sobre items (Fase 2) ─────────

  @Patch(':id/items/:itemId/deliver')
  @ApiOperation({
    summary: 'Cocina/barra marca item como entregado (incremento atomico)',
  })
  @ApiResponse({ status: 200, description: 'Item marcado como entregado' })
  @ApiResponse({
    status: 400,
    description: 'No se pueden entregar mas unidades de las pedidas',
  })
  @ApiResponse({ status: 404, description: 'Order o item no encontrado' })
  async deliverItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: DeliverItemDto,
    @Req() req: AuthedRequest,
  ) {
    return this.ordersService.deliverItem(
      id,
      itemId,
      body.delta ?? 1,
      req.user,
    );
  }

  @Patch(':id/deliver-station/:station')
  @ApiOperation({
    summary:
      'Bulk: cocina/barra marca como entregados todos los items pendientes de la estacion',
  })
  @ApiResponse({ status: 200, description: 'Items marcados como entregados' })
  @ApiResponse({ status: 404, description: 'Order no encontrada' })
  async deliverStation(
    @Param('id') id: string,
    @Param('station') station: string,
    @Req() req: AuthedRequest,
  ) {
    return this.ordersService.deliverStation(id, station, req.user);
  }

  @Patch(':id/items/:itemId/cancel')
  @ApiOperation({
    summary:
      'Cancelar item (borrado logico, solo si deliveredQty=0). Sin PIN.',
  })
  @ApiResponse({ status: 200, description: 'Item cancelado' })
  @ApiResponse({
    status: 400,
    description: 'Item ya entregado parcialmente (usar /no-charge) o ya cancelado',
  })
  @ApiResponse({ status: 404, description: 'Order o item no encontrado' })
  async cancelItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: CancelItemDto,
    @Req() req: AuthedRequest,
  ) {
    return this.ordersService.cancelItem(id, itemId, body.reason, req.user);
  }

  @Patch(':id/items/:itemId/no-charge')
  @ApiOperation({
    summary:
      'Marcar item como cortesia (no cobrar). Item permanece en factura. PIN admin OBLIGATORIO.',
  })
  @ApiResponse({ status: 200, description: 'Cortesia aplicada' })
  @ApiResponse({ status: 400, description: 'Item cancelado o ya en cortesia' })
  @ApiResponse({ status: 401, description: 'PIN admin invalido o ausente' })
  @ApiResponse({ status: 404, description: 'Order o item no encontrado' })
  async noChargeItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: NoChargeItemDto,
    @Req() req: AuthedRequest,
  ) {
    return this.ordersService.noChargeItem(
      id,
      itemId,
      body.reason,
      body.adminPin,
      req.user,
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete order (frees table if assigned)' })
  @ApiResponse({ status: 200, description: 'Order deleted' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async remove(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.ordersService.remove(id, req.user);
  }

  @Post(':id/additional-notes')
  @ApiOperation({ summary: 'Append an additional note to order (preserves original)' })
  @ApiResponse({ status: 200, description: 'Note appended' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async addAdditionalNote(
    @Param('id') id: string,
    @Body() body: { text: string; authorId?: string; authorName?: string },
    @Req() req: AuthedRequest,
  ) {
    return this.ordersService.addAdditionalNote(id, body.text, body.authorId, body.authorName, req.user);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Soft delete order with admin PIN (status=CANCELLED, isDeleted=true)' })
  @ApiResponse({ status: 200, description: 'Order cancelled' })
  @ApiResponse({ status: 401, description: 'Invalid PIN' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async cancelOrder(
    @Param('id') id: string,
    @Body() body: { pin: string; reason?: string; userId?: string; userName?: string },
  ) {
    return this.ordersService.cancelWithPin(id, body.pin, body.reason, body.userId, body.userName);
  }
}
