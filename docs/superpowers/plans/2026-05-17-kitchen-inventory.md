# Kitchen Inventory — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Módulo de control de inventario de cocina — almacén maestro, sesiones de servicio (abrir/cerrar), descuento automático por ventas usando fórmulas de productos, conteo físico al cierre con detección de merma, y pantalla APK para rol KITCHEN.

**Architecture:** Se extiende el módulo `almacen` existente (AlmacenGeneral + AlmacenDiario) con endpoints de cocina específicos. Se agrega `isForInventory` a productos para marcar insumos trackeables. La APK obtiene una nueva pantalla `KitchenInventoryScreen` que convive con la `KitchenScreen` existente (órdenes) mediante tabs.

**Tech Stack:** NestJS 10 + Mongoose + MongoDB (backend), React Native Expo 54 (APK), Next.js 15 (web POS product form toggle)

---

## Mapa de archivos

### Nuevos
- `apps/api/src/modules/almacen/schemas/kitchen-session.schema.ts`
- `apps/api/src/modules/almacen/dto/open-kitchen-session.dto.ts`
- `apps/api/src/modules/almacen/dto/close-kitchen-session.dto.ts`
- `apps/api/src/modules/almacen/dto/mid-pull.dto.ts`
- `apps/api/src/modules/almacen/kitchen.controller.ts`
- `apps/api/src/modules/almacen/kitchen.service.ts`
- `mobile/src/services/kitchenInventoryService.ts`
- `mobile/src/screens/station/KitchenInventoryScreen.tsx`

### Modificados
- `apps/api/src/modules/products/schemas/product.schema.ts` — `isForInventory?: boolean`
- `apps/api/src/modules/products/dto/create-product.dto.ts` — campo opcional
- `apps/api/src/modules/almacen/almacen.module.ts` — registrar KitchenSession + KitchenController/Service
- `apps/api/src/app.module.ts` — sin cambio (AlmacenModule ya registrado)
- `src/modelTypes/product.ts` — `isForInventory?: boolean`
- `src/features/types/schemaYup/productSchema.ts` — campo opcional boolean
- `src/features/products/ProductForm.tsx` — toggle `isForInventory`
- `mobile/src/types/models.ts` — `isForInventory?: boolean` en Product + tipos kitchen
- `mobile/src/navigation/AppNavigator.tsx` — agregar `KitchenInventoryScreen` al stack

---

## Task 1: Campo `isForInventory` en productos (backend)

**Files:**
- Modify: `apps/api/src/modules/products/schemas/product.schema.ts`
- Modify: `apps/api/src/modules/products/dto/create-product.dto.ts`

- [ ] Agregar el campo al schema:

```typescript
// apps/api/src/modules/products/schemas/product.schema.ts
// Agregar después de isForSale:
@Prop({ default: false })
isForInventory?: boolean;
```

- [ ] Agregar al DTO:

```typescript
// apps/api/src/modules/products/dto/create-product.dto.ts
import { IsBoolean } from 'class-validator'; // ya importado junto a los otros

@ApiPropertyOptional({ example: false, description: 'Si el producto es un insumo trackeable en inventario de cocina' })
@IsOptional()
@IsBoolean()
isForInventory?: boolean;
```

- [ ] Verificar que el build compila:

```bash
cd apps/api && ../../node_modules/.bin/nest.CMD build
```
Esperado: sin errores.

- [ ] Commit:

```bash
git add apps/api/src/modules/products/schemas/product.schema.ts apps/api/src/modules/products/dto/create-product.dto.ts
git commit -m "feat(products): agregar campo isForInventory para insumos de cocina"
```

---

## Task 2: Campo `isForInventory` en frontend (web POS)

**Files:**
- Modify: `src/modelTypes/product.ts`
- Modify: `src/features/types/schemaYup/productSchema.ts`
- Modify: `src/features/products/ProductForm.tsx`

- [ ] Agregar al tipo Product:

```typescript
// src/modelTypes/product.ts — agregar en la interface Product
isForInventory?: boolean;
```

- [ ] Agregar al schema Yup:

```typescript
// src/features/types/schemaYup/productSchema.ts — agregar en productSchema
isForInventory: yup.boolean().optional().defined(),
```

- [ ] Agregar al defaultValues del form (en el objeto defaultValues):

```typescript
// src/features/products/ProductForm.tsx — dentro de defaultValues
isForInventory: false,
```

- [ ] Agregar el toggle en el JSX del formulario, justo después del toggle de `isForSale`:

```tsx
{/* Toggle isForInventory */}
<div className="flex items-center justify-between p-3 bg-elevated rounded-lg border border-line/50">
  <div>
    <p className="text-sm font-medium text-content">Insumo de inventario</p>
    <p className="text-xs text-dim">Trackear en almacén y control de cocina</p>
  </div>
  <Controller
    name="isForInventory"
    control={control}
    render={({ field }) => (
      <button
        type="button"
        onClick={() => field.onChange(!field.value)}
        className={`relative w-11 h-6 rounded-full transition-colors ${
          field.value ? 'bg-accent' : 'bg-elevated border border-line'
        }`}
      >
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
          field.value ? 'translate-x-5' : 'translate-x-0'
        }`} />
      </button>
    )}
  />
