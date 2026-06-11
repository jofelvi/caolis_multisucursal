import { FieldErrors, UseFormRegister, UseFormWatch } from 'react-hook-form';
import { ProductFormData } from '@/features/types/schemaYup/productSchema';
import { ProductTypeEnum } from '@/shared';

interface ProductTypeSelectorProps {
  register: UseFormRegister<ProductFormData>;
  errors: FieldErrors<ProductFormData>;
  watch: UseFormWatch<ProductFormData>;
}

export default function ProductTypeSelector({
  register,
  errors,
  watch,
}: ProductTypeSelectorProps) {
  const selectedType = watch('type');

  return (
    <div>
      <label htmlFor="type" className="block text-sm font-medium text-dim">
        Tipo de Producto *
      </label>
      <select
        id="type"
        {...register('type')}
        className={`mt-1 block w-full border ${
          errors.type ? 'border-danger' : 'border-line'
        } rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand focus:border-brand`}
      >
        <option value="">Selecciona un tipo</option>
        <option value={ProductTypeEnum.BASE}>Producto Base</option>
        <option value={ProductTypeEnum.MIXED}>Producto Mixto</option>
      </select>
      {errors.type && (
        <p className="mt-1 text-sm text-danger">{errors.type.message}</p>
      )}

      {/* Ayuda contextual */}
      <div className="mt-2 text-xs text-dim">
        {selectedType === ProductTypeEnum.BASE && (
          <p>• Producto Base: Producto individual con su propio stock</p>
        )}
        {selectedType === ProductTypeEnum.MIXED && (
          <p>
            • Producto Mixto: Compuesto por otros productos (ej: hamburguesa con
            ingredientes)
          </p>
        )}
      </div>
    </div>
  );
}
