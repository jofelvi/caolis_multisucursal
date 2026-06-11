import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Order, OrderDocument } from './schemas/order.schema';
import { CreateOrderDto, OrderItemDto } from './dto/create-order.dto';
import { UpdateOrderDto, UpdateOrderStatusDto } from './dto/update-order.dto';
import { TableStatusEnum, OrderStatusEnum } from '@arena/types';
import { PosGateway } from '../websockets/gateways/pos.gateway';
import { AuthService } from '../auth/auth.service';
import { PaymentsService } from '../payments/payments.service';
import { OcrService, VoucherOcrData } from '../ocr/ocr.service';
import { OrderItemEventsService } from './order-item-events.service';
import type { ActorRole } from './schemas/order-item-event.schema';

export type AuthUser = { id: string; role: string; name?: string } | undefined;

// Mapea roles del JWT a los roles del log de auditoria. Mantiene el formato
// canonico para que reportes agrupen consistente (ej: 'WAITER' y 'waiter'
// se cuentan como uno solo).
function toActorRole(jwtRole: string | undefined): ActorRole {
  const r = String(jwtRole || '').toLowerCase();
  if (r === 'admin') return 'admin';
  if (r === 'manager') return 'manager';
  if (r === 'cashier') return 'cashier';
  if (r === 'waiter') return 'waiter';
  if (r === 'kitchen') return 'kitchen';
  if (r === 'bar') return 'bar';
  return 'system';
}

@Injectable()
export class OrdersService implements OnApplicationBootstrap {
  // Cola serializada de OCR. Procesamos UNA orden a la vez para no saturar
  // el VPS (tesseract usa todos los cores y con N concurrentes la load se
  // dispara y todos hacen timeout). Set para deduplicar si la misma orden
  // se reencola mientras espera.
  private ocrQueue: string[] = [];
  private ocrQueued = new Set<string>();
  private ocrWorkerRunning = false;

  constructor(
    @InjectModel(Order.name) private orderModel: Model<OrderDocument>,
    @InjectModel('Table') private tableModel: any,
    @InjectModel('User') private userModel: any,
    @InjectModel('Invoice') private invoiceModel: any,
    @InjectModel('Payment') private paymentModel: any,
    private readonly posGateway: PosGateway,
    private readonly authService: AuthService,
    private readonly paymentsService: PaymentsService,
    private readonly ocrService: OcrService,
    private readonly itemEvents: OrderItemEventsService,
  ) {}

  /**
   * Recovery al arranque del proceso: el OCR corre en setImmediate (en
   * memoria), por lo que cualquier reinicio de PM2 mata las tareas en cola
   * silenciosamente y la UI queda mostrando "OCR procesando..." para
   * siempre. Aca buscamos todas las ordenes con pendingPayments que tengan
   * proofUrls pero su OCR este incompleto (o ausente) y las re-encolamos.
   * Es seguro re-correr porque processOcrForOrder ya skipea entries que
   * tienen ocr.imagesProcessed === proofs.length.
   */
  async onApplicationBootstrap(): Promise<void> {
    try {
      const orders = await this.orderModel
        .find(
          {
            isDeleted: { $ne: true },
            pendingPayments: {
              $elemMatch: {
                proofUrls: { $exists: true, $ne: [] },
              },
            },
          },
          { _id: 1, pendingPayments: 1 },
        )
        .lean()
        .exec();

      const pending: string[] = [];
      for (const o of orders) {
        const pps: any[] = (o.pendingPayments as any[]) || [];
        const needsOcr = pps.some((pp) => {
          const proofs = pp?.proofUrls || [];
          if (proofs.length === 0) return false;
          if (!pp?.ocr) return true;
          return pp.ocr.imagesProcessed !== proofs.length;
        });
        if (needsOcr) pending.push(String(o._id));
      }

      if (pending.length === 0) return;
      // eslint-disable-next-line no-console
      console.log(
        `[OCR-bootstrap] encolando ${pending.length} ordenes con OCR pendiente (procesamiento serial)`,
      );
      for (const orderId of pending) {
        this.kickOffOcrInBackground(orderId);
      }
    } catch (err) {
      // No fallar el arranque por esto — solo loguear.
      // eslint-disable-next-line no-console
      console.error('[OCR-bootstrap] fallo recovery:', err);
    }
  }

  /**
   * Encola una orden para procesamiento OCR. Si el worker no esta corriendo,
   * lo arranca. Garantiza que solo se procese UNA orden a la vez para no
   * saturar el VPS (un solo tesseract usa varios cores; N concurrentes
   * disparan la load average y todos timeout).
   *
   * Mantiene el nombre antiguo `kickOffOcrInBackground` para no romper los
   * llamadores en create()/update(). Es fire-and-forget desde su POV.
   */
  private kickOffOcrInBackground(orderId: string): void {
    if (this.ocrQueued.has(orderId)) return; // ya en cola, evitar duplicados
    this.ocrQueued.add(orderId);
    this.ocrQueue.push(orderId);
    this.startOcrWorker();
  }

  private startOcrWorker(): void {
    if (this.ocrWorkerRunning) return;
    this.ocrWorkerRunning = true;
    setImmediate(() => {
      void this.runOcrWorkerLoop();
    });
  }

  private async runOcrWorkerLoop(): Promise<void> {
    try {
      while (this.ocrQueue.length > 0) {
        const orderId = this.ocrQueue.shift();
        if (!orderId) continue;
        try {
          await this.processOcrForOrder(orderId);
        } catch (err) {
          // eslint-disable-next-line no-console
          console.error(`[OCR] orden ${orderId} fallo:`, err);
        } finally {
          this.ocrQueued.delete(orderId);
        }
      }
    } finally {
      this.ocrWorkerRunning = false;
    }
  }

