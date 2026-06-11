import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  CurrencyEnum,
  ProductTypeEnum,
  ProductStationEnum,
} from '@arena/types';

export type ProductDocument = HydratedDocument<Product>;

interface Ingredient {
  productId: string;
  quantity: number;
  unit: string;
  wastePercentage: number;
}

@Schema({ timestamps: true, collection: 'products' })
export class Product {
  @Prop({ type: String, default: () => new Types.ObjectId().toString() })
  _id: string;

  @Prop({ required: true, index: true, default: 'arena' })
  storeId: string;

  @Prop({ required: true })
  name: string;

  @Prop()
  description?: string;

  @Prop({ required: true })
  price: number;

  @Prop({
    enum: Object.values(CurrencyEnum),
    default: CurrencyEnum.USD,
  })
  currency: string;

  @Prop({
    enum: Object.values(ProductTypeEnum),
    default: ProductTypeEnum.BASE,
  })
  type: string;

  @Prop({
    enum: Object.values(ProductStationEnum),
  })
  station?: string;

  @Prop({ required: true })
  categoryId: string;

  @Prop({ type: [String], default: [] })
  supplierIds?: string[];

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: true })
  isForSale: boolean;

  @Prop({ default: false })
  isForInventory?: boolean;

  @Prop()
  cost?: number;

  @Prop()
  sku?: string;

  @Prop()
  barcode?: string;

  @Prop({ default: 0 })
  stock: number;

  @Prop()
  minStock?: number;

  @Prop()
  presentation?: string;

  @Prop()
  presentationQuantity?: number;

  @Prop()
  imageUrl?: string;

  @Prop({ type: [Object], default: [] })
  ingredients?: Ingredient[];

  @Prop()
  nivel?: number;
}

export const ProductSchema = SchemaFactory.createForClass(Product);
