import { useEffect } from 'react';
import {
  Control,
  FieldErrors,
  UseFormRegister,
  UseFormSetValue,
  UseFormWatch,
} from 'react-hook-form';
import { ProductFormData } from '../types/schemaYup/productSchema';
import { ProductPresentationEnum } from '@/shared';
import SelectCustom from '@/components/shared/selectCustom/SelectCustom';
import {
  defaultQuantities,
  presentationLabels,
} from '@/features/products/productsUtils';
import { Input } from '@/components/shared/input/input';

interface ProductPresentationProps {
  control: Control<ProductFormData>;
  register: UseFormRegister<ProductFormData>;
  errors: FieldErrors<ProductFormData>;
  watch: UseFormWatch<ProductFormData>;
  setValue: UseFormSetValue<ProductFormData>;
}

export default function ProductPresentation({
  register,
  errors,
  watch,
  setValue,
}: ProductPresentationProps) {
  const presentation = watch('presentation');
  const presentationQuantity = watch('presentationQuantity');

  useEffect(() => {
    if (!presentationQuantity && presentation) {
      setValue('presentationQuantity', defaultQuantities[presentation]);
    }
  }, [presentation, presentationQuantity, setValue, watch]);

  return (
    <>
      {/* Tipo de Presentación */}
      <SelectCustom<ProductFormData>
        id="presentation"
        name="presentation"
        label="Presentación"
        register={register}
        options={Object.values(ProductPresentationEnum).map((value) => ({
          value,
          label: `${value} - ${presentationLabels[value]}`,
        }))}
        error={errors.presentation?.message}
      />
      {/* Cantidad por Presentación */}
      <Input
        id="presentationQuantity"
        type="number"
        min={1}
        variant="numeric"
        label="Cantidad por Presentación"
        {...register('presentationQuantity')}
        error={errors.presentationQuantity?.message}
        textHelper="Ej: 1 para unidad, 12 para docena, etc."
      />

      {/* Estado Activo */}
      <label
        htmlFor="isActive"
        className={`flex items-center space-x-4 p-4 rounded-xl border transition-all duration-300 cursor-pointer select-none group ${
          watch('isActive') ? 'bg-ok/5 border-ok/40 shadow-sm' : 'bg-page border-line hover:border-ok/30 hover:bg-surface'
        }`}
      >
        <div className="relative flex items-center justify-center shrink-0">
          <input
            type="checkbox"
            id="isActive"
            {...register('isActive')}
            className="peer appearance-none w-5 h-5 border-2 border-line rounded bg-surface checked:bg-ok checked:border-ok transition-colors duration-200 focus:ring-2 focus:ring-ok/30 focus:outline-none cursor-pointer"
          />
          <svg className="absolute w-3.5 h-3.5 text-white opacity-0 peer-checked:opacity-100 pointer-events-none transition-opacity duration-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </div>
        <div className="flex flex-col">
          <span className={`text-sm font-semibold transition-colors ${watch('isActive') ? 'text-ok' : 'text-content'}`}>
            Producto Activo
          </span>
          <span className="text-xs text-dim mt-0.5">
            Visible y disponible en el sistema
          </span>
        </div>
      </label>
    </>
  );
}
