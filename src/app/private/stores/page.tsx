'use client';
import { useState } from 'react';
import { Store, Plus, Pencil, Check, X, Phone, MapPin, Hash, Globe, Building2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/shared/button/Button';
import { useToast } from '@/components/hooks/useToast';
import { useStores, useCreateStore, useUpdateStore } from '@/hooks/useStores';
import { useStoreConfig, type StoreConfig } from '@/shared/store/useStoreConfig';

const EMPTY: Partial<StoreConfig> = {
  storeId: '', name: '', legalName: '', rif: '', address: '', phone: '',
  email: '', website: '', pagoMovilPhone: '', pagoMovilCedula: '',
  pagoMovilBank: '', receiptSubtitle: '', receiptFooter: '', taxPercent: 16,
};

function StoreForm({
  initial,
  onSave,
  onCancel,
  saving,
}: {
  initial: Partial<StoreConfig>;
  onSave: (data: Partial<StoreConfig>) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [form, setForm] = useState<Partial<StoreConfig>>(initial);
  const set = (k: keyof StoreConfig, v: string | number) =>
    setForm((p) => ({ ...p, [k]: v }));

  const fields: { key: keyof StoreConfig; label: string; placeholder?: string; type?: string }[] = [
    { key: 'name',            label: 'Nombre de la tienda *',    placeholder: "Caolis Bur's Maracay" },
    { key: 'storeId',         label: 'ID único (slug) *',        placeholder: 'caolis-maracay' },
    { key: 'legalName',       label: 'Nombre legal',             placeholder: "Caolis Bur's C.A." },
    { key: 'rif',             label: 'RIF',                      placeholder: 'J-12345678-0' },
    { key: 'address',         label: 'Dirección',                placeholder: 'Av. Principal, Maracay' },
    { key: 'phone',           label: 'Teléfono',                 placeholder: '0412-364-1869' },
    { key: 'email',           label: 'Email',                    placeholder: 'info@caolis.com' },
    { key: 'website',         label: 'Website',                  placeholder: 'www.caolis.com' },
    { key: 'pagoMovilPhone',  label: 'Pago Móvil — Teléfono',   placeholder: '04121234567' },
    { key: 'pagoMovilCedula', label: 'Pago Móvil — Cédula',     placeholder: 'V12345678' },
    { key: 'pagoMovilBank',   label: 'Pago Móvil — Banco',      placeholder: 'BNC-0191' },
    { key: 'receiptSubtitle', label: 'Subtítulo del recibo',     placeholder: 'Restaurante & Bar' },
    { key: 'receiptFooter',   label: 'Pie del recibo',           placeholder: 'Gracias por su preferencia' },
    { key: 'taxPercent',      label: 'IVA %',                    placeholder: '16', type: 'number' },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {fields.map(({ key, label, placeholder, type }) => (
          <div key={key} className={key === 'storeId' || key === 'name' ? 'md:col-span-1' : ''}>
            <label className="block text-xs font-semibold text-dim mb-1">{label}</label>
            <input
              type={type ?? 'text'}
              value={(form[key] as string | number) ?? ''}
              onChange={(e) => set(key, type === 'number' ? parseFloat(e.target.value) : e.target.value)}
              placeholder={placeholder}
              disabled={key === 'storeId' && !!initial.storeId}
              className="w-full px-3 py-2 text-sm border border-line rounded-lg bg-page text-content placeholder:text-dim focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand disabled:opacity-50 disabled:bg-elevated"
            />
          </div>
        ))}
      </div>

      <div className="flex gap-2 justify-end pt-2">
        <Button variant="outline" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button
          onClick={() => onSave(form)}
          disabled={saving || !form.name?.trim() || !form.storeId?.trim()}
          className="bg-brand text-white hover:bg-brand/80 flex items-center gap-2"
        >
          {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {saving ? 'Guardando...' : 'Guardar Tienda'}
        </Button>
      </div>
    </div>
  );
}

export default function StoresPage() {
  const toast = useToast();
  const { data: stores = [], isLoading, refetch } = useStores();
  const createStore = useCreateStore();
  const updateStore = useUpdateStore();
  const { activeStore, setActiveStore, fetchStores } = useStoreConfig();

  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleCreate = async (data: Partial<StoreConfig>) => {
    try {
      await createStore.mutateAsync(data);
      toast.success({ title: 'Tienda creada', description: data.name });
      setShowCreate(false);
      fetchStores();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Error desconocido';
      toast.error({ title: 'Error al crear tienda', description: msg });
    }
  };

  const handleUpdate = async (storeId: string, data: Partial<StoreConfig>) => {
    try {
      await updateStore.mutateAsync({ storeId, data });
      toast.success({ title: 'Tienda actualizada', description: data.name });
      setEditingId(null);
      fetchStores();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Error desconocido';
      toast.error({ title: 'Error al actualizar', description: msg });
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated p-4">
      <div className="max-w-5xl mx-auto">

        {/* Header */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-4 mb-4 flex items-center gap-4">
          <div className="w-10 h-10 bg-brand/20 rounded-xl flex items-center justify-center">
            <Store className="text-brand w-5 h-5" />
          </div>
          <div className="flex-1">
            <h1 className="text-lg font-bold text-content">Tiendas / Sucursales</h1>
            <p className="text-xs text-dim">{stores.length} tienda{stores.length !== 1 ? 's' : ''} registrada{stores.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} className="h-8">
              <RefreshCw className="w-3.5 h-3.5 sm:mr-1.5" />
              <span className="hidden sm:inline">Actualizar</span>
            </Button>
            <Button
              size="sm"
              onClick={() => { setShowCreate(true); setEditingId(null); }}
              className="h-8 bg-brand text-white hover:bg-brand/80 flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Nueva Tienda
            </Button>
          </div>
        </div>

        {/* Formulario de creación */}
        {showCreate && (
          <div className="bg-surface/90 border border-brand/30 rounded-xl shadow-sm p-5 mb-4">
            <h2 className="text-sm font-bold text-content mb-4 flex items-center gap-2">
              <Plus className="w-4 h-4 text-brand" /> Nueva Tienda
            </h2>
            <StoreForm
              initial={{ ...EMPTY }}
              onSave={handleCreate}
              onCancel={() => setShowCreate(false)}
              saving={createStore.isPending}
            />
          </div>
        )}

        {/* Lista de tiendas */}
        {isLoading ? (
          <div className="flex justify-center py-12">
            <RefreshCw className="w-6 h-6 animate-spin text-brand" />
          </div>
        ) : stores.length === 0 ? (
          <div className="bg-surface rounded-xl border border-line p-12 text-center">
            <Store className="w-12 h-12 text-dim mx-auto mb-3" />
            <p className="text-content font-medium">No hay tiendas registradas</p>
            <p className="text-dim text-sm mt-1">Crea la primera tienda con el botón de arriba.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {stores.map((store) => {
              const isActive = activeStore.storeId === store.storeId;
              const isEditing = editingId === store.storeId;

              return (
                <div
                  key={store.storeId}
                  className={`bg-surface/90 rounded-xl border shadow-sm overflow-hidden transition-all ${
                    isActive ? 'border-brand/40' : 'border-line/50'
                  }`}
                >
                  {/* Cabecera de la tarjeta */}
                  <div className="p-4 flex items-center gap-4">
                    {/* Avatar inicial */}
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-base shrink-0 ${
                      isActive ? 'bg-brand text-white' : 'bg-elevated text-dim'
                    }`}>
                      {store.name.charAt(0).toUpperCase()}
                    </div>

                    {/* Info principal */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-content">{store.name}</span>
                        <span className="text-[10px] font-mono bg-elevated px-2 py-0.5 rounded text-dim">
                          {store.storeId}
                        </span>
                        {isActive && (
                          <span className="text-[10px] bg-brand/15 text-brand px-2 py-0.5 rounded-full font-semibold border border-brand/30">
                            Activa
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4 mt-1 flex-wrap">
                        {store.address && (
                          <span className="text-xs text-dim flex items-center gap-1">
                            <MapPin className="w-3 h-3" />{store.address}
                          </span>
                        )}
                        {store.phone && (
                          <span className="text-xs text-dim flex items-center gap-1">
                            <Phone className="w-3 h-3" />{store.phone}
                          </span>
                        )}
                        {store.rif && (
                          <span className="text-xs text-dim flex items-center gap-1">
                            <Hash className="w-3 h-3" />{store.rif}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Acciones */}
                    <div className="flex items-center gap-2 shrink-0">
                      {!isActive && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => { setActiveStore(store); fetchStores(); }}
                          className="text-xs h-7 text-brand border-brand/30"
                        >
                          Activar
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingId(isEditing ? null : store.storeId)}
                        className="h-7 w-7 p-0"
                      >
                        {isEditing ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                      </Button>
                    </div>
                  </div>

                  {/* Panel de edición expandible */}
                  {isEditing && (
                    <div className="border-t border-line px-4 py-4 bg-elevated/40">
                      <StoreForm
                        initial={store}
                        onSave={(data) => handleUpdate(store.storeId, data)}
                        onCancel={() => setEditingId(null)}
                        saving={updateStore.isPending}
                      />
                    </div>
                  )}

                  {/* Footer: datos Pago Móvil */}
                  {!isEditing && (store.pagoMovilPhone || store.pagoMovilCedula) && (
                    <div className="border-t border-line/50 px-4 py-2 bg-elevated/30 flex items-center gap-4 flex-wrap">
                      <span className="text-[10px] font-semibold text-dim uppercase tracking-wider">Pago Móvil:</span>
                      {store.pagoMovilBank && <span className="text-xs text-dim">{store.pagoMovilBank}</span>}
                      {store.pagoMovilPhone && <span className="text-xs text-dim">{store.pagoMovilPhone}</span>}
                      {store.pagoMovilCedula && <span className="text-xs text-dim">{store.pagoMovilCedula}</span>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
