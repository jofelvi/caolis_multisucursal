// features/tables/TableForm.tsx
'use client';

import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  TableFormValues,
  tableSchema,
} from '@/features/types/schemaYup/tableSchema';
import { TableStatusEnum } from '@/shared';
import { useCreateTable, useUpdateTable } from '@/hooks/useTables';
import { Table } from '@/modelTypes/table';

interface TableFormProps {
  initialData?: Table | null;
  isNew?: boolean;
}

export default function TableForm({
  initialData = null,
  isNew = false,
}: TableFormProps) {
  const router = useRouter();
  const createTable = useCreateTable();
  const updateTable = useUpdateTable();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<TableFormValues>({
    resolver: yupResolver(tableSchema) as any,
    defaultValues: {
      name: '',
      number: 0,
      capacity: 2,
      status: TableStatusEnum.ISAVAILABLE,
      isAvailable: true,
      orderId: null,
    },
  });

  // Cargar datos iniciales
  useEffect(() => {
    if (initialData) {
      reset({
        ...initialData,
        orderId: initialData.orderId || null,
      });
    }
  }, [initialData, reset]);

  const onSubmit = async (data: TableFormValues) => {
    try {
      const tableData = {
        ...data,
      };

      if (isNew) {
        await createTable.mutateAsync(tableData);
      } else if (initialData?.id) {
        await updateTable.mutateAsync({ id: initialData.id, data: tableData });
      }

      router.push('/private/tables');
    } catch (error) {
      // Handle error appropriately - could show a toast notification here
      throw error;
    }
  };

  useEffect(() => {
    const status = watch('status');
    setValue('isAvailable', status === TableStatusEnum.ISAVAILABLE);
  }, [watch('status'), setValue]);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {Object.keys(errors).length > 0 && (
        <div className="bg-danger/10 border border-danger/30 text-danger px-4 py-3 rounded">
          <ul className="list-disc pl-5">
            {Object.entries(errors).map(([key, err]) => (
              <li key={key}>{(err as { message: string }).message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Campo Nombre */}
        <div>
          <label
            htmlFor="name"
            className="block text-sm font-medium text-dim"
          >
            Nombre *
          </label>
          <input
            id="name"
            {...register('name')}
            className={`mt-1 block w-full border ${
              errors.name ? 'border-danger' : 'border-line'
            } rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand focus:border-brand`}
          />
          {errors.name && (
            <p className="mt-1 text-sm text-danger">{errors.name.message}</p>
          )}
        </div>

        {/* Campo Número */}
        <div>
          <label
            htmlFor="number"
            className="block text-sm font-medium text-dim"
          >
            Número *
          </label>
          <input
            type="number"
            id="number"
            {...register('number')}
            className={`mt-1 block w-full border ${
              errors.number ? 'border-danger' : 'border-line'
            } rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand focus:border-brand`}
          />
          {errors.number && (
            <p className="mt-1 text-sm text-danger">{errors.number.message}</p>
          )}
        </div>

        {/* Campo Capacidad */}
        <div>
          <label
            htmlFor="capacity"
            className="block text-sm font-medium text-dim"
          >
            Capacidad *
          </label>
          <input
            type="number"
            id="capacity"
            {...register('capacity')}
            className={`mt-1 block w-full border ${
              errors.capacity ? 'border-danger' : 'border-line'
            } rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand focus:border-brand`}
          />
          {errors.capacity && (
            <p className="mt-1 text-sm text-danger">
              {errors.capacity.message}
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
            } rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand focus:border-brand`}
          >
            <option value={TableStatusEnum.ISAVAILABLE}>Disponible</option>
            <option value={TableStatusEnum.OCCUPIED}>Ocupada</option>
            <option value={TableStatusEnum.RESERVED}>Reservada</option>
            <option value={TableStatusEnum.CLEANING}>Limpieza</option>
          </select>
          {errors.status && (
            <p className="mt-1 text-sm text-danger">{errors.status.message}</p>
          )}
        </div>

        {/* Campo Disponibilidad (automático) */}
        <div className="flex items-center">
          <input
            type="checkbox"
            id="isAvailable"
            {...register('isAvailable')}
            disabled
            className="h-4 w-4 text-brand focus:ring-brand border-line rounded"
          />
          <label
            htmlFor="isAvailable"
            className="ml-2 block text-sm text-dim"
          >
            Disponible para reservar
          </label>
        </div>
      </div>

      <div className="flex justify-end space-x-3">
        <button
          type="button"
          onClick={() => router.push('/private/tables')}
          className="bg-surface py-2 px-4 border border-line rounded-md shadow-sm text-sm font-medium text-dim hover:bg-elevated focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand"
          disabled={isSubmitting}
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="bg-brand py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white hover:bg-brand/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand disabled:opacity-50"
          disabled={createTable.isPending || updateTable.isPending}
        >
          {createTable.isPending || updateTable.isPending ? (
            <span className="flex items-center">
              <svg
                className="animate-spin -ml-1 mr-2 h-4 w-4 text-white"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                ></circle>
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
              </svg>
              {isNew ? 'Creando...' : 'Actualizando...'}
            </span>
          ) : isNew ? (
            'Crear Mesa'
          ) : (
            'Actualizar'
          )}
        </button>
      </div>
    </form>
  );
}