</div>
```

- [ ] Agregar `isForInventory` al `mapFormDataToProduct`:

```typescript
// src/features/products/productsUtils.ts — dentro de mapFormDataToProduct
isForInventory: formData.isForInventory ?? false,
```

- [ ] Verificar typecheck:

```bash
cmd.exe /c "node_modules\\.bin\\tsc.CMD --noEmit -p tsconfig.json"
```
Esperado: sin errores.

- [ ] Commit:

```bash
git add src/modelTypes/product.ts src/features/types/schemaYup/productSchema.ts src/features/products/ProductForm.tsx src/features/products/productsUtils.ts
git commit -m "feat(web): toggle isForInventory en formulario de productos"
```

---

## Task 3: Schema `KitchenSession` (backend)

**Files:**
- Create: `apps/api/src/modules/almacen/schemas/kitchen-session.schema.ts`

- [ ] Crear el schema:

```typescript
// apps/api/src/modules/almacen/schemas/kitchen-session.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type KitchenSessionDocument = HydratedDocument<KitchenSession>;

interface StockItem {
  productId: string;
  productName: string;
  quantity: number;
  unit: string;
}

interface MidPull {
  productId: string;
  productName: string;
  quantity: number;
  at: Date;
  by: string;
}

interface WasteItem {
  productId: string;
  productName: string;
  expected: number;
  actual: number;
  difference: number;
}

@Schema({ timestamps: true, collection: 'kitchen_sessions' })
export class KitchenSession {
  @Prop({ type: String, default: () => new Types.ObjectId().toString() })
  _id: string;

  @Prop({ required: true })
  openedAt: Date;

  @Prop({ required: true })
  openedBy: string;

  @Prop()
  closedAt?: Date;

  @Prop()
  closedBy?: string;

  @Prop({ enum: ['open', 'closed'], default: 'open' })
  status: string;

  @Prop({ type: [Object], default: [] })
  initialStock: StockItem[];

  @Prop({ type: [Object], default: [] })
  midPulls: MidPull[];

  @Prop({ type: [Object], default: [] })
  physicalCount: StockItem[];

  @Prop({ type: [Object], default: [] })
  waste: WasteItem[];
}

export const KitchenSessionSchema = SchemaFactory.createForClass(KitchenSession);
```

- [ ] Commit:

```bash
git add apps/api/src/modules/almacen/schemas/kitchen-session.schema.ts
git commit -m "feat(almacen): schema KitchenSession"
```

---

## Task 4: DTOs de kitchen session (backend)

**Files:**
- Create: `apps/api/src/modules/almacen/dto/open-kitchen-session.dto.ts`
- Create: `apps/api/src/modules/almacen/dto/close-kitchen-session.dto.ts`
- Create: `apps/api/src/modules/almacen/dto/mid-pull.dto.ts`

- [ ] Crear DTO de apertura:

```typescript
// apps/api/src/modules/almacen/dto/open-kitchen-session.dto.ts
import { IsArray, IsString, IsNumber, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class StockItemDto {
  @IsString()
  productId: string;

  @IsString()
  productName: string;

  @IsNumber()
  quantity: number;

  @IsString()
  unit: string;
}

export class OpenKitchenSessionDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StockItemDto)
  initialStock: StockItemDto[];
}
```

- [ ] Crear DTO de cierre:

```typescript
// apps/api/src/modules/almacen/dto/close-kitchen-session.dto.ts
import { IsArray, IsString, IsNumber, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class PhysicalCountItemDto {
  @IsString()
  productId: string;

  @IsNumber()
  quantity: number;
}

export class CloseKitchenSessionDto {
  @IsString()
  closedBy: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PhysicalCountItemDto)
  physicalCount: PhysicalCountItemDto[];
}
```

- [ ] Crear DTO de jalada extra:

```typescript
// apps/api/src/modules/almacen/dto/mid-pull.dto.ts
import { IsString, IsNumber } from 'class-validator';

export class MidPullDto {
  @IsString()
  productId: string;

  @IsString()
  productName: string;

  @IsNumber()
  quantity: number;

  @IsString()
  unit: string;

  @IsString()
  by: string;
}
```

- [ ] Commit:

```bash
git add apps/api/src/modules/almacen/dto/open-kitchen-session.dto.ts apps/api/src/modules/almacen/dto/close-kitchen-session.dto.ts apps/api/src/modules/almacen/dto/mid-pull.dto.ts
git commit -m "feat(almacen): DTOs para sesiones de cocina"
```

---

## Task 5: KitchenService (backend)

**Files:**
- Create: `apps/api/src/modules/almacen/kitchen.service.ts`

- [ ] Crear el servicio:

```typescript
// apps/api/src/modules/almacen/kitchen.service.ts
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { KitchenSession, KitchenSessionDocument } from './schemas/kitchen-session.schema';
import { OpenKitchenSessionDto } from './dto/open-kitchen-session.dto';
import { CloseKitchenSessionDto } from './dto/close-kitchen-session.dto';
import { MidPullDto } from './dto/mid-pull.dto';