  private async processOcrForOrder(orderId: string): Promise<void> {
    const order = await this.orderModel.findOne({ _id: orderId }).lean().exec();
    if (!order || !order.pendingPayments?.length) return;

    let anyChange = false;
    for (let i = 0; i < order.pendingPayments.length; i++) {
      const pp: any = order.pendingPayments[i];
      const proofs: string[] = pp.proofUrls || [];
      // Skip si ya tiene OCR procesado para todas sus imagenes
      if (pp.ocr && pp.ocr.imagesProcessed === proofs.length) continue;
      if (proofs.length === 0) continue;

      const ocrPerImage: Array<VoucherOcrData & { url: string }> = [];
      for (const url of proofs) {
        const localPath = this.ocrService.resolveLocalPath(url);
        if (!localPath) continue;
        const data = await this.ocrService.extractVoucherData(localPath);
        ocrPerImage.push({ ...data, url });
      }

      // Agregamos refs y montos extraidos de TODAS las imagenes
      const allRefsLong = new Set<string>();
      const allRefsShort = new Set<string>();
      const allAmountsBs: number[] = [];
      const allCodes = new Set<string>();
      for (const o of ocrPerImage) {
        o.refs.forEach((r) => allRefsLong.add(r));
        o.shortRefs.forEach((r) => allRefsShort.add(r));
        o.amountsBs.forEach((a) => allAmountsBs.push(a));
        o.codesAprob.forEach((c) => allCodes.add(c));
      }

      // Comparar con lo que el mesonero ingreso (ref puede venir concatenada)
      const inputRefs = (pp.reference || '')
        .split(/[\/,;|+\-\s\n\r]+/)
        .map((s: string) => s.replace(/[^0-9]/g, '').trim())
        .filter((s: string) => s.length >= 4);

      const warnings: string[] = [];

      // Comparacion long ↔ input. Una ref larga "cubre" un input si:
      //   - el input es sufijo de la long (mesonero tipeo los ultimos N digitos)
      //   - O el input ES la long completa
      // Esto evita falsos positivos del tipo: input "518780" + long "061076518780"
      // — antes el short "8780" generaba un warning extra aunque la ref real
      // ya cubria el input completo.
      const longCovers = (long: string, input: string): boolean => {
        if (!long || !input) return false;
        return long.endsWith(input) || input === long;
      };

      const matchedLongs = new Set<string>();
      const unmatchedInputs: string[] = [];
      for (const input of inputRefs) {
        const hit = Array.from(allRefsLong).find((l) => longCovers(l, input));
        if (hit) matchedLongs.add(hit);
        else if (!allRefsShort.has(input)) unmatchedInputs.push(input);
        // Si el input solo aparece como short (mesonero tipeo 4 digitos
        // identicos a los ultimos 4 de una long), tambien lo damos por bueno.
        else {
          // Marcar la long de la cual deriva el short
          const hitShort = Array.from(allRefsLong).find(
            (l) => l.slice(-4) === input,
          );
          if (hitShort) matchedLongs.add(hitShort);
        }
      }

      // Refs ingresadas que NO aparecen en ninguna foto (real positive)
      if (unmatchedInputs.length > 0 && allRefsLong.size > 0) {
        warnings.push(
          `Refs ingresadas que NO aparecen en la(s) foto(s): ${unmatchedInputs.join(', ')}`,
        );
      }
      // Refs en la foto que NO matchean con ningun input. Reportamos las
      // refs LARGAS no matcheadas (no los shorts derivados de ellas).
      const unmatchedLongs = Array.from(allRefsLong).filter(
        (l) => !matchedLongs.has(l),
      );
      if (unmatchedLongs.length > 0 && inputRefs.length > 0) {
        warnings.push(
          `La(s) foto(s) tienen refs que el mesonero NO ingreso: ${unmatchedLongs.join(', ')}`,
        );
      }

      // Detectar reuso: cada ref larga extraida — ¿ya esta en otra orden?
      // Solo refs de 8+ digitos (las refs cortas de 4 digitos generan
      // demasiados falsos positivos contra pagos viejos). Adicionalmente
      // filtramos por confianza: solo cuenta como fraud_suspect si la
      // otra orden esta cerca en tiempo (<24h) o tiene monto similar
      // (+/- 5%). Si no, queda como warning informativo "revisar manual".
      const rawDups: any[] = [];
      for (const refLong of allRefsLong) {
        if (refLong.length < 8) continue;
        const conflict = await this.paymentsService.checkReferenceUsed(
          refLong,
          orderId,
        );
        if (conflict?.conflicts?.length) {
          for (const c of conflict.conflicts) rawDups.push(c);
        }
      }

      const SAME_DAY_MS = 24 * 60 * 60 * 1000;
      const AMOUNT_TOLERANCE = 0.05;
      const orderTime = new Date(
        (order as any).createdAt || (order as any).updatedAt || Date.now(),
      ).getTime();
      const ppAmount = Number((pp as any).amount || 0);
      const highConfidenceDups = rawDups.filter((d: any) => {
        const dTime = d.createdAt ? new Date(d.createdAt).getTime() : null;
        const sameDay = dTime != null && Math.abs(dTime - orderTime) < SAME_DAY_MS;
        const amountClose =
          ppAmount > 0 &&
          Number(d.amount) > 0 &&
          Math.abs(Number(d.amount) - ppAmount) / ppAmount < AMOUNT_TOLERANCE;
        return sameDay || amountClose;
      });

      if (highConfidenceDups.length > 0) {
        const where = highConfidenceDups
          .map(
            (c: any) =>
              `${c.part} en orden #${String(c.orderId).slice(-8).toUpperCase()}`,
          )
          .join('; ');
        warnings.push(`POSIBLE REUSO DE VOUCHER: ${where}`);
      } else if (rawDups.length > 0) {
        const where = rawDups
          .map(
            (c: any) =>
              `${c.part} en orden #${String(c.orderId).slice(-8).toUpperCase()}`,
          )
          .join('; ');
        warnings.push(
          `Ref aparece en otra orden (lejana en tiempo/monto, revisar manual): ${where}`,
        );
      }

      const duplicateInOtherOrders = highConfidenceDups;
      const status =
        highConfidenceDups.length > 0
          ? 'fraud_suspect'
          : warnings.length > 0
            ? 'mismatch'
            : 'ok';

      const ocrPayload = {
        processedAt: new Date(),
        status,
        imagesProcessed: ocrPerImage.length,
        extractedRefs: Array.from(allRefsLong),
        extractedShortRefs: Array.from(allRefsShort),
        extractedAmountsBs: allAmountsBs,
        extractedCodes: Array.from(allCodes),
        inputRefs,
        warnings,
        duplicateInOtherOrders,
        perImage: ocrPerImage.map((o) => ({
          url: o.url,
          refs: o.refs,
          amountsBs: o.amountsBs,
          codes: o.codesAprob,
          type: o.type,
          status: o.status,
          durationMs: o.durationMs,
          // Persistimos el texto crudo (truncado a 1500 chars en parser) para
          // poder auditar mismatches sin tener que re-correr tesseract.
          raw: o.raw,
        })),
      };

      await this.orderModel
        .updateOne(
          { _id: orderId, [`pendingPayments.${i}._id`]: pp._id },
          { $set: { [`pendingPayments.${i}.ocr`]: ocrPayload } },
        )
        .exec();
      anyChange = true;
    }

    if (anyChange) {
      // Refrescar la orden y emitir WS para que el cajero vea el flag
      const fresh = await this.orderModel
        .findOne({ _id: orderId })
        .lean()
        .exec();
      if (fresh) {
        this.posGateway.notifyOrderUpdated({ ...fresh, id: fresh._id });
      }
    }
  }

