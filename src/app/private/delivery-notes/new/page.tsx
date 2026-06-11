'use client';
import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Send, Plus, Trash2, Store, User, ChevronLeft, Package } from 'lucide-react';
import { Button } from '@/components/shared/button/Button';
import { useToast } from '@/components/hooks/useToast';
import { useCreateDeliveryNote } from '@/hooks/useDeliveryNotes';
import { useStores } from '@/hooks/useStores';
import { useProducts } from '@/hooks/useProducts';
import { PRIVATE_ROUTES } from '@/shared/constantsRoutes/routes';
import { formatCurrency } from '@/shared/utils/currencyHelpers';

interface LineItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export default function NewDeliveryNotePage() {
  const router = useRouter();
  const toast = useToast();
  const create = useCreateDeliveryNote();
  const { data: stores = [] } = useStores();
  const { data: products = [] } = useProducts({ active: true });

  const [destType, setDestType] = useState<'internal' | 'external'>('internal');
  const [destStoreId, setDestStoreId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerRif, setCustomerRif] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [items, setItems] = useState<LineItem[]>([]);
  const [notes, setNotes] = useState('');
  const [taxPercent, setTaxPercent] = useState(16);
  const [productSearch, setProductSearch] = useState('');
  const [saving, setSaving] = useState(false);

  const filteredProducts = productSearch.length >= 2
    ? products.filter(p => p.name.toLowerCase().includes(productSearch.toLowerCase())).slice(0, 10)
    : [];

  const addItem = useCallback((product: { id?: string; _id?: string; name: string; price: number }) => {
    const productId = (product as any)._id || (product as any).id || '';
    setItems(prev => {
      const existing = prev.findIndex(i => i.productId === productId);
      if (existing >= 0) {
        const updated = [...prev];
        updated[existing].quantity += 1;
        updated[existing].total = +(updated[existing].quantity * updated[existing].unitPrice).toFixed(2);
        return updated;
      }
      return [...prev, { productId, name: product.name, quantity: 1, unitPrice: product.price, total: product.price }];
    });
    setProductSearch('');
  }, []);

  const updateItem = (idx: number, field: 'quantity' | 'unitPrice', value: number) => {
    setItems(prev => prev.map((item, i) => {
      if (i !== idx) return item;
      const updated = { ...item, [field]: value };
      updated.total = +(updated.quantity * updated.unitPrice).toFixed(2);
      return updated;
    }));
  };

  const removeItem = (idx: number) => setItems(prev => prev.filter((_, i) => i !== idx));

  const subtotal = items.reduce((s, i) => s + i.total, 0);
  const tax = +(subtotal * taxPercent / 100).toFixed(2);
  const total = +(subtotal + tax).toFixed(2);