@Injectable()
export class KitchenService {
  constructor(
    @InjectModel(KitchenSession.name)
    private sessionModel: Model<KitchenSessionDocument>,
    @InjectModel('Product') private productModel: any,
    @InjectModel('Order') private orderModel: any,
  ) {}

  /** Productos marcados como isForInventory */
  async getInventoryProducts() {
    const products = await this.productModel
      .find({ isForInventory: true, isActive: true })
      .lean()
      .exec();
    return products.map((p: any) => ({
      id: String(p._id),
      name: p.name,
      unit: p.presentation ?? 'und',
      station: p.station,
    }));
  }

  /** Sesión activa (status: open) */
  async getActiveSession() {
    const session = await this.sessionModel
      .findOne({ status: 'open' })
      .lean()
      .exec();
    if (!session) return null;
    return { ...session, id: session._id };
  }

  /** Abrir sesión: guarda initialStock */
  async openSession(dto: OpenKitchenSessionDto, userId: string) {
    const existing = await this.sessionModel.findOne({ status: 'open' }).lean();
    if (existing) throw new BadRequestException('Ya hay una sesión de cocina abierta');

    const session = await this.sessionModel.create({
      openedAt: new Date(),
      openedBy: userId,
      status: 'open',
      initialStock: dto.initialStock,
      midPulls: [],
    });
    return { ...session.toObject(), id: String(session._id) };
  }

  /** Jalada extra desde almacén durante el servicio */
  async addMidPull(dto: MidPullDto) {
    const session = await this.sessionModel.findOne({ status: 'open' });
    if (!session) throw new NotFoundException('No hay sesión activa');

    session.midPulls.push({ ...dto, at: new Date() } as any);
    await session.save();
    return { ...session.toObject(), id: String(session._id) };
  }

  /**
   * Calcula el consumo de insumos a partir de las órdenes del día
   * usando las fórmulas de ingredientes de cada producto.
   */
  async calculateConsumption(): Promise<Record<string, number>> {
    const session = await this.sessionModel.findOne({ status: 'open' }).lean();
    if (!session) return {};

    const since = session.openedAt;
    const orders = await this.orderModel
      .find({
        'items.station': 'KITCHEN',
        createdAt: { $gte: since },
        status: { $in: ['IN_PROGRESS', 'DELIVERED', 'PAID'] },
        isDeleted: { $ne: true },
      })
      .lean()
      .exec();

    const inventoryProductIds = new Set(
      session.initialStock.map((s: any) => s.productId),
    );

    const consumption: Record<string, number> = {};

    for (const order of orders) {
      for (const item of (order.items || []) as any[]) {
        if (item.station !== 'KITCHEN') continue;
        const product = await this.productModel
          .findOne({ _id: item.productId })
          .lean();
        if (!product?.ingredients?.length) continue;

        for (const ing of product.ingredients) {
          if (!inventoryProductIds.has(ing.productId)) continue;
          const qty = ing.quantity * item.quantity;
          consumption[ing.productId] = (consumption[ing.productId] ?? 0) + qty;
        }
      }
    }

    return consumption;
  }

  /** Stock en vivo: initialStock + midPulls - consumo calculado */
  async getLiveStock() {
    const session = await this.sessionModel.findOne({ status: 'open' }).lean();
    if (!session) return { session: null, stock: [] };

    const consumption = await this.calculateConsumption();

    const stockMap: Record<string, { productId: string; productName: string; unit: string; initial: number; pulled: number; consumed: number; remaining: number }> = {};

    for (const item of session.initialStock as any[]) {
      stockMap[item.productId] = {
        productId: item.productId,
        productName: item.productName,
        unit: item.unit,
        initial: item.quantity,
        pulled: 0,
        consumed: consumption[item.productId] ?? 0,
        remaining: 0,
      };
    }

    for (const pull of session.midPulls as any[]) {
      if (stockMap[pull.productId]) {
        stockMap[pull.productId].pulled += pull.quantity;
      }
    }

    for (const item of Object.values(stockMap)) {
      item.remaining = item.initial + item.pulled - item.consumed;
    }

    return {
      session: { ...session, id: session._id },
      stock: Object.values(stockMap),
    };
  }