  /**
   * Si en el body viene `pendingPayments[]`, valida que ninguna referencia
   * (ni cada parte si viene concatenada con / , ;) este ya usada en otra
   * orden. Bloquea fraudes tipo "voucher reusado de otra mesonera".
   *
   * Ejecutar SIEMPRE que la orden vaya a recibir un cobro pendiente,
   * tanto desde APK como desde web. Si encuentra conflictos lanza 400 con
   * detalle para que el cliente muestre alerta clara.
   */
  private async assertPendingRefsAreUnique(
    pendingPayments: any[] | undefined,
    excludeOrderId?: string,
  ): Promise<void> {
    if (!pendingPayments || pendingPayments.length === 0) return;
    const allConflicts: any[] = [];
    for (const pp of pendingPayments) {
      const ref = (pp?.reference || '').trim();
      if (!ref) continue;
      // Pasar el metodo para que la validacion sea por sistema de pago:
      // PAGO_MOVIL y CARD/TRANSFER usan numeraciones independientes, no deben cruzarse.
      const result = await this.paymentsService.checkReferenceUsed(
        ref,
        excludeOrderId,
        pp?.method,
      );
      if (result?.conflicts?.length) {
        for (const c of result.conflicts) allConflicts.push(c);
      }
    }
    if (allConflicts.length === 0) return;
    const lines = allConflicts.map((c) => {
      const oid = String(c.orderId || '').slice(-8).toUpperCase();
      const where =
        c.source === 'pendingPayments'
          ? 'pendiente de verificacion'
          : c.source === 'pagoMoviles'
            ? 'pago movil'
            : 'pago aprobado';
      const amt = c.amount ? ` $${Number(c.amount).toFixed(2)}` : '';
      return `Ref ${c.part}: ya usada en orden #${oid} (${where}${amt})`;
    });
    throw new BadRequestException({
      code: 'DUPLICATE_REFERENCE',
      message:
        'Una o mas referencias ya fueron usadas en otra orden. Verifica que no estes repitiendo un voucher.',
      conflicts: allConflicts,
      details: lines,
    });
  }

  /**
   * Si la orden quedo PAID y aun no tiene factura, crea una automaticamente
   * derivando paymentType de los Payment ya registrados. Idempotente: si
   * existe factura para este orderId no hace nada. No bloquea el flujo —
   * cualquier error solo se loguea.
   *
   * Esto cubre el race condition del frontend (router.push aborta el await
   * createInvoice) que causaba ~8% de ordenes pagadas sin factura.
   */
  private async ensureInvoiceForPaidOrder(order: any): Promise<void> {
    try {
      if (!order || !order._id) return;
      if (order.status !== OrderStatusEnum.PAID) return;

      const existing = await this.invoiceModel
        .findOne({ orderId: String(order._id) })
        .lean()
        .exec();
      if (existing) return;

      const payments = await this.paymentModel
        .find({ orderId: String(order._id) })
        .lean()
        .exec();
      // Prioridad: CARD > TRANSFER > PAGO_MOVIL > CASH
      const methods = payments.map((p: any) => p.method);
      let paymentType = 'cash';
      if (methods.includes('CARD')) paymentType = 'card';
      else if (methods.includes('TRANSFER')) paymentType = 'transfer';
      else if (methods.includes('PAGO_MOVIL')) paymentType = 'paymobil';

      const tipAmount = order.tipAmount || 0;
      const total = (order.total || 0) + tipAmount;
      const last4 = String(order._id).slice(-4).toUpperCase();
      const ts = Date.now().toString().slice(-8);
      const invoiceNumber = `FAC-${ts}-${last4}`;
      const paidAt = order.paidAt || order.updatedAt || new Date();
      const bcvRate = payments[0]?.bcvRate;

      const items = (order.items || []).map((it: any) => ({
        productId: it.productId,
        name: it.name,
        description: it.notes || it.name,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        total: it.quantity * it.unitPrice,
        notes: it.notes || undefined,
      }));

      const inv: any = {
        invoiceNumber,
        orderId: String(order._id),
        customerId: order.customerId || '',
        customerName: 'Cliente no especificado',
        subtotal: order.subtotal || 0,
        serviceCharge: order.serviceCharge || 0,
        tax: order.tax || 0,
        total,
        totalAmount: total,
        paymentType,
        currency: 'USD',
        status: 'paid',
        createdAt: paidAt,
        updatedAt: paidAt,
        paidAt,
        items,
      };
      if (tipAmount > 0) inv.tip = tipAmount;
      if (bcvRate) inv.bcvRate = bcvRate;

      await this.invoiceModel.create(inv);
    } catch (err) {
      // No bloquear el update de la orden
      // eslint-disable-next-line no-console
      console.error(
        `[OrdersService] auto-crear factura fallo para orden ${order?._id}:`,
        err,
      );
    }
  }

  /**
   * APKs < 1-may-2026 normalizaban OrderItem con `productName` pero sin `name`.
   * Al re-enviar esos items en un PATCH (agregar items a orden), el `name`
   * llega vacio o ausente. Este helper resuelve el nombre correcto:
   *   1. Usa `name` si no es vacio.
   *   2. Cae a `productName`.
   *   3. Si ambos vacios, busca el nombre en la coleccion `products`.
   * Se aplica tanto en create como en update para cualquier array de items.
   */
  private async resolveItemNames<
    T extends { name?: string; productName?: string; productId?: string },
  >(items: T[] | undefined): Promise<T[]> {
    if (!items) return [];

    // Detectar items sin nombre para hacer un solo query
    const needsLookup = items.filter(
      (it) => !it.name && !it.productName && it.productId,
    );
    const nameMap = new Map<string, string>();
    if (needsLookup.length > 0) {
      const productIds = needsLookup.map((it) => it.productId!);
      const products: any[] = await (this.orderModel as any).db
        .collection('products')
        .find({ _id: { $in: productIds } }, { projection: { name: 1 } })
        .toArray();
      for (const p of products) {
        if (p._id && p.name) nameMap.set(String(p._id), String(p.name));
      }
    }

    return items.map((item) => ({
      ...item,
      name:
        item.name ||
        item.productName ||
        (item.productId ? nameMap.get(item.productId) : undefined) ||
        '',
    }));
  }

