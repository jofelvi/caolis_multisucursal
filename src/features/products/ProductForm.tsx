'use client';

import { useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import React, { useEffect, useState } from 'react';
import { Product } from '@/modelTypes/product';
import { useCategories, useSuppliers, useProducts, useCreateProduct, useUpdateProduct } from '@/hooks';
import {
  CurrencyEnum,
  ProductPresentationEnum,
  ProductTypeEnum,
} from '@/shared';
import { v4 as uuidv4 } from 'uuid';
import { getFirebaseStorage } from '@/services/firebase/firebase';
import { ref } from 'firebase/storage';
import { getDownloadURL, uploadBytes } from '@firebase/storage';
import {
  ProductFormData,
  productSchema,
} from '../types/schemaYup/productSchema';
import { Info, DollarSign, ListChecks, Box, Image as ImageIcon, Truck, Tag } from 'lucide-react';
import ProductSuppliers from '@/features/products/ProductSuppliers';
import ProductImageUpload from '@/features/products/ProductImageUpload';
import ProductInventory from './ProductInventory';
import ProductPricing from '@/features/products/ProductPricing';
import ProductPresentation from './ProductPresentation';
import ProductBasicInfo from './ProductBasicInfo';
import FormActions from '@/features/forms/FormActions';
import CategoryModal from '@/features/products/CategoryModal';
import IngredientsManager from '@/features/products/IngredientsManager';
import {
  calculateMixedProductCost,
  mapFormDataToProduct,
  mapProductToFormData,
  recalculateDependentMixedProducts,
} from '@/features/products/productsUtils';
import { FormErrorSummary } from '@/components/shared/formErrorSummary/FormErrorSummary';
import Loader from '@/components/shared/Loader/Loader';
import { PRIVATE_ROUTES } from '@/shared';
import { useToast } from '@/components/hooks/useToast';

const FormSection = ({ title, icon: Icon, children, className = '', noGrid = false }: { title: string, icon?: React.ElementType, children: React.ReactNode, className?: string, noGrid?: boolean }) => (
  <div className={`bg-surface/90 backdrop-blur-sm border border-line/50 rounded-xl shadow-sm ${className}`}>
    <div className="flex items-center gap-2.5 px-4 py-3 border-b border-line/40">
      {Icon && (
        <div className="w-7 h-7 bg-brand/15 rounded-lg flex items-center justify-center shrink-0">
          <Icon className="w-3.5 h-3.5 text-brand" strokeWidth={2.5} />
        </div>
      )}
      <h3 className="text-sm font-bold text-content">{title}</h3>
    </div>
    <div className={`px-4 py-4 ${noGrid ? 'flex flex-col space-y-4' : 'grid grid-cols-1 md:grid-cols-2 gap-4'}`}>
      {children}
    </div>
  </div>
);

interface ProductFormProps {
  initialData?: Product | null;
  isNew?: boolean;
}

export default function ProductForm({
  initialData = null,
  isNew = false,
}: ProductFormProps) {
  const router = useRouter();
  const toast = useToast();
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const { data: categories = [], isLoading: categoriesLoading } = useCategories();
  const { data: suppliers = [] } = useSuppliers();
  const { data: productsData = [] } = useProducts();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();

  const isSubmitting = createProduct.isPending || updateProduct.isPending;

  // Form setup
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    watch,
    formState: { errors },
  } = useForm<ProductFormData>({
    resolver: yupResolver(productSchema),
    defaultValues: {
      isActive: true,
      isForSale: true,
      isForInventory: false,
      stock: 0,
      supplierIds: [],
      currency: CurrencyEnum.USD,
      type: ProductTypeEnum.BASE, // Cambiar de 'productType' a 'type'
      categoryId: '',
      name: '',
      description: null,
      price: 0,
      cost: 0,
      sku: null,
      barcode: null,
      minStock: null,
      imageUrl: null,
      presentation: ProductPresentationEnum.UNIT,
      presentationQuantity: 1,
      ingredients: [], // Agregar ingredi
      nivel: null,
      station: null,
    },
  });

  useEffect(() => {
    if (initialData) {
      const formData = mapProductToFormData(initialData);
      reset(formData);
      if (initialData.imageUrl) setImagePreview(initialData.imageUrl);
    }
  }, [initialData, reset]);

  // Subir imagen a Firebase Storage
  const uploadImage = async (file: File): Promise<string> => {
    const storageRef = ref(getFirebaseStorage(), `products/${uuidv4()}_${file.name}`);
    const snapshot = await uploadBytes(storageRef, file);
    return getDownloadURL(snapshot.ref);
  };

  // Manejar envío del formulario
  const onSubmit = async (data: ProductFormData) => {
    try {
      let imageUrl = data.imageUrl;
      if (imageFile) imageUrl = await uploadImage(imageFile);

      // Calcular costo automáticamente para productos MIXED
      let finalCost = data.cost;
      if (data.type === ProductTypeEnum.MIXED && data.ingredients) {
        finalCost = calculateMixedProductCost(data.ingredients, productsData);
      }

      const finalData = {
        ...data,
        cost: finalCost,
        imageUrl,
      };

      // Detectar si cambió el precio para actualizar productos mixtos dependientes
      const priceChanged = !isNew && initialData && data.price !== initialData.price;

      if (isNew) {
        const productToCreate = mapFormDataToProduct(finalData);
        await createProduct.mutateAsync(productToCreate);
        toast.success({ title: 'Producto creado', description: `${data.name} se creo exitosamente` });
      } else if (initialData?.id) {
        const productToUpdate = mapFormDataToProduct(finalData, initialData.id);
        await updateProduct.mutateAsync({ id: initialData.id, data: productToUpdate });
        toast.success({ title: 'Producto actualizado', description: `${data.name} se actualizo exitosamente` });
      }

      // Si cambió el precio, recalcular costos de productos mixtos que usen este producto
      if (priceChanged && initialData?.id) {
        // Actualizar el producto en la lista local con el nuevo precio
        const updatedProducts = productsData.map((p) =>
          p.id === initialData.id ? { ...p, price: data.price } : p,
        );
        const updatedCount = await recalculateDependentMixedProducts(
          initialData.id,
          updatedProducts,
        );
        if (updatedCount > 0) {
          toast.success({
            title: 'Costos actualizados',
            description: `Se actualizaron los costos de ${updatedCount} producto${updatedCount !== 1 ? 's' : ''} mixto${updatedCount !== 1 ? 's' : ''}`,
          });
        }
      }

      router.push(PRIVATE_ROUTES.PRODUCTS);
    } catch {
      toast.error({
        title: 'Error',
        description: 'No se pudo guardar el producto',
      });
    }
  };

  if (categoriesLoading || !categories) {
    return (
      <Loader
        fullScreen
        text="Cargando categorías..."
        size="lg"
        color="primary"
      />
    );
  }
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="w-full flex flex-col space-y-3">
      {/* Mostrar errores generales */}
      <FormErrorSummary errors={errors} />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* COLUMNA IZQUIERDA: Configuraciones primarias */}
        <div className="xl:col-span-8 flex flex-col space-y-4">
          <FormSection title="Información General" icon={Info}>
            <ProductBasicInfo
              register={register}
              errors={errors}
              categories={categories}
              onAddCategory={() => setShowCategoryModal(true)}
              watch={watch}
              setValue={setValue}
              control={control}
            />
          </FormSection>
          
          <FormSection title="Costos y Precios" icon={DollarSign}>
            <ProductPricing register={register} errors={errors} watch={watch} />
          </FormSection>

          <FormSection title="Receta e Ingredientes" icon={ListChecks} noGrid>
            <IngredientsManager
              control={control}
              register={register}
              errors={errors}
              watch={watch}
              setValue={setValue}
              products={productsData}
            />
          </FormSection>
          
          <FormSection title="Inventario y Rastreo" icon={Box}>
            <ProductInventory register={register} errors={errors} />
          </FormSection>
        </div>

        {/* COLUMNA DERECHA: Imagen y Adicionales */}
        <div className="xl:col-span-4 flex flex-col space-y-4">
          <FormSection title="Imagen del Producto" icon={ImageIcon} noGrid>
            <ProductImageUpload
              imagePreview={imagePreview}
              setImageFile={setImageFile}
              setImagePreview={setImagePreview}
              register={register}
            />
          </FormSection>

          <FormSection title="Presentación y Estado" icon={Tag}>
             <ProductPresentation
              control={control}
              register={register}
              errors={errors}
              watch={watch}
              setValue={setValue}
             />
          </FormSection>

          <FormSection title="Proveedores Relacionados" icon={Truck} noGrid>
            <ProductSuppliers
              disabled={watch('type') === ProductTypeEnum.MIXED}
              register={register}
              suppliers={suppliers}
            />
          </FormSection>
        </div>
      </div>

      {/* Acciones del formulario */}
      <FormActions
        isSubmitting={isSubmitting}
        isNew={isNew}
        onCancel={() => router.push(PRIVATE_ROUTES.PRODUCTS)}
      />

      {/* modal para nueva categoría */}
      <CategoryModal
        isOpen={showCategoryModal}
        onClose={() => setShowCategoryModal(false)}
      />
    </form>
  );
}