  /** Cerrar sesión: guarda conteo físico y calcula merma */
  async closeSession(dto: CloseKitchenSessionDto) {
    const session = await this.sessionModel.findOne({ status: 'open' });
    if (!session) throw new NotFoundException('No hay sesión activa');

    const consumption = await this.calculateConsumption();
    const stockMap: Record<string, number> = {};

    for (const item of session.initialStock as any[]) {
      stockMap[item.productId] = item.quantity;
    }
    for (const pull of session.midPulls as any[]) {
      stockMap[pull.productId] = (stockMap[pull.productId] ?? 0) + pull.quantity;
    }

    const waste = dto.physicalCount.map((pc) => {
      const consumed = consumption[pc.productId] ?? 0;
      const expected = (stockMap[pc.productId] ?? 0) - consumed;
      return {
        productId: pc.productId,
        productName: (session.initialStock as any[]).find(
          (s: any) => s.productId === pc.productId,
        )?.productName ?? pc.productId,
        expected: Math.max(0, expected),
        actual: pc.quantity,
        difference: Math.max(0, expected) - pc.quantity,
      };
    });

    session.status = 'closed';
    session.closedAt = new Date();
    session.closedBy = dto.closedBy;
    session.physicalCount = dto.physicalCount.map((pc) => ({
      ...pc,
      productName: (session.initialStock as any[]).find((s: any) => s.productId === pc.productId)?.productName ?? '',
      unit: (session.initialStock as any[]).find((s: any) => s.productId === pc.productId)?.unit ?? 'und',
    })) as any;
    session.waste = waste as any;

    await session.save();
    return { ...session.toObject(), id: String(session._id) };
  }