  /**
   * Evita que un mesonero modifique ordenes de otro mesonero. Cajero,
   * admin y manager pasan libres porque por diseno pueden tocar cualquier
   * orden (cobro, correcciones, asignaciones). Si la llamada viene sin
   * `user` (p. ej. webhook o script interno), no se valida ownership.
   */
  private async assertWaiterOwnership(orderId: string, user: AuthUser): Promise<void> {
    if (!user) return;
    const role = String(user.role || '').toLowerCase();
    if (role !== 'waiter') return;

    const order = await this.orderModel
      .findOne({ _id: orderId }, { waiterId: 1, userId: 1 })
      .lean()
      .exec();
    if (!order) throw new NotFoundException(`Order with ID ${orderId} not found`);

    const isOwner =
      order.waiterId === user.id || (order as unknown as { userId?: string }).userId === user.id;
    if (!isOwner) {
      throw new ForbiddenException(
        'Esta orden pertenece a otro mesonero. No puedes modificarla.',
      );
    }
  }

  async create(createOrderDto: CreateOrderDto) {
    // Bloquear refs duplicadas si vienen pendingPayments al crear
    await this.assertPendingRefsAreUnique(
      (createOrderDto as any).pendingPayments,
    );
    let serviceCharge = createOrderDto.serviceCharge || 0;

    if (
      createOrderDto.waiterId &&
      createOrderDto.serviceCharge === undefined
    ) {
      serviceCharge = createOrderDto.subtotal * 0.1;
    }

    // Si viene tableId, reservamos la mesa ATOMICAMENTE antes de crear la
    // orden. Aceptamos dos escenarios:
    //   a) mesa totalmente libre (flujo sin claim previo)
    //   b) mesa ya reservada por el mismo usuario que esta creando la
    //      orden (flujo con claim previo). El "mismo usuario" puede ser
    //      el userId (quien manda el request, ej cajero) O el waiterId
    //      (mesonero asignado). Esto cubre el caso del cajero que
    //      reserva mesa y luego asigna un mesonero distinto.
    const possibleClaimers = [
      createOrderDto.userId,
      createOrderDto.waiterId,
    ].filter((v): v is string => !!v);

    if (createOrderDto.tableId) {
      const claimed = await this.tableModel
        .findOneAndUpdate(
          {
            _id: createOrderDto.tableId,
            orderId: null,
            $or: [
              { isAvailable: true },
              possibleClaimers.length > 0
                ? {
                    isAvailable: false,
                    claimedBy: { $in: possibleClaimers },
                  }
                : { _id: '__never__' },
            ],
          },
          {
            status: TableStatusEnum.OCCUPIED,
            isAvailable: false,
            orderId: 'PENDING_ORDER_CREATION',
            claimedBy: null,
            claimedByName: null,
            claimedAt: null,
          },
          { new: true },
        )
        .lean();

      if (!claimed) {
        const existing = await this.orderModel
          .findOne({
            tableId: createOrderDto.tableId,
            status: {
              $in: [
                OrderStatusEnum.PENDING,
                OrderStatusEnum.IN_PROGRESS,
                OrderStatusEnum.READY,
              ],
            },
            isDeleted: { $ne: true },
          })
          .lean()
          .exec();
        if (existing) {
          const shortId = String(existing._id).slice(-8).toUpperCase();
          throw new BadRequestException(
            `La mesa ya tiene una orden activa (#${shortId}, estado ${existing.status}). ` +
              `Cobra, cancela o traspasa esa orden antes de crear una nueva en la misma mesa.`,
          );
        }
        const current = await this.tableModel
          .findOne({ _id: createOrderDto.tableId })
          .lean();
        if (
          current?.claimedBy &&
          !possibleClaimers.includes(current.claimedBy)
        ) {
          throw new BadRequestException(
            `La mesa la esta atendiendo ${current.claimedByName ?? 'otro mesonero'}.`,
          );
        }
        throw new BadRequestException(
          'La mesa no esta disponible. Refresca e intenta con otra.',
        );
      }
    }

    // Con la mesa ya reservada, creamos la orden. Si la creacion falla,
    // hacemos rollback de la mesa para no dejarla bloqueada.
    let order;
    try {
      order = await this.orderModel.create({
        ...createOrderDto,
        items: await this.resolveItemNames(createOrderDto.items),
        tax: createOrderDto.tax ?? 0,
        serviceCharge,
        createdAt: new Date(),
      });
    } catch (err) {
      if (createOrderDto.tableId) {
        await this.tableModel
          .findOneAndUpdate(
            {
              _id: createOrderDto.tableId,
              orderId: 'PENDING_ORDER_CREATION',
            },
            {
              status: TableStatusEnum.ISAVAILABLE,
              isAvailable: true,
              orderId: null,
            },
          )
          .lean();
      }
      throw err;
    }

    // Grabar el orderId real en la mesa (reemplaza el placeholder)
    if (createOrderDto.tableId) {
      const updatedTable = await this.tableModel
        .findOneAndUpdate(
          { _id: createOrderDto.tableId },
          { orderId: order._id.toString() },
          { new: true },
        )
        .lean();
      if (updatedTable) {
        this.posGateway.notifyTableUpdated({ ...updatedTable, id: updatedTable._id });
      }
    }

    const obj = order.toObject();
    const result = { ...obj, id: String(obj._id) };

    // Auditoria — al crear la orden, cada item es un ITEM_ADDED. Si la orden
    // tiene waiterId lo usamos como actor; si no, caemos al userId. El rol se
    // infiere como waiter cuando hay waiterId, sino system (en Fase 2 con el
    // refactor de endpoints a items dedicados, esto se reemplaza por el JWT).
    const actorId = createOrderDto.waiterId || createOrderDto.userId;
    const actorRole: ActorRole = createOrderDto.waiterId ? 'waiter' : 'system';
    const items: any[] = (obj.items as any[]) ?? [];
    if (actorId && items.length > 0) {
      void this.itemEvents.recordMany(
        items.map((it) => ({
          orderId: String(obj._id),
          itemId: String(it._id),
          productId: it.productId,
          productName: it.name,
          eventType: 'ITEM_ADDED' as const,
          qty: it.quantity ?? 1,
          station: it.station,
          actorId,
          actorRole,
        })),
      );
    }

    this.posGateway.notifyOrderCreated(result);

    // OCR async si vienen comprobantes desde el inicio (raro, pero soportado)
    if ((createOrderDto as any).pendingPayments?.length) {
      this.kickOffOcrInBackground(String(obj._id));
    }
    return result;
  }

