import { CurrencyEnum, ProductTypeEnum } from '@/shared';
import { FieldErrors, UseFormRegister, UseFormWatch } from 'react-hook-form';
import { ProductFormData } from '@/features/types/schemaYup/productSchema';
import { Input } from '@/components/shared/input/input';
import { FaInfoCircle } from 'react-icons/fa';
import { DollarSign } from 'lucide-react';
import SelectCustom from '@/components/shared/selectCustom/SelectCustom';
import { enumToSelectOptions } from '@/shared/utils/enumToSelectOptions';

interface ProductPricingProps {
  register: UseFormRegister<ProductFormData>;
  errors: FieldErrors<ProductFormData>;
  watch: UseFormWatch<ProductFormData>;
}

export default function ProductPricing({
  register,
  errors,
  watch,
}: ProductPricingProps) {
  const type = watch('type');

  return (
    <>
      {/* Moneda */}
      <SelectCustom<ProductFormData>
        id="currency"
        name="currency"
        label="Moneda *"
        register={register}
        options={enumToSelectOptions(CurrencyEnum)}
        error={errors.currency?.message}
      />

      {/* Precio de Venta */}
      <Input
        label="Precio de Venta *"
        id="price"
        type="number"
        min={0.01}
        step={0.01}
        variant="numeric"
        icon={DollarSign}
        {...register('price')}
        error={errors.price?.message}
        placeholder="0.00"
        textHelper="Precio al que se vende al cliente"
      />

      {/* Costo / Precio de Compra */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <label className="block text-sm font-semibold text-dim">
            {type === ProductTypeEnum.MIXED ? 'Costo de Elaboración' : 'Precio de Compra'}
          </label>
          {type === ProductTypeEnum.MIXED && (
            <span className="inline-flex items-center px-2 py-1 rounded-md bg-ok/15 text-ok text-xs font-medium border border-ok/20">
              Calculado automaticamente
            </span>
          )}
        </div>
        <Input
          id="cost"
          type="number"
          min={0}
          step={0.01}
          variant="numeric"
          icon={DollarSign}
          {...register('cost')}
          error={errors.cost?.message}
          disabled={type === ProductTypeEnum.MIXED}
          placeholder="0.00"
          textHelper={
            type === ProductTypeEnum.MIXED
              ? undefined
              : 'Precio al que se compra al proveedor'
          }
        />
        {type === ProductTypeEnum.MIXED && (
          <div className="flex items-start gap-2 p-3 bg-gradient-to-r from-page to-elevated rounded-xl border border-brand/20">
            <FaInfoCircle
              className="text-brand mt-0.5 flex-shrink-0"
              size={14}
            />
            <p className="text-sm text-dim font-medium">
              Se calcula automaticamente basado en los ingredientes + merma
            </p>
          </div>
        )}
      </div>
    </>
  );
}