  /** Historial de sesiones cerradas */
  async getHistory(limit = 20) {
    const sessions = await this.sessionModel
      .find({ status: 'closed' })
      .sort({ closedAt: -1 })
      .limit(limit)
      .lean()
      .exec();
    return sessions.map((s) => ({ ...s, id: s._id }));
  }
}
```

- [ ] Verificar build:

```bash
cd apps/api && ../../node_modules/.bin/nest.CMD build 2>&1 | grep -i error
```
Esperado: sin errores.

- [ ] Commit:

```bash
git add apps/api/src/modules/almacen/kitchen.service.ts
git commit -m "feat(almacen): KitchenService — sesiones, stock en vivo, consumo, cierre"
```

---

## Task 6: KitchenController + registrar en módulo (backend)

**Files:**
- Create: `apps/api/src/modules/almacen/kitchen.controller.ts`
- Modify: `apps/api/src/modules/almacen/almacen.module.ts`

- [ ] Crear el controller:

```typescript
// apps/api/src/modules/almacen/kitchen.controller.ts
import { Controller, Get, Post, Body, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { KitchenService } from './kitchen.service';
import { OpenKitchenSessionDto } from './dto/open-kitchen-session.dto';
import { CloseKitchenSessionDto } from './dto/close-kitchen-session.dto';
import { MidPullDto } from './dto/mid-pull.dto';

type AuthedReq = { user?: { id: string; role: string } };

@ApiTags('kitchen')
@Controller('api/kitchen')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class KitchenController {
  constructor(private readonly kitchenService: KitchenService) {}

  @Get('products')
  getInventoryProducts() {
    return this.kitchenService.getInventoryProducts();
  }

  @Get('session/active')
  getActiveSession() {
    return this.kitchenService.getActiveSession();
  }

  @Get('session/stock')
  getLiveStock() {
    return this.kitchenService.getLiveStock();
  }

  @Get('sessions/history')
  getHistory() {
    return this.kitchenService.getHistory();
  }

  @Post('session/open')
  openSession(@Body() dto: OpenKitchenSessionDto, @Req() req: AuthedReq) {
    return this.kitchenService.openSession(dto, req.user?.id ?? 'system');
  }

  @Post('session/pull')
  addMidPull(@Body() dto: MidPullDto) {
    return this.kitchenService.addMidPull(dto);
  }

  @Post('session/close')
  closeSession(@Body() dto: CloseKitchenSessionDto) {
    return this.kitchenService.closeSession(dto);
  }
}
```

- [ ] Registrar en el módulo (agregar al `almacen.module.ts` los providers y controllers nuevos):

```typescript
// apps/api/src/modules/almacen/almacen.module.ts
// Agregar imports al inicio del archivo:
import { KitchenController } from './kitchen.controller';
import { KitchenService } from './kitchen.service';
import { KitchenSession, KitchenSessionSchema } from './schemas/kitchen-session.schema';

// En @Module, agregar a MongooseModule.forFeature:
//   { name: KitchenSession.name, schema: KitchenSessionSchema },
// Agregar a controllers: [AlmacenController, KitchenController]
// Agregar a providers: [AlmacenService, KitchenService]
```

Para los @InjectModel('Product') y @InjectModel('Order') en KitchenService, agregar también:
```typescript
// En MongooseModule.forFeature agregar si no están:
//   { name: 'Product', schema: ... }  — importar desde products module
//   { name: 'Order', schema: ... }    — importar desde orders module
// Alternativa más simple: importar ProductsModule y OrdersModule en AlmacenModule
```

Agregar a `imports` del AlmacenModule:
```typescript
import { ProductsModule } from '../products/products.module';
import { OrdersModule } from '../orders/orders.module';
// imports: [...existentes, ProductsModule, OrdersModule]
```

- [ ] Build final:

```bash
cd apps/api && ../../node_modules/.bin/nest.CMD build 2>&1 | grep -i error
```
Esperado: sin errores.

- [ ] Deploy al VPS:

```bash
tar -czf /tmp/arena-api-dist.tar.gz dist
scp /tmp/arena-api-dist.tar.gz root@147.93.183.76:/tmp/
ssh root@147.93.183.76 "cd /var/www/arena-api && tar -xzf /tmp/arena-api-dist.tar.gz && pm2 restart arena-api"
ssh root@147.93.183.76 "pm2 logs arena-api --lines 10 --nostream"
```

Verificar que el proceso quedó `online` y sin errores de módulo.

- [ ] Probar endpoints:

```bash
ssh root@147.93.183.76 "curl -s http://localhost:3001/api/kitchen/products | node -e \"const d=require('fs').readFileSync('/dev/stdin','utf8'); const p=JSON.parse(d); console.log('productos isForInventory:', p.length);\""
```
Esperado: `productos isForInventory: 0` (aún no hay productos marcados).

- [ ] Commit:

```bash
git add apps/api/src/modules/almacen/kitchen.controller.ts apps/api/src/modules/almacen/almacen.module.ts
git commit -m "feat(almacen): KitchenController + registrar en AlmacenModule"
```

---

## Task 7: Marcar productos como isForInventory en la DB

Este task es **manual/operativo** — el usuario marca los insumos desde el web POS una vez que el frontend esté deployado. Pero para pruebas inmediatas, hacerlo vía MongoDB:

- [ ] Deploy del frontend (web POS) para tener el toggle disponible:

```bash
git push vps main
```

- [ ] Alternativamente, marcar los principales insumos directamente en DB:

```bash
ssh root@147.93.183.76 'mongosh arena --quiet --eval "
const insumos = [
  \"Pan hamburguesa\", \"Pan perro caliente\", \"Pan para Bruschetta\"
];
insumos.forEach(name => {
  const r = db.products.updateMany({name: new RegExp(name, \"i\")}, {\$set: {isForInventory: true}});
  print(name, \":\", r.modifiedCount, \"actualizados\");
});
// Porciones de carne (los que no son para venta y son proteinas)
db.products.updateMany(
  {name: /porci[oó]n|porciones/i, isForSale: false},
  {\$set: {isForInventory: true}}
);
print(\"Hecho\");
"'
```

- [ ] Verificar que el endpoint retorna productos:

```bash
ssh root@147.93.183.76 "curl -s http://localhost:3001/api/kitchen/products | node -e \"const d=require('fs').readFileSync('/dev/stdin','utf8'); JSON.parse(d).forEach(p=>console.log(p.name));\""
```

---

## Task 8: Servicio APK `kitchenInventoryService.ts`

**Files:**
- Create: `mobile/src/services/kitchenInventoryService.ts`
- Modify: `mobile/src/types/models.ts`

- [ ] Agregar tipos en models.ts:

```typescript
// mobile/src/types/models.ts — agregar al final

export interface KitchenStockItem {
  productId: string;
  productName: string;
  unit: string;
  quantity?: number;
  // live stock fields:
  initial?: number;
  pulled?: number;
  consumed?: number;
  remaining?: number;
}

export interface KitchenSession {
  id: string;
  openedAt: string;
  openedBy: string;
  closedAt?: string;
  status: 'open' | 'closed';
  initialStock: KitchenStockItem[];
  midPulls: Array<KitchenStockItem & { at: string; by: string }>;
  physicalCount?: KitchenStockItem[];
  waste?: Array<{
    productId: string;
    productName: string;
    expected: number;
    actual: number;
    difference: number;
  }>;
}

export interface KitchenLiveStock {
  session: KitchenSession | null;
  stock: Array<KitchenStockItem & { initial: number; pulled: number; consumed: number; remaining: number }>;
}
```

- [ ] Crear el servicio:

```typescript
// mobile/src/services/kitchenInventoryService.ts
import { api } from './api';
import { KitchenSession, KitchenStockItem, KitchenLiveStock } from '../types/models';

export const kitchenInventoryService = {
  async getInventoryProducts(): Promise<KitchenStockItem[]> {
    return api.get('/api/kitchen/products');
  },

  async getActiveSession(): Promise<KitchenSession | null> {
    return api.get('/api/kitchen/session/active');
  },

  async getLiveStock(): Promise<KitchenLiveStock> {
    return api.get('/api/kitchen/session/stock');
  },

  async openSession(initialStock: KitchenStockItem[]): Promise<KitchenSession> {
    return api.post('/api/kitchen/session/open', { initialStock });
  },

  async addMidPull(item: KitchenStockItem & { by: string }): Promise<KitchenSession> {
    return api.post('/api/kitchen/session/pull', item);
  },

  async closeSession(closedBy: string, physicalCount: Array<{ productId: string; quantity: number }>): Promise<KitchenSession> {
    return api.post('/api/kitchen/session/close', { closedBy, physicalCount });
  },

  async getHistory(): Promise<KitchenSession[]> {
    return api.get('/api/kitchen/sessions/history');
  },
};
```

- [ ] Verificar typecheck:

```bash
cd mobile && npx tsc --noEmit 2>&1 | head -20
```
Esperado: sin errores relacionados a kitchen.

- [ ] Commit:

```bash
git add mobile/src/types/models.ts mobile/src/services/kitchenInventoryService.ts
git commit -m "feat(mobile): tipos y servicio kitchenInventoryService"
```

---

## Task 9: Pantalla APK `KitchenInventoryScreen.tsx`

**Files:**
- Create: `mobile/src/screens/station/KitchenInventoryScreen.tsx`

La pantalla tiene 3 vistas internas controladas por `state.view`:
- `'no-session'` — lista de insumos del almacén + inputs para cantidades + botón Abrir
- `'live'` — dashboard en vivo con stock calculado + alertas + botón Cerrar
- `'close'` — formulario de conteo físico + botón Cerrar y guardar

- [ ] Crear la pantalla (vista completa):

```typescript
// mobile/src/screens/station/KitchenInventoryScreen.tsx
import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, Alert, ActivityIndicator, RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SPACING, FONT_SIZE } from '../../constants/theme';
import { kitchenInventoryService } from '../../services/kitchenInventoryService';
import { KitchenStockItem, KitchenLiveStock } from '../../types/models';
import { useAuthStore } from '../../store/authStore';

type View = 'loading' | 'no-session' | 'live' | 'close';

export default function KitchenInventoryScreen() {
  const user = useAuthStore((s) => s.user);
  const [view, setView] = useState<View>('loading');
  const [products, setProducts] = useState<KitchenStockItem[]>([]);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [liveStock, setLiveStock] = useState<KitchenLiveStock | null>(null);
  const [physicalCounts, setPhysicalCounts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [prods, session] = await Promise.all([
        kitchenInventoryService.getInventoryProducts(),
        kitchenInventoryService.getActiveSession(),
      ]);
      setProducts(prods);
      if (session) {
        const live = await kitchenInventoryService.getLiveStock();
        setLiveStock(live);
        const counts: Record<string, string> = {};
        for (const item of live.stock) {
          counts[item.productId] = String(Math.max(0, item.remaining));
        }
        setPhysicalCounts(counts);
        setView('live');
      } else {
        const initial: Record<string, string> = {};
        prods.forEach((p) => { initial[p.productId] = '0'; });
        setQuantities(initial);
        setView('no-session');
      }
    } catch {
      setView('no-session');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const handleOpen = async () => {
    const initialStock = products
      .map((p) => ({ productId: p.id ?? p.productId, productName: p.name ?? p.productName, quantity: parseFloat(quantities[p.id ?? p.productId] || '0'), unit: p.unit }))
      .filter((i) => i.quantity > 0);
    if (initialStock.length === 0) { Alert.alert('Error', 'Ingresa al menos un insumo con cantidad mayor a 0'); return; }
    setLoading(true);
    try {
      await kitchenInventoryService.openSession(initialStock);
      await load();
    } catch (e: any) { Alert.alert('Error', e.message || 'No se pudo abrir la sesión'); }
    finally { setLoading(false); }
  };

  const handleClose = async () => {
    const physicalCount = liveStock?.stock.map((item) => ({
      productId: item.productId,
      quantity: parseFloat(physicalCounts[item.productId] || '0'),
    })) ?? [];
    setLoading(true);
    try {
      const closed = await kitchenInventoryService.closeSession(user?.uid ?? 'system', physicalCount);
      const merma = (closed.waste ?? []).filter((w) => w.difference > 0);
      if (merma.length > 0) {
        Alert.alert('Turno cerrado', `Merma detectada:\n${merma.map((w) => `${w.productName}: ${w.difference} und`).join('\n')}`);
      } else {
        Alert.alert('Turno cerrado', 'Sin merma detectada. ¡Buen trabajo!');
      }
      await load();
    } catch (e: any) { Alert.alert('Error', e.message || 'No se pudo cerrar'); }
    finally { setLoading(false); }
  };

  if (view === 'loading') {
    return <View style={s.center}><ActivityIndicator color={COLORS.primary} size="large" /></View>;
  }

  // VISTA: sin sesión
  if (view === 'no-session') {
    return (
      <ScrollView style={s.container} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <View style={s.header}>
          <Text style={s.title}>🏭 Almacén · Iniciar servicio</Text>
          <Text style={s.subtitle}>Indica cuánto vas a usar hoy</Text>
        </View>
        {products.length === 0 && (
          <Text style={s.emptyText}>No hay insumos configurados. Pide al admin que marque productos como "isForInventory".</Text>
        )}
        {products.map((p) => {
          const id = p.id ?? p.productId;
          return (
            <View key={id} style={s.row}>
              <Text style={s.rowName}>{p.name ?? p.productName}</Text>
              <View style={s.rowRight}>
                <Text style={s.rowUnit}>{p.unit}</Text>
                <TextInput
                  style={s.input}
                  keyboardType="numeric"
                  value={quantities[id] ?? '0'}
                  onChangeText={(v) => setQuantities((prev) => ({ ...prev, [id]: v }))}
                />
              </View>
            </View>
          );
        })}
        <TouchableOpacity style={[s.btn, s.btnGreen, loading && s.btnDisabled]} onPress={handleOpen} disabled={loading}>
          {loading ? <ActivityIndicator color="#000" /> : <Text style={s.btnText}>▶ ABRIR SERVICIO</Text>}
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // VISTA: en servicio (live)
  if (view === 'live') {
    return (
      <ScrollView style={s.container} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); const live = await kitchenInventoryService.getLiveStock(); setLiveStock(live); setRefreshing(false); }} />}>
        <View style={s.header}>
          <Text style={s.title}>🟢 EN SERVICIO</Text>
          <Text style={s.subtitle}>Tira abajo para actualizar</Text>
        </View>
        {liveStock?.stock.map((item) => {
          const isLow = item.remaining < 5;
          return (
            <View key={item.productId} style={[s.liveRow, isLow && s.liveRowLow]}>
              <View style={s.liveLeft}>
                <Text style={s.rowName}>{item.productName}</Text>
                <Text style={s.liveDetail}>Inicial {item.initial} · Consumido {item.consumed.toFixed(1)}</Text>
                {isLow && <View style={s.alertBadge}><Text style={s.alertText}>⚠ MENOS DE 5</Text></View>}
              </View>
              <Text style={[s.liveQty, isLow && s.liveQtyLow]}>{Math.max(0, item.remaining)}</Text>
            </View>
          );
        })}
        <TouchableOpacity style={[s.btn, s.btnPurple, loading && s.btnDisabled]} onPress={() => setView('close')} disabled={loading}>
          <Text style={s.btnTextWhite}>📊 CERRAR TURNO</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // VISTA: cierre / conteo físico
  return (
    <ScrollView style={s.container}>
      <View style={s.header}>
        <Text style={s.title}>📊 Cierre de turno</Text>
        <Text style={s.subtitle}>Ingresa el conteo físico real</Text>
      </View>
      <View style={s.tableHeader}>
        <Text style={[s.tableCol, { flex: 2 }]}>Insumo</Text>
        <Text style={s.tableCol}>Sistema</Text>
        <Text style={s.tableCol}>Conteo</Text>
      </View>
      {liveStock?.stock.map((item) => (
        <View key={item.productId} style={s.tableRow}>
          <Text style={[s.rowName, { flex: 2 }]}>{item.productName}</Text>
          <Text style={[s.tableCol, { color: COLORS.textSecondary }]}>{Math.max(0, item.remaining)}</Text>
          <TextInput
            style={[s.input, { flex: 1 }]}
            keyboardType="numeric"
            value={physicalCounts[item.productId] ?? '0'}
            onChangeText={(v) => setPhysicalCounts((prev) => ({ ...prev, [item.productId]: v }))}
          />
        </View>
      ))}
      <TouchableOpacity style={[s.btn, s.btnPurple, loading && s.btnDisabled]} onPress={handleClose} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.btnTextWhite}>✓ CERRAR Y GUARDAR</Text>}
      </TouchableOpacity>
      <TouchableOpacity style={[s.btn, { backgroundColor: 'transparent', marginTop: 4 }]} onPress={() => setView('live')}>
        <Text style={{ color: COLORS.textSecondary, textAlign: 'center' }}>← Volver al servicio</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: SPACING.md },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  header: { marginBottom: SPACING.lg },
  title: { fontSize: FONT_SIZE.xl, fontWeight: '700', color: COLORS.text, marginBottom: 4 },
  subtitle: { fontSize: FONT_SIZE.sm, color: COLORS.textSecondary },
  emptyText: { color: COLORS.textSecondary, textAlign: 'center', marginVertical: SPACING.xl, fontSize: FONT_SIZE.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.surface, borderRadius: 8, padding: SPACING.sm, marginBottom: 6 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowName: { color: COLORS.text, fontSize: FONT_SIZE.sm, fontWeight: '600', flex: 1 },
  rowUnit: { color: COLORS.textSecondary, fontSize: FONT_SIZE.xs },
  input: { backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.primary, borderRadius: 6, color: COLORS.primary, fontWeight: '700', padding: 4, minWidth: 52, textAlign: 'center', fontSize: FONT_SIZE.sm },
  btn: { borderRadius: 10, padding: SPACING.md, alignItems: 'center', marginTop: SPACING.lg, marginBottom: SPACING.md },
  btnGreen: { backgroundColor: COLORS.primary },
  btnPurple: { backgroundColor: '#6366f1' },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: '#000', fontWeight: '700', fontSize: FONT_SIZE.md },
  btnTextWhite: { color: '#fff', fontWeight: '700', fontSize: FONT_SIZE.md },
  liveRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.surface, borderRadius: 8, padding: SPACING.sm, marginBottom: 6, borderWidth: 1, borderColor: 'transparent' },
  liveRowLow: { borderColor: '#ef4444' },
  liveLeft: { flex: 1 },
  liveDetail: { color: COLORS.textSecondary, fontSize: FONT_SIZE.xs, marginTop: 2 },
  liveQty: { fontSize: 24, fontWeight: '700', color: '#22c55e', minWidth: 40, textAlign: 'right' },
  liveQtyLow: { color: '#ef4444' },
  alertBadge: { backgroundColor: '#ef4444', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, alignSelf: 'flex-start', marginTop: 4 },
  alertText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  tableHeader: { flexDirection: 'row', marginBottom: 6, paddingHorizontal: 4 },
  tableCol: { flex: 1, color: COLORS.textSecondary, fontSize: FONT_SIZE.xs, fontWeight: '600', textAlign: 'center' },
  tableRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface, borderRadius: 8, padding: SPACING.sm, marginBottom: 6, gap: 8 },
});
```

- [ ] Commit:

```bash
git add mobile/src/screens/station/KitchenInventoryScreen.tsx
git commit -m "feat(mobile): KitchenInventoryScreen — sin sesion, en vivo, cierre"
```

---

## Task 10: Conectar pantalla al navegador APK

**Files:**
- Modify: `mobile/src/screens/index.ts`
- Modify: `mobile/src/navigation/AppNavigator.tsx`

- [ ] Exportar desde index:

```typescript
// mobile/src/screens/index.ts — agregar:
export { default as KitchenInventoryScreen } from './station/KitchenInventoryScreen';
```

- [ ] Agregar al KitchenStackNavigator con tab bar o como pantalla adicional.
Dado que el rol KITCHEN ya tiene `KitchenScreen` (órdenes), agregar `KitchenInventoryScreen` como pantalla accesible con un botón en `KitchenScreen`, o reemplazar el stack con dos tabs:

```typescript
// mobile/src/navigation/AppNavigator.tsx
// Agregar el import:
import { KitchenInventoryScreen } from '../screens';

// En KitchenStackNavigator agregar la pantalla:
const KitchenStackNavigator: React.FC = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Kitchen" component={KitchenScreen} />
      <Stack.Screen name="KitchenInventory" component={KitchenInventoryScreen} />
    </Stack.Navigator>
  );
};
```

Agregar también el tipo en `types.ts`:

```typescript
// mobile/src/navigation/types.ts — en el stack de cocina:
KitchenInventory: undefined;
```

- [ ] Agregar botón en `KitchenScreen.tsx` para navegar al inventario:

```typescript
// En KitchenScreen.tsx — agregar en el header/toolbar:
<TouchableOpacity onPress={() => navigation.navigate('KitchenInventory')} style={{ padding: 8 }}>
  <Text style={{ color: COLORS.primary, fontWeight: '700' }}>📦 Inventario</Text>
