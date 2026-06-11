// features/purchase-orders/PurchaseOrderForm.tsx
'use client';

import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { ImagePlus, X, ExternalLink, FileText } from 'lucide-react';
import { PurchaseOrder } from '@/modelTypes/purchaseOrder';
import { Supplier } from '@/modelTypes/supplier';
import { Product } from '@/modelTypes/product';
import {
  PurchaseOrderFormValues,
  PurchaseOrderItemFormValues,
  purchaseOrderSchema,
} from '@/shared/schemas/purchaseOrderSchema';
import { CurrencyEnum, PurchaseOrderStatusEnum } from '@/shared';
import { PRIVATE_ROUTES } from '@/shared';
import { useProducts } from '@/hooks/useProducts';
import { useSuppliers } from '@/hooks/useSuppliers';
import { useCreatePurchaseOrder, useUpdatePurchaseOrder } from '@/hooks/usePurchaseOrders';
import { Button } from '@/components/shared/button/Button';
import { useToast } from '@/components/hooks/useToast';
import { useUserStore } from '@/shared/store/useUserStore';
import { uploadFile } from '@/services/firebase/uploadImage';

interface PurchaseOrderFormProps {
  initialData?: PurchaseOrder | null;
  isNew?: boolean;
}

export default function PurchaseOrderForm({
  initialData = null,
  isNew = false,
}: PurchaseOrderFormProps) {
  const router = useRouter();
  const { user } = useUserStore();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<string | null>(null);
  const { data: suppliersData = [] } = useSuppliers();
  const { data: productsData = [] } = useProducts();
  const createPurchaseOrder = useCreatePurchaseOrder();
  const updatePurchaseOrder = useUpdatePurchaseOrder();

  // Estados para el adjunto de imagen
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(
    initialData?.imageUrl ?? null,
  );

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<PurchaseOrderFormValues>({
    resolver: yupResolver(purchaseOrderSchema),
    mode: 'onChange', // Validar en tiempo real
    defaultValues: {
      supplierId: '',
      items: [],
      totalAmount: 0,
      currency: CurrencyEnum.USD,
      status: PurchaseOrderStatusEnum.PENDING,
      expectedDeliveryDate: null,
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  });

  // Watch supplierId to keep selectedSupplier in sync
  const watchedSupplierId = watch('supplierId');

  // Sync selectedSupplier with form value
  useEffect(() => {
    setSelectedSupplier(watchedSupplierId || null);
  }, [watchedSupplierId]);

  // Cargar datos iniciales
  useEffect(() => {
    if (initialData) {
      const itemsWithNames = initialData.items.map((item) => {
        const product = productsData.find((p) => p.id === item.productId);
        return {
          ...item,
          productName: product?.name || item.productName || 'Producto no encontrado',
        };
      });

      // Reset the form with initial data
      reset({
        ...initialData,
        items: itemsWithNames,
        expectedDeliveryDate: initialData.expectedDeliveryDate
          ? new Date(initialData.expectedDeliveryDate)
          : null,
      });

      // Cargar imagen existente
      if (initialData.imageUrl) {
        setImagePreview(initialData.imageUrl);
      }
    }
  }, [initialData, reset, productsData]);

  // Calcular total cuando cambian los items
  useEffect(() => {
    const subscription = watch((value, { name }) => {
      if (name?.startsWith('items') || name === 'supplierId') {
        const items = value.items || [];
        const total = items.reduce(
          (sum, item) => sum + (item?.subtotal || 0),
          0,
        );
        setValue('totalAmount', total);
      }
    });
    return () => subscription.unsubscribe();
  }, [watch, setValue]);

  const handleAddItem = () => {
    if (!selectedSupplier) {
      toast.warning({
        title: 'Selecciona un Proveedor',
        description:
          'Primero debes seleccionar un proveedor antes de agregar productos.',
      });
      return;
    }

    append({
      productId: '',
      quantity: 1,
      unitCost: 0,
      subtotal: 0,
    } as PurchaseOrderItemFormValues);

    toast.success({
      title: 'Producto Agregado',
      description: 'Se ha agregado un nuevo producto a la orden.',
    });
  };

  const handleRemoveItem = (index: number) => {
    remove(index);
    toast.info({
      title: 'Producto Eliminado',
      description: 'El producto ha sido eliminado de la orden.',
    });
  };

  const handleItemChange = (
    index: number,
    field: keyof PurchaseOrderItemFormValues,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    value: any,
  ) => {
    const items = watch('items');
    const newItems = [...items];

    if (field === 'quantity' || field === 'unitCost') {
      const quantity = field === 'quantity' ? value : newItems[index].quantity;
      const unitCost = field === 'unitCost' ? value : newItems[index].unitCost;
      newItems[index] = {
        ...newItems[index],
        [field]: value,
        subtotal: quantity * unitCost,
      };
    } else {
      newItems[index] = {
        ...newItems[index],
        [field]: value,
      };
    }

    setValue('items', newItems);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error({
        title: 'Archivo demasiado grande',
        description: 'El archivo no debe superar 5 MB.',
      });
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    setImagePreview(null);
  };

  const isImagePreviewable = (file: File | null, url: string): boolean => {
    if (file) return file.type.startsWith('image/');
    return /\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(url);
  };

  const toast = useToast();

  // Función para determinar si el formulario puede ser enviado
  const canSubmit = () => {
    const hasErrors = Object.keys(errors).length > 0;
    const hasItems = watch('items')?.length > 0;
    const hasSupplier = watch('supplierId');

    return !hasErrors && hasItems && hasSupplier && !isSubmitting;
  };

  const onSubmit = async (data: PurchaseOrderFormValues) => {
    setIsSubmitting(true);

    // Validaciones adicionales antes de enviar
    if (!data.items || data.items.length === 0) {
      toast.error({
        title: 'Error de Validación',
        description: 'Debe agregar al menos un producto a la orden.',
      });
      setIsSubmitting(false);
      return;
    }

    // Verificar que todos los productos tengan datos válidos
    const invalidItems = data.items.filter(
      (item) => !item.productId || item.quantity <= 0 || item.unitCost <= 0,
    );

    if (invalidItems.length > 0) {
      toast.error({
        title: 'Error de Validación',
        description:
          'Todos los productos deben tener cantidad y costo válidos.',
      });
      setIsSubmitting(false);
      return;
    }

    // Subir imagen si hay archivo nuevo
    let finalImageUrl: string | null = initialData?.imageUrl ?? null;
    if (imageFile) {
      try {
        finalImageUrl = await uploadFile(imageFile, 'purchase-orders');
      } catch {
        toast.error({
          title: 'Error al subir adjunto',
          description: 'No se pudo subir el archivo. La orden se guardará sin imagen.',
        });
        // Continuar sin imagen — no bloquear la orden
        finalImageUrl = null;
      }
    } else if (!imagePreview) {
      // El usuario removió la imagen
      finalImageUrl = null;
    }

    try {
      const filteredSuppliers = suppliers.find(
        (item) => item.id === data.supplierId,
      );

      if (isNew) {
        const orderData: Omit<PurchaseOrder, 'id'> = {
          ...data,
          userId: user?.id || 'unknown-user',
          createdAt: new Date(),
          supplierName: filteredSuppliers?.name || '',
          imageUrl: finalImageUrl,
        };
        const newOrder = await createPurchaseOrder.mutateAsync(orderData);

        toast.success({
          title: '¡Órden Creada!',
          description: `La orden de compra ha sido creada exitosamente.`,
        });

        // Redirigir a la página de detalles de la nueva orden
        router.push(PRIVATE_ROUTES.PURCHASE_ORDERS_DETAILS(newOrder.id));
      } else if (initialData?.id) {
        const orderData: PurchaseOrder = {
          ...data,
          id: initialData.id,
          userId: user?.id || 'unknown-user',
          createdAt: initialData.createdAt,
          supplierName: filteredSuppliers?.name || '',
          imageUrl: finalImageUrl,
        };
        await updatePurchaseOrder.mutateAsync({
          id: initialData.id,
          data: orderData,
        });

        toast.success({
          title: '¡Órden Actualizada!',
          description: `Los cambios han sido guardados exitosamente.`,
        });

        // Redirigir a la página de detalles de la orden editada
        router.push(PRIVATE_ROUTES.PURCHASE_ORDERS_DETAILS(initialData.id));
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      // Mostrar mensaje de error específico
      const errorMessage = error?.message || 'Error desconocido';
      toast.error({
        title: isNew ? 'Error al Crear Órden' : 'Error al Actualizar Órden',
        description: `No se pudo ${isNew ? 'crear' : 'actualizar'} la orden: ${errorMessage}`,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {Object.keys(errors).length > 0 && (
        <div className="bg-gradient-to-r from-danger/10 to-danger/5 border border-danger text-danger px-4 py-3 rounded-xl shadow-sm">
          <div className="flex items-start gap-3">
            <div className="w-5 h-5 bg-danger rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
              <svg
                className="w-3 h-3 text-white"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </div>
            <div>
              <h4 className="font-semibold text-danger mb-2">
                Se encontraron los siguientes errores:
              </h4>
              <ul className="list-disc pl-5 space-y-1">
                {Object.entries(errors).map(([key, err]) => {
                  let message = (err as { message: string }).message;
                  // Mejorar mensajes de error específicos
                  if (key === 'items' && message.includes('al menos un item')) {
                    message = 'Debe agregar al menos un producto a la orden';
                  }
                  return (
                    <li key={key} className="text-sm">
                      {message}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="md:col-span-2">
          <label
            htmlFor="supplierId"
            className="block text-sm font-medium text-dim"
          >
            Proveedor *
          </label>
          <Controller
            control={control}
            name="supplierId"
            render={({ field }) => (
              <select
                id="supplierId"
                {...field}
                className={`mt-1 block w-full border ${
                  errors.supplierId ? 'border-danger' : 'border-line'
                } rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand/30 focus:border-brand`}
              >
                <option value="">Seleccione un proveedor</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </select>
            )}
          />
          {errors.supplierId && (
            <p className="mt-1 text-sm text-danger">
              {errors.supplierId.message}
            </p>
          )}
        </div>

        {/* Campo Moneda */}
        <div>
          <label
            htmlFor="currency"
            className="block text-sm font-medium text-dim"
          >
            Moneda *
          </label>
          <select
            id="currency"
            {...register('currency')}
            className={`mt-1 block w-full border ${
              errors.currency ? 'border-danger' : 'border-line'
            } rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand/30 focus:border-brand`}
          >
            <option value="USD">Dólares (USD)</option>
            <option value="EUR">Euros (EUR)</option>
            <option value="COP">Pesos Colombianos (COP)</option>
            <option value="MXN">Pesos Mexicanos (MXN)</option>
          </select>
          {errors.currency && (
            <p className="mt-1 text-sm text-danger">
              {errors.currency.message}
            </p>
          )}
        </div>

        {/* Campo Estado */}
        <div>
          <label
            htmlFor="status"
            className="block text-sm font-medium text-dim"
          >
            Estado *
          </label>
          <select
            id="status"
            {...register('status')}
            className={`mt-1 block w-full border ${
              errors.status ? 'border-danger' : 'border-line'
            } rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand/30 focus:border-brand`}
          >
            <option value={PurchaseOrderStatusEnum.PENDING}>Pendiente</option>
            <option value={PurchaseOrderStatusEnum.APPROVED}>Aprobada</option>
            <option value={PurchaseOrderStatusEnum.RECEIVED}>Recibida</option>
            <option value={PurchaseOrderStatusEnum.CANCELED}>Cancelada</option>
            <option value={PurchaseOrderStatusEnum.PARTIALLY_RECEIVED}>
              Parcialmente Recibida
            </option>
          </select>
          {errors.status && (
            <p className="mt-1 text-sm text-danger">{errors.status.message}</p>
          )}
        </div>

        {/* Campo Fecha de Entrega */}
        <div>
          <label
            htmlFor="expectedDeliveryDate"
            className="block text-sm font-medium text-dim"
          >
            Fecha Esperada de Entrega
          </label>
          <Controller
            control={control}
            name="expectedDeliveryDate"
            render={({ field }) => (
              <DatePicker
                selected={field.value ? new Date(field.value) : null}
                onChange={(date) => field.onChange(date)}
                className={`mt-1 block w-full border ${
                  errors.expectedDeliveryDate
                    ? 'border-danger'
                    : 'border-line'
                } rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand/30 focus:border-brand`}
                dateFormat="dd/MM/yyyy"
                placeholderText="Seleccione una fecha"
              />
            )}
          />
        </div>

        {/* Campo Total */}
        <div>
          <label
            htmlFor="totalAmount"
            className="block text-sm font-medium text-dim"
          >
            Total
          </label>
          <input
            id="totalAmount"
            type="number"
            {...register('totalAmount')}
            disabled
            className="mt-1 block w-full border border-line rounded-md shadow-sm py-2 px-3 bg-elevated focus:outline-none focus:ring-brand/30 focus:border-brand"
          />
        </div>

        {/* Adjunto — Orden de compra / Prefactura / Factura */}
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-dim mb-1">
            Orden de Compra / Factura{' '}
            <span className="text-dim font-normal">(Opcional)</span>
          </label>

          {imagePreview ? (
            <div className="flex items-center gap-3 p-3 border border-line rounded-xl bg-elevated">
              {isImagePreviewable(imageFile, imagePreview) ? (
                <img
                  src={imagePreview}
                  alt="Adjunto"
                  className="w-16 h-16 object-cover rounded-lg border border-line flex-shrink-0"
                />
              ) : (
                <div className="w-16 h-16 bg-accent/15 border border-accent/20 rounded-lg flex items-center justify-center flex-shrink-0">
                  <FileText className="w-8 h-8 text-accent" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-dim truncate">
                  {imageFile?.name ?? 'Adjunto guardado'}
                </p>
                <a
                  href={imagePreview}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-brand hover:underline flex items-center gap-1 mt-0.5"
                >
                  <ExternalLink className="w-3 h-3" />
                  Ver archivo
                </a>
              </div>
              <button
                type="button"
                onClick={handleRemoveImage}
                className="p-1.5 text-danger hover:bg-danger/10 rounded-lg transition-colors flex-shrink-0"
                title="Quitar adjunto"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-dashed border-line rounded-xl cursor-pointer bg-elevated hover:bg-elevated hover:border-brand transition-all">
              <ImagePlus className="w-7 h-7 text-dim mb-1.5" />
              <p className="text-sm text-dim">
                <span className="text-brand font-medium">
                  Click para seleccionar
                </span>{' '}
                o arrastra aquí
              </p>
              <p className="text-xs text-dim mt-1">
                JPG, PNG, PDF — máx. 5 MB
              </p>
              <input
                type="file"
                className="hidden"
                accept="image/*,.pdf"
                onChange={handleImageChange}
              />
            </label>
          )}
        </div>
      </div>

      {/* Items de la Orden */}
      <div className="mt-8">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-medium">Items de la Orden</h3>
          <button
            type="button"
            onClick={handleAddItem}
            className="bg-gradient-to-r from-ok/10 to-ok/5 text-white px-4 py-2 rounded-xl text-sm font-medium hover:from-ok/10 hover:to-ok/5 transition-all duration-200 shadow-sm"
          >
            + Agregar Item
          </button>
        </div>

        {fields.length === 0 && (
          <div className="text-center py-8 bg-gradient-to-br from-elevated to-page rounded-xl border border-line">
            <div className="w-16 h-16 bg-gradient-to-br from-elevated to-elevated rounded-full flex items-center justify-center mx-auto mb-4">
              <svg
                className="w-8 h-8 text-dim"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
                />
              </svg>
            </div>
            <h4 className="text-lg font-semibold text-dim mb-2">
              No hay productos agregados
            </h4>
            <p className="text-sm text-dim mb-4">
              Comienza agregando productos a tu orden de compra
            </p>
            {!selectedSupplier && (
              <p className="text-xs text-accent bg-accent/15 px-3 py-1 rounded-full inline-block">
                ⚠️ Primero selecciona un proveedor
              </p>
            )}
          </div>
        )}

        {fields.map((item, index) => {
          // Obtener errores específicos para este item
          const itemErrors = errors.items?.[index];
          const hasProductError = !item.productId;
          const hasQuantityError = !item.quantity || item.quantity <= 0;
          const hasUnitCostError = !item.unitCost || item.unitCost <= 0;

          return (
            <div
              key={item.id}
              className={`grid grid-cols-1 md:grid-cols-12 gap-4 mb-4 p-4 border rounded-xl transition-all duration-200 ${
                itemErrors ||
                hasProductError ||
                hasQuantityError ||
                hasUnitCostError
                  ? 'border-danger bg-gradient-to-r from-danger/10 to-danger/5'
                  : 'border-line bg-gradient-to-r from-page to-elevated'
              }`}
            >
              {/* Producto */}
              <div className="md:col-span-5">
                <label className="block text-sm font-medium text-dim">
                  Producto *
                </label>
                <select
                  value={item.productId}
                  onChange={(e) =>
                    handleItemChange(index, 'productId', e.target.value)
                  }
                  className={`mt-1 block w-full border rounded-md shadow-sm py-2 px-3 focus:outline-none transition-colors duration-200 ${
                    hasProductError || itemErrors?.productId
                      ? 'border-danger focus:ring-danger/30 focus:border-danger bg-danger/10'
                      : 'border-line focus:ring-brand/30 focus:border-brand'
                  }`}
                >
                  <option value="">Seleccione un producto</option>
                  {products
                    .filter(
                      (p) =>
                        !selectedSupplier ||
                        p.supplierIds?.includes(selectedSupplier),
                    )
                    .map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name} - {product.sku || 'Sin SKU'}
                      </option>
                    ))}
                </select>
                {(hasProductError || itemErrors?.productId) && (
                  <p className="mt-1 text-xs text-danger font-medium">
                    {itemErrors?.productId?.message || 'Producto es requerido'}
                  </p>
                )}
              </div>

              {/* Cantidad */}
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-dim">
                  Cantidad *
                </label>
                <input
                  type="number"
                  min="1"
                  value={item.quantity}
                  onChange={(e) =>
                    handleItemChange(
                      index,
                      'quantity',
                      parseInt(e.target.value) || 0,
                    )
                  }
                  className={`mt-1 block w-full border rounded-md shadow-sm py-2 px-3 focus:outline-none transition-colors duration-200 ${
                    hasQuantityError || itemErrors?.quantity
                      ? 'border-danger focus:ring-danger/30 focus:border-danger bg-danger/10'
                      : 'border-line focus:ring-brand/30 focus:border-brand'
                  }`}
                />
                {(hasQuantityError || itemErrors?.quantity) && (
                  <p className="mt-1 text-xs text-danger font-medium">
                    {itemErrors?.quantity?.message ||
                      'Cantidad debe ser mayor a 0'}
                  </p>
                )}
              </div>

              {/* Costo Unitario */}
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-dim">
                  Costo Unitario *
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={item.unitCost}
                  onChange={(e) =>
                    handleItemChange(
                      index,
                      'unitCost',
                      parseFloat(e.target.value) || 0,
                    )
                  }
                  className={`mt-1 block w-full border rounded-md shadow-sm py-2 px-3 focus:outline-none transition-colors duration-200 ${
                    hasUnitCostError || itemErrors?.unitCost
                      ? 'border-danger focus:ring-danger/30 focus:border-danger bg-danger/10'
                      : 'border-line focus:ring-brand/30 focus:border-brand'
                  }`}
                />
                {(hasUnitCostError || itemErrors?.unitCost) && (
                  <p className="mt-1 text-xs text-danger font-medium">
                    {itemErrors?.unitCost?.message ||
                      'Costo debe ser mayor a 0'}
                  </p>
                )}
              </div>

              {/* Subtotal */}
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-dim">
                  Subtotal
                </label>
                <input
                  type="number"
                  value={item.subtotal}
                  disabled
                  className="mt-1 block w-full border border-line rounded-md shadow-sm py-2 px-3 bg-elevated focus:outline-none focus:ring-brand/30 focus:border-brand"
                />
              </div>

              {/* Eliminar */}
              <div className="md:col-span-1 flex items-end">
                <button
                  type="button"
                  onClick={() => handleRemoveItem(index)}
                  className="bg-gradient-to-r from-danger/10 to-danger/5 text-white px-3 py-2 rounded-lg text-xs font-medium hover:from-danger/10 hover:to-danger/5 transition-all duration-200 shadow-sm"
                >
                  ✕ Eliminar
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex justify-end space-x-4 pt-6 border-t border-line">
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            if (initialData?.id) {
              // Si estamos editando, volver a los detalles
              router.push(
                PRIVATE_ROUTES.PURCHASE_ORDERS_DETAILS(initialData.id),
              );
            } else {
              // Si estamos creando, volver a la lista
              router.push(PRIVATE_ROUTES.PURCHASE_ORDERS);
            }
          }}
          disabled={isSubmitting}
        >
          Cancelar
        </Button>
        <Button type="submit" disabled={!canSubmit()} isLoading={isSubmitting}>
          {isSubmitting
            ? isNew
              ? 'Creando...'
              : 'Actualizando...'
            : isNew
              ? 'Crear Orden'
              : 'Actualizar Orden'}
        </Button>
      </div>
    </form>
  );
}