  async findAll(filters?: {
    status?: string;
    paymentStatus?: string;
    tableId?: string;
    waiterId?: string;
    orderType?: string;
    active?: boolean;
    includeDeleted?: boolean;
    ids?: string[];
  }) {
    const query: any = {};

    // Por defecto excluir soft-deleted (cancelled via PIN)
    if (!filters?.includeDeleted) {
      query.isDeleted = { $ne: true };
    }

    if (filters?.status) {
      query.status = filters.status;
    }

    if (filters?.paymentStatus) {
      query.paymentStatus = filters.paymentStatus;
    }

    if (filters?.tableId) {
      query.tableId = filters.tableId;
    }

    if (filters?.waiterId) {
      query.waiterId = filters.waiterId;
    }

    if (filters?.orderType) {
      query.orderType = filters.orderType;
    }

    if (filters?.ids?.length) {
      query._id = { $in: filters.ids };
    }

    if (filters?.active !== undefined) {
      if (filters.active) {
        query.status = {
          $in: [
            OrderStatusEnum.PENDING,
            OrderStatusEnum.IN_PROGRESS,
            OrderStatusEnum.READY,
          ],
        };
      }
    }

    const orders = await this.orderModel.find(query).lean().sort({ createdAt: -1 }).exec();
    return orders.map((order) => ({ ...order, id: order._id }));
  }