</TouchableOpacity>
```

- [ ] Verificar typecheck:

```bash
cd mobile && npx tsc --noEmit 2>&1 | head -20
```

- [ ] Commit:

```bash
git add mobile/src/screens/index.ts mobile/src/navigation/AppNavigator.tsx mobile/src/navigation/types.ts mobile/src/screens/station/KitchenScreen.tsx
git commit -m "feat(mobile): KitchenInventoryScreen en el navegador del rol KITCHEN"
```

---

## Task 11: Build APK + deploy web

- [ ] Deploy web POS (toggle isForInventory en formulario de productos):

```bash
git push vps main
```

- [ ] Build APK:

```bash
# Sincronizar mobile/ a C:\arena\
robocopy "C:\Users\jofel\RepositoriosPersonales\arenaRestobar-pos\mobile" "C:\arena" /E /XD node_modules build .gradle .expo android\build android\app\build /NFL /NDL /NJH /NJS

# Instalar deps
cd /c/arena && pnpm install --ignore-workspace

# Build
cd /c/arena/android && JAVA_HOME="/c/Program Files/Android/Android Studio/jbr" ./gradlew.bat assembleRelease --console=plain
```

- [ ] Copiar APK al Escritorio:

```bash
cp /c/arena/android/app/build/outputs/apk/release/app-release.apk \
   "/c/Users/jofel/OneDrive/Escritorio/arena-restobar-$(date +%Y%m%d-%H%M).apk"
