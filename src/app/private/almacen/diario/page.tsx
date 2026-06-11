// app/private/almacen/diario/page.tsx
'use client';
import { useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { PRIVATE_ROUTES } from '@/shared';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { convertFirebaseDate, formatTime } from '@/shared/utils/dateHelpers';
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  flexRender,
  ColumnDef,
  SortingState,
  ColumnFiltersState,
} from '@tanstack/react-table';
import {
  Package,
  Clock,
  DollarSign,
  ShoppingCart,
  AlertTriangle,
  Plus,
  Minus,
  ChevronLeft,
  Lock,
  Unlock,
  TrendingUp,
  RefreshCw,
  Save,
  FileDown,
  Search,
  CheckSquare,
  Square,
  ArrowUpDown,
} from 'lucide-react';
import { Button } from '@/components/shared/button/Button';
import { Card } from '@/components/shared/card/card';
import { Input } from '@/components/shared/input/input';
import Modal from '@/shared/ui/modal';
import { useToast } from '@/components/hooks/useToast';
import { api } from '@/services/api/apiClient';
import { useProducts } from '@/hooks/useProducts';
import { AlmacenDiario, PlantillaStockItem } from '@/modelTypes/almacenDiario';
import { Product } from '@/modelTypes/product';
import { AlmacenGeneral } from '@/modelTypes/almacenGeneral';

interface ProductoTabla {
  id: string;
  nombre: string;
  categoria: string;
  stockGeneral: number;
  cantidadSeleccionada: number;
  seleccionado: boolean;
  precio: number;
}