  async findById(id: string) {
    const order = await this.orderModel.findOne({ _id: id }).lean().exec();
    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }
    return { ...order, id: order._id };
  }

  async update(id: string, updateOrderDto: UpdateOrderDto, user?: AuthUser) {
    await this.assertWaiterOwnership(id, user);
    // Bloquear fraudes: si vienen pendingPayments, ninguna referencia
    // (ni partes concatenadas) puede estar ya usada en otra orden.
    await this.assertPendingRefsAreUnique(
      (updateOrderDto as any).pendingPayments,
      id,
    );
    // Si hay traspaso (tableId cambia), reservamos la mesa destino
    // ATOMICAMENTE y solo si queda la operacion libramos la mesa origen.
    let previousTableId: string | null = null;
    if (updateOrderDto.tableId) {
      const current = await this.orderModel
        .findOne({ _id: id }, { tableId: 1 })
        .lean()
        .exec();
      const isTransfer =
        !!current && current.tableId !== updateOrderDto.tableId;

      if (isTransfer) {
        previousTableId = current?.tableId ?? null;
        const claimed = await this.tableModel
          .findOneAndUpdate(
            {
              _id: updateOrderDto.tableId,
              isAvailable: true,
              status: { $ne: TableStatusEnum.OCCUPIED },
            },
            {
              status: TableStatusEnum.OCCUPIED,
              isAvailable: false,
              orderId: id,
            },
            { new: true },
          )
          .lean();

        if (!claimed) {
          const conflicting = await this.orderModel
            .findOne({
              _id: { $ne: id },
              tableId: updateOrderDto.tableId,
              status: {
                $in: [
                  OrderStatusEnum.PENDING,
                  OrderStatusEnum.IN_PROGRESS,
                  OrderStatusEnum.READY,
                ],
              },
              isDeleted: { $ne: true },
            })
            .lean()
            .exec();
          if (conflicting) {
            const shortId = String(conflicting._id).slice(-8).toUpperCase();
            throw new BadRequestException(
              `La mesa destino ya tiene una orden activa (#${shortId}, estado ${conflicting.status}). ` +
                `No se puede traspasar a una mesa ocupada.`,
            );
          }
          throw new BadRequestException(
            'La mesa destino acaba de ser ocupada por otro usuario.',
          );
        }
        this.posGateway.notifyTableUpdated({ ...claimed, id: claimed._id });
      }
    }

    const patchPayload: any = { ...updateOrderDto, updatedAt: new Date() };
    if (patchPayload.items?.length) {
      patchPayload.items = await this.resolveItemNames(patchPayload.items);
    }
    const order = await this.orderModel.findOneAndUpdate(
      { _id: id },
      patchPayload,
      { new: true },
    ).lean().exec();
    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }

    // Auto-crear factura si la orden quedo PAID (idempotente)
    await this.ensureInvoiceForPaidOrder(order);

    // Si llegaron pendingPayments con fotos, disparar OCR en background
    // (no bloquea respuesta al mesonero — el resultado se persiste cuando
    //  termina y se notifica via WS al cajero).
    if ((updateOrderDto as any).pendingPayments?.length) {
      this.kickOffOcrInBackground(String(order._id));
    }

    // Si fue traspaso, liberar la mesa origen (solo si esta orden era su
    // dueño actual — evita pisar cambios de otra orden).
    if (previousTableId) {
      const released = await this.tableModel
        .findOneAndUpdate(
          { _id: previousTableId, orderId: id },
          {
            status: TableStatusEnum.ISAVAILABLE,
            isAvailable: true,
            orderId: null,
          },
          { new: true },
        )
        .lean();
      if (released) {
        this.posGateway.notifyTableUpdated({ ...released, id: released._id });
      }
    }

    const result = { ...order, id: order._id };
    this.posGateway.notifyOrderUpdated(result);
    return result;
  }

  async updateStatus(id: string, updateStatusDto: UpdateOrderStatusDto, user?: AuthUser) {
    await this.assertWaiterOwnership(id, user);
    const order = await this.orderModel.findOneAndUpdate(
      { _id: id },
      { status: updateStatusDto.status, updatedAt: new Date() },
      { new: true },
    ).lean().exec();
    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }
    // Auto-crear factura si quedo PAID
    await this.ensureInvoiceForPaidOrder(order);
    const result = { ...order, id: order._id };
    this.posGateway.notifyOrderUpdated(result);
    return result;
  }

  async addItem(id: string, addItemDto: OrderItemDto, user?: AuthUser) {
    await this.assertWaiterOwnership(id, user);
    const order = await this.orderModel.findOne({ _id: id }).exec();
    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }

    order.items.push({
      ...addItemDto,
      addedAt: new Date(),
    } as any);

    // Recalculate totals
    order.subtotal = order.items.reduce((sum, item) => sum + item.total, 0);
    if (order.serviceCharge === undefined) {
      order.serviceCharge = 0;
    }
    order.total = order.subtotal + order.serviceCharge + order.tax;

    await order.save();

    // Auditoria — registrar ITEM_ADDED. El _id del subdoc lo asigna mongoose
    // tras el save, asi que leemos el ultimo item del array.
    const addedItem = order.items[order.items.length - 1] as any;
    if (addedItem && user) {
      void this.itemEvents.record({
        orderId: id,
        itemId: String(addedItem._id),
        productId: addedItem.productId,
        productName: addedItem.name,
        eventType: 'ITEM_ADDED',
        qty: addedItem.quantity ?? 1,
        station: addedItem.station,
        actorId: user.id,
        actorName: user.name,
        actorRole: toActorRole(user.role),
      });
    }

    const obj = order.toObject();
    const result = { ...obj, id: String(obj._id) };
    this.posGateway.notifyOrderUpdated(result);
    return result;
  }

  async removeItem(id: string, itemIndex: number, user?: AuthUser) {
    await this.assertWaiterOwnership(id, user);
    const order = await this.orderModel.findOne({ _id: id }).exec();
    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }

    if (itemIndex < 0 || itemIndex >= order.items.length) {
      throw new BadRequestException('Invalid item index');
    }

    // Capturar el item ANTES del splice para poder loggear el evento despues
    // del save con sus datos originales (productId, name, qty, deliveredQty).
    const removedItem = order.items[itemIndex] as any;

    order.items.splice(itemIndex, 1);

    // Recalculate totals
    order.subtotal = order.items.reduce((sum, item) => sum + item.total, 0);
    if (order.serviceCharge === undefined) {
      order.serviceCharge = 0;
    }
    order.total = order.subtotal + order.serviceCharge + order.tax;

    await order.save();

    // Auditoria — el endpoint actual hace eliminacion fisica (splice). En
    // Fase 2 vamos a tener un endpoint /cancel que hace borrado logico con
    // PIN si deliveredQty > 0. Por ahora, solo loggeamos el evento para no
    // romper el flujo existente.
    if (removedItem && user) {
      void this.itemEvents.record({
        orderId: id,
        itemId: String(removedItem._id),
        productId: removedItem.productId,
        productName: removedItem.name,
        eventType: 'ITEM_CANCELLED',
        qty: removedItem.quantity ?? 1,
        previousDeliveredQty: removedItem.deliveredQty ?? 0,
        station: removedItem.station,
        reason: 'removeItem endpoint (legacy, sin razon explicita)',
        actorId: user.id,
        actorName: user.name,
        actorRole: toActorRole(user.role),
      });
    }

    const obj = order.toObject();
    const result = { ...obj, id: String(obj._id) };
    this.posGateway.notifyOrderUpdated(result);
    return result;
  }

  // ═══════════════════════════════════════════════════════════════════════
  //  FASE 2 — Acciones atomicas sobre items (deliver / cancel / no-charge)
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Recalcula subtotal/serviceCharge/total/noChargeAmount sobre la orden
   * MUTANDO los campos en memoria. NO hace save() — el caller decide cuando.
   *
   * Modelo de calculo (decision del negocio):
   *   subtotal       = Σ items NO cancelados (incluye los noCharge!)
   *   serviceCharge  = subtotal × 0.10  (base de comision al mesonero —
   *                    NO baja con cortesias para que el mesonero no pierda
   *                    plata por decisiones administrativas)
   *   noChargeAmount = Σ items con noCharge:true × precio
   *   total (cliente)= subtotal + serviceCharge − noChargeAmount
   */
  private recomputeOrderTotals(order: OrderDocument): void {
    const items: any[] = order.items as any[];
    const liveItems = items.filter((it) => !it.cancelledAt);
    const subtotal = liveItems.reduce(
      (s, it) => s + (Number(it.total) || 0),
      0,
    );
    const noChargeAmount = liveItems
      .filter((it) => it.noCharge === true)
      .reduce((s, it) => s + (Number(it.total) || 0), 0);

    // Solo recalculamos serviceCharge si la orden originalmente lo tenia
    // (algunas ordenes no llevan recargo, ej: takeaway sin mesonero)
    const hadServiceCharge = (order.serviceCharge ?? 0) > 0;
    const serviceCharge = hadServiceCharge ? +(subtotal * 0.1).toFixed(4) : 0;

    order.subtotal = +subtotal.toFixed(4);
    order.serviceCharge = serviceCharge;
    // noChargeAmount lo persistimos en un campo nuevo para que el frontend
    // pueda mostrarlo desglosado en factura. Mongoose en strict mode podria
    // descartarlo, asi que se hace via set() para forzarlo.
    (order as any).noChargeAmount = +noChargeAmount.toFixed(4);
    order.total = +(subtotal + serviceCharge - noChargeAmount).toFixed(4);
  }

  /**
   * Marca delta unidades de un item como entregadas. Idempotente en el
   * sentido de que un cliente puede retry sin duplicar (cada llamada
   * incrementa exactamente delta — el cliente debe ser cuidadoso, pero el
   * backend valida que no exceda quantity).
   *
   * Atomico: usa $inc con arrayFilters. No hay race condition con otros
   * deliver concurrentes para el mismo item.
   */
  async deliverItem(
    orderId: string,
    itemId: string,
    delta: number,
    user: AuthUser,
  ) {
    if (!user) {
      throw new UnauthorizedException('Se requiere autenticacion');
    }
    const inc = Math.max(1, Math.floor(delta || 1));

    const order = await this.orderModel.findOne({ _id: orderId }).exec();
    if (!order) {
      throw new NotFoundException(`Order with ID ${orderId} not found`);
    }
    const item = (order.items as any[]).find((it) => String(it._id) === itemId);
    if (!item) {
      throw new NotFoundException(`Item ${itemId} no encontrado en la orden`);
    }
    if (item.cancelledAt) {
      throw new BadRequestException('Item ya cancelado, no se puede entregar');
    }
    const currentDelivered = item.deliveredQty ?? 0;
    if (currentDelivered + inc > item.quantity) {
      throw new BadRequestException(
        `No se pueden entregar ${currentDelivered + inc} unidades, la orden solo tiene ${item.quantity}`,
      );
    }

    // Update atomico via arrayFilters
    await this.orderModel.updateOne(
      { _id: orderId },
      { $inc: { 'items.$[i].deliveredQty': inc } },
      { arrayFilters: [{ 'i._id': itemId }] },
    );

    // Evento de auditoria
    void this.itemEvents.record({
      orderId,
      itemId,
      productId: item.productId,
      productName: item.name,
      eventType: 'ITEM_DELIVERED',
      qty: inc,
      previousDeliveredQty: currentDelivered,
      newDeliveredQty: currentDelivered + inc,
      station: item.station,
      actorId: user.id,
      actorName: user.name,
      actorRole: toActorRole(user.role),
    });

    // Releer + emitir WS
    const fresh = await this.orderModel
      .findOne({ _id: orderId })
      .lean()
      .exec();
    if (fresh) {
      const result = { ...fresh, id: String(fresh._id) };
      this.posGateway.notifyOrderUpdated(result);
      return result;
    }
    return null;
  }

  /**
   * Bulk: marca todos los items con cierta station como totalmente entregados.
   * Util para el boton "Listo todo de cocina" / "Listo todo de barra".
   * Solo afecta items NO cancelados con deliveredQty < quantity.
   */
  async deliverStation(orderId: string, station: string, user: AuthUser) {
    if (!user) {
      throw new UnauthorizedException('Se requiere autenticacion');
    }
    const stationUpper = String(station).toUpperCase();
    const order = await this.orderModel.findOne({ _id: orderId }).exec();
    if (!order) {
      throw new NotFoundException(`Order with ID ${orderId} not found`);
    }

    const events: Parameters<typeof this.itemEvents.recordMany>[0] = [];
    let modified = 0;
    for (const it of order.items as any[]) {
      if (it.cancelledAt) continue;
      if (String(it.station ?? '').toUpperCase() !== stationUpper) continue;
      const delivered = it.deliveredQty ?? 0;
      const pending = (it.quantity ?? 0) - delivered;
      if (pending <= 0) continue;
      it.deliveredQty = it.quantity;
      modified++;
      events.push({
        orderId,
        itemId: String(it._id),
        productId: it.productId,
        productName: it.name,
        eventType: 'ITEM_DELIVERED',
        qty: pending,
        previousDeliveredQty: delivered,
        newDeliveredQty: it.quantity,
        station: it.station,
        actorId: user.id,
        actorName: user.name,
        actorRole: toActorRole(user.role),
      });
    }

    if (modified === 0) {
      return { message: 'No hay items pendientes de esta estacion', modified: 0 };
    }

    await order.save();
    void this.itemEvents.recordMany(events);

    const obj = order.toObject();
    const result = { ...obj, id: String(obj._id) };
    this.posGateway.notifyOrderUpdated(result);
    return { ...result, modified };
  }

  /**
   * Borrado logico de un item — solo permitido si NO se ha entregado nada.
   * Si deliveredQty > 0, el caller debe usar /no-charge en su lugar.
   * Sin PIN. Item permanece en items[] pero se ignora en totales.
   */
  async cancelItem(
    orderId: string,
    itemId: string,
    reason: string,
    user: AuthUser,
  ) {
    if (!user) {
      throw new UnauthorizedException('Se requiere autenticacion');
    }
    if (!reason || !reason.trim()) {
      throw new BadRequestException('reason es obligatorio');
    }

    const order = await this.orderModel.findOne({ _id: orderId }).exec();
    if (!order) {
      throw new NotFoundException(`Order with ID ${orderId} not found`);
    }

    if (order.paymentStatus === 'paid') {
      throw new BadRequestException(
        'No se pueden cancelar items en una orden ya pagada',
      );
    }

    const item = (order.items as any[]).find((it) => String(it._id) === itemId);
    if (!item) {
      throw new NotFoundException(`Item ${itemId} no encontrado en la orden`);
    }
    if (item.cancelledAt) {
      throw new BadRequestException('Item ya estaba cancelado');
    }
    if ((item.deliveredQty ?? 0) > 0) {
      throw new BadRequestException(
        'Item ya entregado parcialmente — usa /no-charge para aplicar cortesia con PIN',
      );
    }

    // Borrado logico
    item.cancelledAt = new Date();
    item.cancelledBy = user.id;
    item.cancelReason = reason.trim();

    this.recomputeOrderTotals(order);
    await order.save();

    void this.itemEvents.record({
      orderId,
      itemId,
      productId: item.productId,
      productName: item.name,
      eventType: 'ITEM_CANCELLED',
      qty: item.quantity ?? 1,
      previousDeliveredQty: 0,
      station: item.station,
      reason: reason.trim(),
      actorId: user.id,
      actorName: user.name,
      actorRole: toActorRole(user.role),
    });

    const obj = order.toObject();
    const result = { ...obj, id: String(obj._id) };
    this.posGateway.notifyOrderUpdated(result);
    return result;
  }

  /**
   * Aplica cortesia (no-charge) a un item. Item permanece en factura para
   * inventario y trackeo, pero su precio NO se cobra al cliente. Requiere
   * PIN admin obligatorio (validado contra users con role admin/manager).
   */
  async noChargeItem(
    orderId: string,
    itemId: string,
    reason: string,
    adminPin: string,
    user: AuthUser,
  ) {
    if (!user) {
      throw new UnauthorizedException('Se requiere autenticacion');
    }
    if (!reason || !reason.trim()) {
      throw new BadRequestException('reason es obligatorio');
    }
    if (!adminPin || !adminPin.trim()) {
      throw new UnauthorizedException(
        'PIN admin obligatorio para aplicar cortesia',
      );
    }

    // Validar PIN contra users con rol admin/manager
    const pinCheck = await this.authService.verifyAdminPin(adminPin);
    if (!pinCheck.valid) {
      throw new UnauthorizedException('PIN admin invalido');
    }

    const order = await this.orderModel.findOne({ _id: orderId }).exec();
    if (!order) {
      throw new NotFoundException(`Order with ID ${orderId} not found`);
    }

    if (order.paymentStatus === 'paid') {
      throw new BadRequestException(
        'No se pueden aplicar cortesias a una orden ya pagada',
      );
    }

    const item = (order.items as any[]).find((it) => String(it._id) === itemId);
    if (!item) {
      throw new NotFoundException(`Item ${itemId} no encontrado en la orden`);
    }
    if (item.cancelledAt) {
      throw new BadRequestException(
        'Item cancelado — no se puede aplicar cortesia',
      );
    }
    if (item.noCharge === true) {
      throw new BadRequestException('Item ya marcado como cortesia');
    }

    // Marcar como cortesia (preservando snapshot del estado al momento)
    item.noCharge = true;
    item.noChargeAt = new Date();
    item.noChargeBy = user.id;
    item.noChargeReason = reason.trim();
    item.noChargePinValidatedByUserId = pinCheck.adminId ?? null;
    item.noChargeDeliveredQtyAtTime = item.deliveredQty ?? 0;

    this.recomputeOrderTotals(order);
    await order.save();

    void this.itemEvents.record({
      orderId,
      itemId,
      productId: item.productId,
      productName: item.name,
      eventType: 'ITEM_NO_CHARGE',
      qty: item.quantity ?? 1,
      previousDeliveredQty: item.deliveredQty ?? 0,
      newDeliveredQty: item.deliveredQty ?? 0,
      station: item.station,
      reason: reason.trim(),
      actorId: user.id,
      actorName: user.name,
      actorRole: toActorRole(user.role),
      pinValidated: true,
      pinValidatedByUserId: pinCheck.adminId ?? undefined,
      pinValidatedByUserName: pinCheck.adminName ?? undefined,
    });

    const obj = order.toObject();
    const result = { ...obj, id: String(obj._id) };
    this.posGateway.notifyOrderUpdated(result);
    return result;
  }

  async remove(id: string, user?: AuthUser) {
    await this.assertWaiterOwnership(id, user);
    const order = await this.orderModel.findOne({ _id: id }).exec();
    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }

    // If tableId exists, free the table
    if (order.tableId) {
      const updatedTable = await this.tableModel
        .findOneAndUpdate(
          { _id: order.tableId },
          {
            status: TableStatusEnum.ISAVAILABLE,
            isAvailable: true,
            orderId: null,
          },
          { new: true },
        )
        .lean();
      if (updatedTable) {
        this.posGateway.notifyTableUpdated({ ...updatedTable, id: updatedTable._id });
      }
    }

    await this.orderModel.deleteOne({ _id: id });
    this.posGateway.notifyOrderDeleted(id);
    return { message: 'Order deleted successfully' };
  }

  async findPendingVerification() {
    const orders = await this.orderModel
      .find({ paymentStatus: 'pending_verification' })
      .lean()
      .exec();
    return orders.map((o: any) => ({ ...o, id: o._id }));
  }

  async addAdditionalNote(
    id: string,
    text: string,
    authorId?: string,
    authorName?: string,
    user?: AuthUser,
  ) {
    await this.assertWaiterOwnership(id, user);
    const trimmed = (text ?? '').trim();
    if (!trimmed) {
      throw new BadRequestException('La nota no puede estar vacia');
    }
    const note = {
      text: trimmed,
      createdAt: new Date(),
      authorId: authorId ?? undefined,
      authorName: authorName ?? undefined,
    };
    const order = await this.orderModel
      .findOneAndUpdate(
        { _id: id },
        { $push: { additionalNotes: note }, $set: { updatedAt: new Date() } },
        { new: true },
      )
      .lean()
      .exec();
    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }
    const result = { ...order, id: order._id };
    this.posGateway.notifyOrderUpdated(result);
    return result;
  }

  /**
   * Soft delete: cancela orden con PIN admin/manager.
   * status=CANCELLED, isDeleted=true, libera mesa.
   * Mantiene la data para auditoria.
   */
  async cancelWithPin(
    id: string,
    pin: string,
    reason?: string,
    requestUserId?: string,
    requestUserName?: string,
  ) {
    const trimmed = (pin ?? '').trim();
    if (!trimmed) {
      throw new BadRequestException('PIN requerido');
    }

    // Solo usuarios con role admin pueden resetear/cancelar ordenes con PIN
    const admin = await this.userModel
      .findOne({
        role: 'admin',
        pin: trimmed,
      })
      .lean()
      .exec();
    if (!admin) {
      throw new BadRequestException('PIN invalido');
    }

    const order = await this.orderModel.findOne({ _id: id }).exec();
    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }

    // Liberar mesa si esta asignada
    if (order.tableId) {
      const updatedTable = await this.tableModel
        .findOneAndUpdate(
          { _id: order.tableId },
          {
            status: TableStatusEnum.ISAVAILABLE,
            isAvailable: true,
            orderId: null,
          },
          { new: true },
        )
        .lean();
      if (updatedTable) {
        this.posGateway.notifyTableUpdated({ ...updatedTable, id: updatedTable._id });
      }
    }

    const cancelled = await this.orderModel
      .findOneAndUpdate(
        { _id: id },
        {
          $set: {
            status: OrderStatusEnum.CANCELLED,
            isDeleted: true,
            deletedAt: new Date(),
            deletedBy: requestUserName ?? requestUserId ?? admin.name ?? 'Admin',
            deletedReason: reason ?? null,
            updatedAt: new Date(),
          },
        },
        { new: true },
      )
      .lean()
      .exec();

    const result = { ...cancelled, id: cancelled?._id };
    this.posGateway.notifyOrderUpdated(result);
    return { success: true, order: result, validatedBy: admin.name };
  }

  /**
   * Atomically generate a human-readable order number for a given date.
   * Uses a counter collection with findOneAndUpdate + upsert for race-safety.
   * Format: <LETTER><###>-<DD>-<MM>-<YYYY>
   */
  async generateOrderNumber(date: Date = new Date()): Promise<string> {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = String(date.getFullYear());
    const counterId = `${year}-${month}-${day}`;

    const db = this.orderModel.db;
    const countersCol = db.collection('orderCounters');

    const result = await countersCol.findOneAndUpdate(
      { _id: counterId } as any,
      {
        $inc: { count: 1 },
        $set: { lastUpdated: new Date(), date: counterId },
      },
      { upsert: true, returnDocument: 'after' },
    );

    const newCount = result?.count ?? 1;
    const prefix = this.correlativoToPrefix(newCount);
    return `${prefix}-${day}-${month}-${year}`;
  }

  private correlativoToPrefix(count: number): string {
    if (count < 1) return 'A001';

    if (count <= 2600) {
      const letterIdx = Math.floor((count - 1) / 100);
      const num = ((count - 1) % 100) + 1;
      const letter = String.fromCharCode(65 + letterIdx);
      return `${letter}${String(num).padStart(3, '0')}`;
    }

    const eff = count - 2600;
    const blockIdx = Math.floor((eff - 1) / 100);
    const num = ((eff - 1) % 100) + 1;
    const l1 = Math.floor(blockIdx / 26);
    const l2 = blockIdx % 26;
    if (l1 >= 26) {
      return `Z${count.toString(16).toUpperCase().padStart(3, '0')}`;
    }
    const letters = String.fromCharCode(65 + l1) + String.fromCharCode(65 + l2);
    return `${letters}${String(num).padStart(3, '0')}`;
  }

  async getPosData() {
    const activeStatuses = [
      OrderStatusEnum.PENDING,
      OrderStatusEnum.IN_PROGRESS,
      OrderStatusEnum.READY,
    ];

    const activeOrders = await this.orderModel
      .find({ status: { $in: activeStatuses }, isDeleted: { $ne: true } })
      .lean()
      .sort({ createdAt: -1 })
      .exec();

    const tables = await this.tableModel.find({}).lean().exec();

    const users = await this.userModel.find({}).lean().exec();

    return {
      activeOrders: activeOrders.map((order) => ({ ...order, id: order._id })),
      tables: tables.map((table: any) => ({
        ...table,
        id: table._id,
      })),
      users: users.map((user: any) => ({
        ...user,
        id: user._id,
      })),
    };
  }
}