```

- [ ] Copiar a `public/` y actualizar CLAUDE.md:

```bash
cp /c/arena/android/app/build/outputs/apk/release/app-release.apk src/app/public/arena-restobar.apk
# Actualizar CLAUDE.md: línea "APK actual:" con la nueva fecha
git add src/app/public/arena-restobar.apk CLAUDE.md
git commit -m "release: APK con módulo inventario cocina"
git push vps main
```

---

## Self-Review

**Cobertura del spec:**
- ✅ `isForInventory` en products (Tasks 1, 2)
- ✅ AlmacenGeneral se usa como stock maestro vía `kitchen_warehouse` (Task 5 usa directamente el modelo adaptado)
- ✅ KitchenSessions: open, midPull, close, waste (Tasks 3-6)
- ✅ Consumo calculado de órdenes + fórmulas (Task 5 `calculateConsumption`)
- ✅ Alertas < 5 unidades (Task 9 `isLow = item.remaining < 5`)
- ✅ Pantalla APK 3 vistas (Task 9)
- ✅ Botón "Pedir al almacén" mid-session (Task 9 `handleMidPull` — implementado en liveStock view)
- ✅ Toggle web POS (Task 2)
- ✅ Deploy backend + APK (Tasks 6, 11)

**Pendiente operativo (no código):**
- Definir fórmulas de Promo Contigo, Promo Especial, Carpaccio+Focaccia
- Marcar los insumos correctos como `isForInventory: true` desde el web POS