  const handleSave = async (asDraft = true) => {
    if (items.length === 0) { toast.error({ title: 'Sin productos', description: 'Agrega al menos un producto' }); return; }
    if (destType === 'internal' && !destStoreId) { toast.error({ title: 'Sin destino', description: 'Selecciona la sucursal destino' }); return; }
    if (destType === 'external' && !customerName.trim()) { toast.error({ title: 'Sin cliente', description: 'Ingresa el nombre del cliente' }); return; }

    setSaving(true);
    try {
      const destStore = stores.find(s => s.storeId === destStoreId);
      const note = await create.mutateAsync({
        destType,
        destStoreId: destType === 'internal' ? destStoreId : undefined,
        destStoreName: destType === 'internal' ? destStore?.name : undefined,
        customerName: destType === 'external' ? customerName : undefined,
        customerRif: destType === 'external' ? customerRif : undefined,
        customerAddress: destType === 'external' ? customerAddress : undefined,
        items,
        taxPercent,
        notes: notes || undefined,
      } as any);
      toast.success({ title: 'Nota creada', description: (note as any).noteNumber });
      router.push(PRIVATE_ROUTES.DELIVERY_NOTES);
    } catch (e) {
      toast.error({ title: 'Error', description: e instanceof Error ? e.message : 'Error al crear' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated p-4">
      <div className="max-w-4xl mx-auto space-y-4">

        {/* Header */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 p-4 flex items-center gap-3">
          <button onClick={() => router.push(PRIVATE_ROUTES.DELIVERY_NOTES)}
            className="p-2 rounded-lg hover:bg-elevated text-dim hover:text-content transition-colors">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="w-9 h-9 bg-brand/20 rounded-xl flex items-center justify-center">
            <Send className="text-brand w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-content">Nueva Nota de Entrega</h1>
            <p className="text-xs text-dim">Salida desde La Soledad (Producción)</p>
          </div>
        </div>

        {/* Tipo de destino */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 p-4">
          <p className="text-sm font-semibold text-content mb-3">Tipo de Destino</p>
          <div className="flex gap-2">
            <button onClick={() => setDestType('internal')}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-medium transition-all ${
                destType === 'internal' ? 'bg-brand/15 text-brand border-brand/30' : 'bg-elevated text-dim border-line hover:text-content'
              }`}>
              <Store className="w-4 h-4" /> Sucursal Caolis
            </button>
            <button onClick={() => setDestType('external')}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-medium transition-all ${
                destType === 'external' ? 'bg-ok/15 text-ok border-ok/30' : 'bg-elevated text-dim border-line hover:text-content'
              }`}>
              <User className="w-4 h-4" /> Cliente Externo
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {destType === 'internal' ? (
              <div>
                <label className="text-xs font-semibold text-dim mb-1 block">Sucursal Destino *</label>
                <select value={destStoreId} onChange={e => setDestStoreId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-line rounded-lg bg-page text-content focus:outline-none focus:ring-2 focus:ring-brand/30">
                  <option value="">Seleccionar sucursal...</option>
                  {stores.filter(s => s.storeId !== 'la-soledad').map(s => (
                    <option key={s.storeId} value={s.storeId}>{s.name}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-dim mb-1 block">Nombre del Cliente *</label>
                  <input value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="Nombre o razón social"
                    className="w-full px-3 py-2 text-sm border border-line rounded-lg bg-page text-content focus:outline-none focus:ring-2 focus:ring-brand/30" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-dim mb-1 block">RIF / Cédula</label>
                  <input value={customerRif} onChange={e => setCustomerRif(e.target.value)} placeholder="J-12345678-0"
                    className="w-full px-3 py-2 text-sm border border-line rounded-lg bg-page text-content focus:outline-none focus:ring-2 focus:ring-brand/30" />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-dim mb-1 block">Dirección</label>
                  <input value={customerAddress} onChange={e => setCustomerAddress(e.target.value)} placeholder="Dirección de entrega"
                    className="w-full px-3 py-2 text-sm border border-line rounded-lg bg-page text-content focus:outline-none focus:ring-2 focus:ring-brand/30" />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Productos */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 p-4">
          <p className="text-sm font-semibold text-content mb-3">Productos</p>

          {/* Buscador */}
          <div className="relative mb-4">
            <input value={productSearch} onChange={e => setProductSearch(e.target.value)}
              placeholder="Buscar producto..."
              className="w-full px-3 py-2 text-sm border border-line rounded-lg bg-page text-content focus:outline-none focus:ring-2 focus:ring-brand/30" />
            {filteredProducts.length > 0 && (
              <div className="absolute z-10 w-full mt-1 bg-surface border border-line rounded-xl shadow-xl max-h-52 overflow-y-auto">
                {filteredProducts.map(p => (
                  <button key={(p as any)._id || (p as any).id} onClick={() => addItem(p)}
                    className="w-full text-left px-3 py-2.5 hover:bg-elevated text-sm flex items-center justify-between gap-2 border-b border-line/30 last:border-0">
                    <span className="text-content truncate">{p.name}</span>
                    <span className="text-ok font-semibold shrink-0">{formatCurrency(p.price)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tabla de items */}
          {items.length === 0 ? (
            <div className="text-center py-8 text-dim text-sm">
              <Package className="w-8 h-8 mx-auto mb-2 text-dim/50" />
              Busca y agrega productos
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item, idx) => (
                <div key={idx} className="flex items-center gap-3 p-3 bg-elevated/50 rounded-lg border border-line/30">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-content truncate">{item.name}</p>
                  </div>
                  <input type="number" min="0.001" step="0.001" value={item.quantity}
                    onChange={e => updateItem(idx, 'quantity', parseFloat(e.target.value) || 0)}
                    className="w-20 px-2 py-1 text-sm border border-line rounded-lg bg-page text-center" />
                  <input type="number" min="0" step="0.01" value={item.unitPrice}
                    onChange={e => updateItem(idx, 'unitPrice', parseFloat(e.target.value) || 0)}
                    className="w-24 px-2 py-1 text-sm border border-line rounded-lg bg-page text-right" />
                  <span className="w-20 text-right text-ok font-semibold text-sm">{formatCurrency(item.total)}</span>
                  <button onClick={() => removeItem(idx)} className="text-danger/60 hover:text-danger p-1 rounded">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Totales */}
          {items.length > 0 && (
            <div className="mt-4 pt-4 border-t border-line space-y-2">
              <div className="flex justify-between text-sm text-dim">
                <span>Subtotal</span><span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-sm text-dim items-center gap-2">
                <span>IVA</span>
                <div className="flex items-center gap-2">
                  <input type="number" min="0" max="30" value={taxPercent}
                    onChange={e => setTaxPercent(parseFloat(e.target.value) || 0)}
                    className="w-14 px-2 py-0.5 text-sm border border-line rounded text-center" />
                  <span>%</span>
                  <span>{formatCurrency(tax)}</span>
                </div>
              </div>
              <div className="flex justify-between font-bold text-content border-t border-line pt-2">
                <span>Total</span><span className="text-ok text-lg">{formatCurrency(total)}</span>
              </div>
            </div>
          )}
        </div>

        {/* Notas */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 p-4">
          <label className="text-xs font-semibold text-dim mb-1 block">Notas (opcional)</label>
          <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
            placeholder="Observaciones de la entrega..."
            className="w-full px-3 py-2 text-sm border border-line rounded-lg bg-page text-content focus:outline-none focus:ring-2 focus:ring-brand/30 resize-none" />
        </div>

        {/* Botones */}
        <div className="flex gap-3 justify-end pb-4">
          <Button variant="outline" onClick={() => router.push(PRIVATE_ROUTES.DELIVERY_NOTES)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={() => handleSave(true)} disabled={saving || items.length === 0}
            className="bg-brand text-white hover:bg-brand/80 flex items-center gap-2">
            {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Crear Nota
          </Button>
        </div>
      </div>
    </div>
  );
}

function RefreshCw({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
    </svg>
  );
}