export default function AlmacenDiarioPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const toast = useToast();

  // React Query hooks
  const { data: productsData = [], isLoading: productsLoading } = useProducts();

  // Estados principales
  const [loading, setLoading] = useState(true);
  const [diaActivo, setDiaActivo] = useState<AlmacenDiario | null>(null);
  const [productos, setProductos] = useState<Product[]>([]);
  const [productosTabla, setProductosTabla] = useState<ProductoTabla[]>([]);

  // Estados de modales
  const [showCerrarModal, setShowCerrarModal] = useState(false);

  // Estados de operaciones
  const [abriendo, setAbriendo] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const [guardandoPlantilla, setGuardandoPlantilla] = useState(false);

  // Estados de tabla
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [globalFilter, setGlobalFilter] = useState('');

  // Cargar datos iniciales
  const cargarDatos = useCallback(async () => {
    setLoading(true);
    try {
      const [dia, almacen, plantilla] = await Promise.all([
        api.get<AlmacenDiario | null>('/api/almacen/diario/activo').catch(() => null),
        api.get<AlmacenGeneral | null>('/api/almacen/general').catch(() => null),
        api.get<{ productos: PlantillaStockItem[] } | null>('/api/almacen/plantillas/default').catch(() => null),
      ]);

      setDiaActivo(dia);
      // Mostrar productos activos (isForSale o isActive)
      const productosDisponibles = productsData.filter(p => p.isForSale || p.isActive);
      setProductos(productosDisponibles);

      // Preparar productos para la tabla
      // Crear Maps para lookup O(1) en vez de find() O(n) por producto
      const stockMap = new Map(
        (almacen?.productos || []).map(ag => [ag.productId, ag])
      );
      const plantillaMap = new Map(
        (plantilla?.productos || [])
          .filter(pl => pl.activo)
          .map(pl => [pl.productId, pl])
      );

      const productosParaTabla: ProductoTabla[] = productosDisponibles
        .map(p => {
          const stockItem = stockMap.get(p.id);
          const stockGeneral = stockItem?.stockDisponible ?? p.stock ?? 0;
          const itemPlantilla = plantillaMap.get(p.id);

          return {
            id: p.id,
            nombre: p.name,
            categoria: p.categoryId || 'Sin categoría',
            stockGeneral,
            cantidadSeleccionada: itemPlantilla
              ? Math.min(itemPlantilla.cantidadDefault, stockGeneral)
              : 0,
            seleccionado: !!itemPlantilla,
            precio: p.price,
          };
        })
        .filter(p => p.stockGeneral > 0);

      setProductosTabla(productosParaTabla);

      // Log para debug
      console.log('Productos cargados:', {
        total: productsData.length,
        disponibles: productosDisponibles.length,
        conStock: productosParaTabla.length,
        almacenGeneral: almacen?.productos?.length || 0,
      });
    } catch (error) {
      console.error('Error cargando datos:', error);
      toast.error({
        title: 'Error',
        description: 'No se pudieron cargar los datos',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void cargarDatos();
  }, []);

  // Actualizar cantidad de un producto
  const actualizarCantidad = useCallback((productId: string, cantidad: number) => {
    setProductosTabla(prev =>
      prev.map(p => {
        if (p.id === productId) {
          const nuevaCantidad = Math.max(0, Math.min(cantidad, p.stockGeneral));
          return {
            ...p,
            cantidadSeleccionada: nuevaCantidad,
            seleccionado: nuevaCantidad > 0 ? true : p.seleccionado,
          };
        }
        return p;
      })
    );
  }, []);

  // Toggle selección de un producto
  const toggleSeleccion = useCallback((productId: string) => {
    setProductosTabla(prev =>
      prev.map(p => {
        if (p.id === productId) {
          const nuevoSeleccionado = !p.seleccionado;
          return {
            ...p,
            seleccionado: nuevoSeleccionado,
            cantidadSeleccionada: nuevoSeleccionado && p.cantidadSeleccionada === 0
              ? 1
              : p.cantidadSeleccionada,
          };
        }
        return p;
      })
    );
  }, []);

  // Seleccionar/deseleccionar todos
  const toggleTodos = useCallback((seleccionar: boolean) => {
    setProductosTabla(prev =>
      prev.map(p => ({
        ...p,
        seleccionado: seleccionar,
        cantidadSeleccionada: seleccionar && p.cantidadSeleccionada === 0 ? 1 : p.cantidadSeleccionada,
      }))
    );
  }, []);

  // Columnas de la tabla
  const columns = useMemo<ColumnDef<ProductoTabla>[]>(
    () => [
      {
        id: 'select',
        header: ({ table }) => {
          const allSelected = productosTabla.every(p => p.seleccionado);
          const someSelected = productosTabla.some(p => p.seleccionado);
          return (
            <button
              onClick={() => toggleTodos(!allSelected)}
              className="p-1 hover:bg-elevated rounded"
            >
              {allSelected ? (
                <CheckSquare className="w-5 h-5 text-brand" />
              ) : someSelected ? (
                <div className="w-5 h-5 border-2 border-brand rounded bg-elevated" />
              ) : (
                <Square className="w-5 h-5 text-dim" />
              )}
            </button>
          );
        },
        cell: ({ row }) => (
          <button
            onClick={() => toggleSeleccion(row.original.id)}
            className="p-1 hover:bg-elevated rounded"
          >
            {row.original.seleccionado ? (
              <CheckSquare className="w-5 h-5 text-brand" />
            ) : (
              <Square className="w-5 h-5 text-dim" />
            )}
          </button>
        ),
        size: 50,
      },
      {
        accessorKey: 'nombre',
        header: ({ column }) => (
          <button
            onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
            className="flex items-center gap-1 font-semibold"
          >
            Producto
            <ArrowUpDown className="w-4 h-4" />
          </button>
        ),
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-content">{row.original.nombre}</p>
            <p className="text-xs text-dim">${row.original.precio.toFixed(2)}</p>
          </div>
        ),
      },
      {
        accessorKey: 'stockGeneral',
        header: ({ column }) => (
          <button
            onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
            className="flex items-center gap-1 font-semibold"
          >
            Disponible
            <ArrowUpDown className="w-4 h-4" />
          </button>
        ),
        cell: ({ row }) => (
          <span className="text-sm font-medium text-dim">
            {row.original.stockGeneral}
          </span>
        ),
        size: 100,
      },
      {
        accessorKey: 'cantidadSeleccionada',
        header: 'Cantidad a Cargar',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                actualizarCantidad(row.original.id, row.original.cantidadSeleccionada - 1)
              }
              disabled={row.original.cantidadSeleccionada === 0}
              className="w-8 h-8 rounded-lg bg-elevated hover:bg-elevated disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              type="number"
              value={row.original.cantidadSeleccionada}
              onChange={e =>
                actualizarCantidad(row.original.id, parseInt(e.target.value) || 0)
              }
              className="w-16 text-center border border-line rounded-lg py-1.5 text-sm font-medium focus:ring-2 focus:ring-brand focus:border-transparent"
              min={0}
              max={row.original.stockGeneral}
            />
            <button
              onClick={() =>
                actualizarCantidad(row.original.id, row.original.cantidadSeleccionada + 1)
              }
              disabled={row.original.cantidadSeleccionada >= row.original.stockGeneral}
              className="w-8 h-8 rounded-lg bg-elevated hover:bg-elevated disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={() => actualizarCantidad(row.original.id, row.original.stockGeneral)}
              className="text-xs text-brand hover:text-content font-medium ml-1"
            >
              Max
            </button>
          </div>
        ),
        size: 200,
      },
    ],
    [productosTabla, toggleTodos, toggleSeleccion, actualizarCantidad]
  );

  // Configuración de la tabla
  const table = useReactTable({
    data: productosTabla,
    columns,
    state: {
      sorting,
      columnFilters,
      globalFilter,
    },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  // Calcular totales
  const totales = useMemo(() => {
    const seleccionados = productosTabla.filter(p => p.seleccionado && p.cantidadSeleccionada > 0);
    return {
      productos: seleccionados.length,
      unidades: seleccionados.reduce((sum, p) => sum + p.cantidadSeleccionada, 0),
      valorEstimado: seleccionados.reduce((sum, p) => sum + (p.cantidadSeleccionada * p.precio), 0),
    };
  }, [productosTabla]);

  // Abrir día
  const handleAbrirDia = async () => {
    const productosSeleccionados = productosTabla.filter(
      p => p.seleccionado && p.cantidadSeleccionada > 0
    );

    if (productosSeleccionados.length === 0) {
      toast.error({
        title: 'Error',
        description: 'Selecciona al menos un producto con cantidad mayor a 0',
      });
      return;
    }

    setAbriendo(true);
    try {
      const nuevoAlmacen = await api.post<AlmacenDiario>('/api/almacen/diario/abrir', {
        fecha: new Date(),
        stockInicial: productosSeleccionados.map(p => ({
          productId: p.id,
          cantidad: p.cantidadSeleccionada,
        })),
        usuario: session?.user?.name || session?.user?.email || 'cajero',
        notas: `Apertura de caja - ${format(new Date(), 'dd/MM/yyyy HH:mm')}`,
      });

      setDiaActivo(nuevoAlmacen);

      toast.success({
        title: 'Día abierto',
        description: `Caja abierta con ${productosSeleccionados.length} productos`,
      });

      await cargarDatos();
    } catch (error) {
      console.error('Error abriendo día:', error);
      toast.error({
        title: 'Error',
        description: error instanceof Error ? error.message : 'No se pudo abrir el día',
      });
    } finally {
      setAbriendo(false);
    }
  };

  // Guardar como plantilla
  const handleGuardarPlantilla = async () => {
    const productosSeleccionados = productosTabla.filter(
      p => p.seleccionado && p.cantidadSeleccionada > 0
    );

    if (productosSeleccionados.length === 0) {
      toast.error({
        title: 'Error',
        description: 'Selecciona al menos un producto para guardar la plantilla',
      });
      return;
    }

    setGuardandoPlantilla(true);
    try {
      const items: PlantillaStockItem[] = productosSeleccionados.map(p => ({
        productId: p.id,
        productName: p.nombre,
        cantidadDefault: p.cantidadSeleccionada,
        activo: true,
      }));

      await api.post('/api/almacen/plantillas', {
        productos: items,
        nombre: 'Plantilla Principal',
        isDefault: true,
        usuario: session?.user?.name || session?.user?.email,
      });

      toast.success({
        title: 'Plantilla guardada',
        description: `Se guardaron ${items.length} productos en la plantilla`,
      });
    } catch (error) {
      console.error('Error guardando plantilla:', error);
      toast.error({
        title: 'Error',
        description: 'No se pudo guardar la plantilla',
      });
    } finally {
      setGuardandoPlantilla(false);
    }
  };

  // Cerrar día
  const handleCerrarDia = async () => {
    if (!diaActivo) return;

    setCerrando(true);
    try {
      const almacenCerrado = await api.post<AlmacenDiario>('/api/almacen/diario/cerrar', {
        diaId: diaActivo.id,
        usuario: session?.user?.name || session?.user?.email || 'cajero',
        notasCierre: `Cierre de caja - ${format(new Date(), 'dd/MM/yyyy HH:mm')}`,
      });

      setDiaActivo(null);
      setShowCerrarModal(false);

      toast.success({
        title: 'Día cerrado',
        description: `Total ventas: $${almacenCerrado.resumen?.montoTotalVentas.toFixed(2) || '0.00'}`,
      });

      await cargarDatos();
    } catch (error) {
      console.error('Error cerrando día:', error);
      toast.error({
        title: 'Error',
        description: error instanceof Error ? error.message : 'No se pudo cerrar el día',
      });
    } finally {
      setCerrando(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand mx-auto"></div>
          <p className="mt-4 text-dim">Cargando...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated">
      {/* Header */}
      <div className="w-full px-3 sm:px-4 lg:px-6 xl:px-8 py-4">
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-3.5 mb-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-brand/20 rounded-xl flex items-center justify-center">
              <Package className="w-5 h-5 text-brand" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-content">Almacen Diario</h1>
              <p className="text-xs text-dim">
                {format(new Date(), "EEEE, d 'de' MMMM yyyy", { locale: es })}
                {diaActivo && ' • Caja Abierta'}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={cargarDatos}
            className="flex items-center gap-1"
          >
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="w-full px-3 sm:px-4 lg:px-6 xl:px-8 py-4 space-y-4">
        {diaActivo ? (
          /* ==================== DÍA ABIERTO ==================== */
          <>
            {/* Dashboard del día */}
            <Card className="bg-ok/10 border-ok/20">
              <div className="p-4">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-ok/20 rounded-full flex items-center justify-center">
                      <Unlock className="w-6 h-6 text-ok" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-content">
                        Caja Abierta
                      </h2>
                      <p className="text-sm text-ok">
                        Apertura: {formatTime(diaActivo.horaApertura)}
                        {diaActivo.usuarioApertura && ` por ${diaActivo.usuarioApertura}`}
                      </p>
                    </div>
                  </div>
                  <Button
                    onClick={() => setShowCerrarModal(true)}
                    className="bg-danger hover:bg-danger/80 text-white flex items-center gap-2"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Cerrar Caja</span>
                  </Button>
                </div>

                {/* Estadísticas */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-surface rounded-lg p-3 border border-ok/20">
                    <div className="flex items-center gap-2 mb-1">
                      <Package className="w-4 h-4 text-ok" />
                      <span className="text-xs text-dim">Stock Inicial</span>
                    </div>
                    <p className="text-xl font-bold text-content">
                      {diaActivo.stockInicial.reduce((sum, s) => sum + s.cantidad, 0)}
                    </p>
                    <p className="text-xs text-dim">
                      {diaActivo.stockInicial.length} productos
                    </p>
                  </div>

                  <div className="bg-surface rounded-lg p-3 border border-ok/20">
                    <div className="flex items-center gap-2 mb-1">
                      <ShoppingCart className="w-4 h-4 text-brand" />
                      <span className="text-xs text-dim">Órdenes</span>
                    </div>
                    <p className="text-xl font-bold text-content">
                      {diaActivo.ventasRef.length}
                    </p>
                    <p className="text-xs text-dim">ventas realizadas</p>
                  </div>

                  <div className="bg-surface rounded-lg p-3 border border-ok/20">
                    <div className="flex items-center gap-2 mb-1">
                      <DollarSign className="w-4 h-4 text-ok" />
                      <span className="text-xs text-dim">Total Ventas</span>
                    </div>
                    <p className="text-xl font-bold text-ok">
                      ${diaActivo.ventasRef.reduce((sum, v) => sum + v.total, 0).toFixed(2)}
                    </p>
                    <p className="text-xs text-dim">del día</p>
                  </div>

                  <div className="bg-surface rounded-lg p-3 border border-ok/20">
                    <div className="flex items-center gap-2 mb-1">
                      <TrendingUp className="w-4 h-4 text-brand" />
                      <span className="text-xs text-dim">Movimientos</span>
                    </div>
                    <p className="text-xl font-bold text-content">
                      {diaActivo.movimientos.length}
                    </p>
                    <p className="text-xs text-dim">ajustes</p>
                  </div>
                </div>
              </div>
            </Card>

            {/* Stock del día */}
            <Card>
              <div className="p-4">
                <h3 className="text-lg font-semibold text-content mb-3">
                  Stock del Día
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-line">
                        <th className="text-left py-2 px-3 text-sm font-semibold text-dim">Producto</th>
                        <th className="text-right py-2 px-3 text-sm font-semibold text-dim">Inicial</th>
                        <th className="text-right py-2 px-3 text-sm font-semibold text-dim">Actual</th>
                        <th className="text-right py-2 px-3 text-sm font-semibold text-dim">Vendido</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        // Maps O(1) para evitar find() por cada fila
                        const productoMap = new Map(productos.map(p => [p.id, p]));
                        const stockActualMap = new Map(
                          (diaActivo.stockActual || []).map(s => [s.productId, s])
                        );
                        const stockInicialIds = new Set(diaActivo.stockInicial.map(i => i.productId));

                        return (
                          <>
                            {diaActivo.stockInicial.map(item => {
                              const producto = productoMap.get(item.productId);
                              const stockActualItem = stockActualMap.get(item.productId);
                              const cantidadActual = stockActualItem?.cantidad ?? item.cantidad;
                              const cantidadVendida = item.cantidad - cantidadActual;

                              return (
                                <tr key={item.productId} className="border-b border-line">
                                  <td className="py-2 px-3 text-sm text-dim">
                                    {producto?.name || item.productId}
                                  </td>
                                  <td className="py-2 px-3 text-sm text-dim text-right">
                                    {item.cantidad}
                                  </td>
                                  <td className={`py-2 px-3 text-sm font-medium text-right ${
                                    cantidadActual < 0 ? 'text-danger' :
                                    cantidadActual === 0 ? 'text-accent' : 'text-ok'
                                  }`}>
                                    {cantidadActual}
                                  </td>
                                  <td className="py-2 px-3 text-sm font-medium text-brand text-right">
                                    {cantidadVendida > 0 ? `-${cantidadVendida}` : '0'}
                                  </td>
                                </tr>
                              );
                            })}
                            {/* Productos vendidos que no estaban en stock inicial */}
                            {(diaActivo.stockActual || [])
                              .filter(s => !stockInicialIds.has(s.productId))
                              .map(item => {
                                const producto = productoMap.get(item.productId);
                                return (
                                  <tr key={item.productId} className="border-b border-line bg-danger/5">
                                    <td className="py-2 px-3 text-sm text-dim">
                                      {producto?.name || item.productId}
                                      <span className="ml-2 text-xs text-danger">(sin stock inicial)</span>
                                    </td>
                                    <td className="py-2 px-3 text-sm text-dim text-right">0</td>
                                    <td className="py-2 px-3 text-sm font-medium text-danger text-right">
                                      {item.cantidad}
                                    </td>
                                    <td className="py-2 px-3 text-sm font-medium text-brand text-right">
                                      {Math.abs(item.cantidad)}
                                    </td>
                                  </tr>
                                );
                              })}
                          </>
                        );
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            </Card>
          </>
        ) : (
          /* ==================== CONFIGURAR APERTURA ==================== */
          <>
            {/* Instrucciones */}
            <Card className="bg-accent/10 border-accent/20">
              <div className="p-4">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-accent/20 rounded-full flex items-center justify-center">
                    <Lock className="w-5 h-5 text-accent" />
                  </div>
                  <div>
                    <h2 className="font-bold text-content">Caja Cerrada</h2>
                    <p className="text-sm text-accent">
                      Selecciona los productos con el checkbox y define las cantidades para abrir la caja
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => toggleTodos(true)}
                    className="text-xs"
                  >
                    <CheckSquare className="w-3 h-3 mr-1" />
                    Seleccionar Todos
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => toggleTodos(false)}
                    className="text-xs"
                  >
                    <Square className="w-3 h-3 mr-1" />
                    Deseleccionar Todos
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setProductosTabla(prev =>
                        prev.map(p => ({
                          ...p,
                          seleccionado: true,
                          cantidadSeleccionada: p.stockGeneral,
                        }))
                      );
                    }}
                    className="text-xs bg-elevated border-line text-dim hover:bg-elevated"
                  >
                    <Package className="w-3 h-3 mr-1" />
                    Cargar Todo el Stock
                  </Button>
                </div>
              </div>
            </Card>

            {/* Resumen de selección */}
            <Card className="bg-elevated border-line">
              <div className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap gap-6">
                    <div>
                      <p className="text-xs text-brand font-medium">Productos</p>
                      <p className="text-2xl font-bold text-content">{totales.productos}</p>
                    </div>
                    <div>
                      <p className="text-xs text-brand font-medium">Unidades</p>
                      <p className="text-2xl font-bold text-content">{totales.unidades}</p>
                    </div>
                    <div>
                      <p className="text-xs text-brand font-medium">Valor Estimado</p>
                      <p className="text-2xl font-bold text-content">${totales.valorEstimado.toFixed(2)}</p>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={handleGuardarPlantilla}
                      disabled={guardandoPlantilla || totales.productos === 0}
                      className="flex items-center gap-2"
                    >
                      {guardandoPlantilla ? (
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-dim" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      <span className="hidden sm:inline">Guardar Plantilla</span>
                    </Button>
                    <Button
                      onClick={handleAbrirDia}
                      disabled={abriendo || totales.productos === 0}
                      className="bg-ok hover:bg-ok/80 text-white flex items-center gap-2"
                    >
                      {abriendo ? (
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                      ) : (
                        <Unlock className="w-4 h-4" />
                      )}
                      <span>Abrir Caja</span>
                    </Button>
                  </div>
                </div>
              </div>
            </Card>

            {/* Tabla de productos */}
            <Card>
              <div className="p-4">
                {/* Buscador y acciones */}
                <div className="mb-4 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                  <div className="relative w-full sm:max-w-md">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-dim w-4 h-4" />
                    <Input
                      type="text"
                      placeholder="Buscar productos..."
                      value={globalFilter}
                      onChange={e => setGlobalFilter(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                  <div className="text-sm text-dim">
                    <span className="font-medium text-brand">{productosTabla.filter(p => p.seleccionado).length}</span> de {productosTabla.length} seleccionados
                  </div>
                </div>

                {/* Lista de productos con checkboxes grandes */}
                <div className="space-y-2 max-h-[60vh] overflow-y-auto">
                  {table.getRowModel().rows.length === 0 ? (
                    <div className="py-8 text-center">
                      <Package className="w-12 h-12 text-dim mx-auto mb-3" />
                      <p className="text-dim font-medium">No hay productos con stock disponible</p>
                      <p className="text-dim text-sm mt-1">
                        Agrega stock a los productos desde el <Link href={PRIVATE_ROUTES.ALMACEN_GENERAL} className="text-brand hover:underline">Almacén General</Link> o verifica que los productos tengan stock asignado.
                      </p>
                    </div>
                  ) : (
                    table.getRowModel().rows.map(row => (
                      <div
                        key={row.id}
                        className={`p-3 rounded-lg border-2 transition-all cursor-pointer ${
                          row.original.seleccionado
                            ? 'border-brand bg-elevated'
                            : 'border-line bg-surface hover:border-line hover:bg-elevated'
                        }`}
                        onClick={() => toggleSeleccion(row.original.id)}
                      >
                        <div className="flex items-center gap-3">
                          {/* Checkbox grande */}
                          <div
                            className={`w-6 h-6 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                              row.original.seleccionado
                                ? 'bg-brand border-brand'
                                : 'border-line bg-surface'
                            }`}
                          >
                            {row.original.seleccionado && (
                              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                            )}
                          </div>

                          {/* Info del producto */}
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-content truncate">{row.original.nombre}</p>
                            <p className="text-xs text-dim">
                              Stock disponible: <span className="font-medium text-dim">{row.original.stockGeneral}</span> • ${row.original.precio.toFixed(2)}
                            </p>
                          </div>

                          {/* Control de cantidad */}
                          <div
                            className="flex items-center gap-1"
                            onClick={e => e.stopPropagation()}
                          >
                            <button
                              onClick={() => actualizarCantidad(row.original.id, row.original.cantidadSeleccionada - 1)}
                              disabled={row.original.cantidadSeleccionada === 0}
                              className="w-8 h-8 rounded-lg bg-elevated hover:bg-elevated disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <input
                              type="number"
                              value={row.original.cantidadSeleccionada}
                              onChange={e => actualizarCantidad(row.original.id, parseInt(e.target.value) || 0)}
                              className="w-14 text-center border border-line rounded-lg py-1.5 text-sm font-medium focus:ring-2 focus:ring-brand focus:border-transparent"
                              min={0}
                              max={row.original.stockGeneral}
                            />
                            <button
                              onClick={() => actualizarCantidad(row.original.id, row.original.cantidadSeleccionada + 1)}
                              disabled={row.original.cantidadSeleccionada >= row.original.stockGeneral}
                              className="w-8 h-8 rounded-lg bg-elevated hover:bg-elevated disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => actualizarCantidad(row.original.id, row.original.stockGeneral)}
                              className="ml-1 px-2 py-1 text-xs text-brand hover:text-content font-medium bg-elevated rounded hover:bg-elevated transition-colors"
                            >
                              Max
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Info de la lista */}
                <div className="mt-3 pt-3 border-t border-line text-sm text-dim">
                  Mostrando {table.getRowModel().rows.length} de {productosTabla.length} productos
                </div>
              </div>
            </Card>
          </>
        )}
      </div>

      {/* Modal Cerrar Día */}
      <Modal isOpen={showCerrarModal} onClose={() => setShowCerrarModal(false)}>
        <div className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 bg-danger/15 rounded-full flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-danger" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-content">Cerrar Caja</h2>
              <p className="text-sm text-dim">
                Esta acción no se puede deshacer
              </p>
            </div>
          </div>

          {diaActivo && (
            <div className="bg-elevated rounded-lg p-4 mb-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-dim">Hora apertura:</span>
                <span className="font-medium">
                  {formatTime(diaActivo.horaApertura)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dim">Productos iniciales:</span>
                <span className="font-medium">
                  {diaActivo.stockInicial.reduce((sum, s) => sum + s.cantidad, 0)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dim">Órdenes realizadas:</span>
                <span className="font-medium">{diaActivo.ventasRef.length}</span>
              </div>
              <div className="flex justify-between text-sm border-t pt-2 mt-2">
                <span className="text-content font-medium">Total ventas:</span>
                <span className="font-bold text-ok">
                  ${diaActivo.ventasRef.reduce((sum, v) => sum + v.total, 0).toFixed(2)}
                </span>
              </div>
            </div>
          )}

          <p className="text-sm text-dim mb-4">
            Al cerrar la caja se calculará el stock final y se generará el resumen del día.
          </p>

          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => setShowCerrarModal(false)}
              className="flex-1"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleCerrarDia}
              disabled={cerrando}
              className="flex-1 bg-danger hover:bg-danger/80 text-white"
            >
              {cerrando ? (
                <div className="flex items-center gap-2">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                  Cerrando...
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4" />
                  Cerrar Caja
                </div>
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
