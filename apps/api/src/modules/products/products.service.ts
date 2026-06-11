import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Product, ProductDocument } from './schemas/product.schema';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
  ) {}

  async findAll(filters?: {
    active?: boolean;
    categoryId?: string;
    supplierId?: string;
  }) {
    const query: Record<string, unknown> = {};

    if (filters?.active === true) {
      query.isActive = true;
    }

    if (filters?.categoryId) {
      query.categoryId = filters.categoryId;
    }

    if (filters?.supplierId) {
      query.supplierIds = { $in: [filters.supplierId] };
    }

    const products = await this.productModel.find(query).lean().exec();
    return products.map((product) => ({ ...product, id: product._id }));
  }

  async findById(id: string) {
    const product = await this.productModel.findOne({ _id: id }).lean().exec();
    if (!product) {
      throw new NotFoundException(`Producto con id ${id} no encontrado`);
    }
    return { ...product, id: product._id };
  }

  async create(createProductDto: CreateProductDto) {
    const product = new this.productModel(createProductDto);
    const saved = await product.save();
    const obj = saved.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async update(id: string, updateProductDto: UpdateProductDto) {
    const product = await this.productModel
      .findOneAndUpdate({ _id: id }, updateProductDto, { new: true })
      .lean()
      .exec();

    if (!product) {
      throw new NotFoundException(`Producto con id ${id} no encontrado`);
    }

    return { ...product, id: product._id };
  }

  async softDelete(id: string) {
    const product = await this.productModel
      .findOneAndUpdate({ _id: id }, { isActive: false }, { new: true })
      .lean()
      .exec();

    if (!product) {
      throw new NotFoundException(`Producto con id ${id} no encontrado`);
    }

    return { ...product, id: product._id };
  }

  /**
   * Incrementa `delta` unidades del stock de un producto (recepción de mercancía).
   */
  async incrementStock(productId: string, delta: number): Promise<number> {
    if (delta <= 0) return 0;
    const result = await this.productModel.findOneAndUpdate(
      { _id: productId },
      { $inc: { stock: delta } },
      { new: true },
    ).lean().exec();
    return (result as any)?.stock ?? 0;
  }

  /**
   * Descuenta `delta` unidades del stock de un producto.
   * Usa pipeline de aggregation para garantizar que stock no baje de 0.
   * Retorna el stock resultante.
   */
  async decrementStock(productId: string, delta: number): Promise<number> {
    if (delta <= 0) return 0;
    const result = await this.productModel.findOneAndUpdate(
      { _id: productId },
      // Pipeline: $max garantiza que stock no quede negativo
      [{ $set: { stock: { $max: [0, { $subtract: ['$stock', delta] }] } } }],
      { new: true },
    ).lean().exec();
    return (result as any)?.stock ?? 0;
  }

  /**
   * Descuenta el stock de todos los productos en un array de items de orden.
   * - Producto BASE con isForInventory=true → descuenta stock directo
   * - Producto COMPUESTO con ingredients[] → descuenta stock de cada ingrediente
   */
  async decrementStockForItems(
    items: Array<{ productId?: string; quantity: number }>,
  ): Promise<void> {
    for (const item of items) {
      if (!item.productId || item.quantity <= 0) continue;

      const product = await this.productModel
        .findOne({ _id: item.productId })
        .lean()
        .exec();
      if (!product) continue;

      if ((product as any).type === 'COMPUESTO' && (product as any).ingredients?.length > 0) {
        // Compuesto: descontar ingredientes proporcionalmente
        for (const ing of (product as any).ingredients as Array<{ productId: string; quantity: number; wastePercentage?: number }>) {
          const waste = ing.wastePercentage ?? 0;
          const totalUsed = ing.quantity * item.quantity * (1 + waste / 100);
          await this.decrementStock(ing.productId, totalUsed);
        }
      } else if ((product as any).isForInventory === true) {
        // Base inventariable: descontar unidades directas
        await this.decrementStock(item.productId, item.quantity);
      }
    }
  }
}
