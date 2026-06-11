'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Send, Plus, RefreshCw, CheckCircle, Clock, Truck, XCircle, FileText, Store, User } from 'lucide-react';
import { Button } from '@/components/shared/button/Button';
import { useToast } from '@/components/hooks/useToast';
import { useDeliveryNotes, useConfirmDeliveryNote, useDeliverDeliveryNote, useCancelDeliveryNote, useGenerateDeliveryNoteInvoice } from '@/hooks/useDeliveryNotes';
import { DeliveryNote } from '@/modelTypes/deliveryNote';
import { PRIVATE_ROUTES } from '@/shared/constantsRoutes/routes';
import { formatCurrency } from '@/shared/utils/currencyHelpers';

const STATUS_CONFIG = {
  draft:     { label: 'Borrador',   color: 'bg-dim/15 text-dim border-line',           icon: Clock },
  confirmed: { label: 'Confirmada', color: 'bg-brand/15 text-brand border-brand/30',   icon: CheckCircle },
  delivered: { label: 'Entregada',  color: 'bg-ok/15 text-ok border-ok/30',             icon: Truck },
  cancelled: { label: 'Cancelada',  color: 'bg-danger/15 text-danger border-danger/30', icon: XCircle },
};

export default function DeliveryNotesPage() {
  const router = useRouter();
  const toast = useToast();
  const { data: notes = [], isLoading, refetch } = useDeliveryNotes();
  const confirm = useConfirmDeliveryNote();
  const deliver = useDeliverDeliveryNote();
  const cancel = useCancelDeliveryNote();
  const genInvoice = useGenerateDeliveryNoteInvoice();

  const handleAction = async (action: 'confirm' | 'deliver' | 'cancel' | 'invoice', note: DeliveryNote) => {
    try {
      if (action === 'confirm') {
        await confirm.mutateAsync(note._id || note.id);
        toast.success({ title: 'Confirmada', description: 'Stock descontado del almacén' });
      } else if (action === 'deliver') {
        await deliver.mutateAsync(note._id || note.id);
        toast.success({ title: 'Entregada', description: 'Nota marcada como entregada' });
      } else if (action === 'cancel') {
        await cancel.mutateAsync(note._id || note.id);
        toast.success({ title: 'Cancelada', description: 'Stock revertido si aplica' });
      } else if (action === 'invoice') {
        const result = await genInvoice.mutateAsync(note._id || note.id);
        toast.success({ title: 'Factura generada', description: 'La factura fue creada exitosamente' });
      }
    } catch (e) {
      toast.error({ title: 'Error', description: e instanceof Error ? e.message : 'Error desconocido' });
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated p-4">
      <div className="max-w-6xl mx-auto">

        {/* Header */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-4 mb-4 flex items-center gap-4">
          <div className="w-10 h-10 bg-brand/20 rounded-xl flex items-center justify-center">
            <Send className="text-brand w-5 h-5" />
          </div>
          <div className="flex-1">
            <h1 className="text-lg font-bold text-content">Notas de Entrega</h1>
            <p className="text-xs text-dim">Salidas de almacén — La Soledad (Producción)</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} className="h-8">
              <RefreshCw className="w-3.5 h-3.5 sm:mr-1.5" />
              <span className="hidden sm:inline">Actualizar</span>
            </Button>
            <Button size="sm" onClick={() => router.push(PRIVATE_ROUTES.DELIVERY_NOTES_NEW)}
              className="h-8 bg-brand text-white hover:bg-brand/80 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              Nueva Nota
            </Button>
          </div>
        </div>

        {/* Lista */}
        {isLoading ? (
          <div className="flex justify-center py-12"><RefreshCw className="w-6 h-6 animate-spin text-brand" /></div>
        ) : notes.length === 0 ? (
          <div className="bg-surface rounded-xl border border-line p-12 text-center">
            <Send className="w-12 h-12 text-dim mx-auto mb-3" />
            <p className="text-content font-medium">No hay notas de entrega</p>
            <p className="text-dim text-sm mt-1">Crea la primera nota con el botón de arriba.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {notes.map((note) => {
              const cfg = STATUS_CONFIG[note.status] ?? STATUS_CONFIG.draft;
              const Icon = cfg.icon;
              return (
                <div key={note._id || note.id}
                  className="bg-surface/90 rounded-xl border border-line/50 shadow-sm overflow-hidden">
                  <div className="p-4 flex items-center gap-4">

                    {/* Número y estado */}
                    <div className="shrink-0">
                      <div className="font-mono font-bold text-content text-sm">{note.noteNumber}</div>
                      <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${cfg.color}`}>
                        <Icon className="w-3 h-3" />
                        {cfg.label}
                      </span>
                    </div>

                    {/* Destino */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 text-sm text-content font-medium">
                        {note.destType === 'internal'
                          ? <><Store className="w-3.5 h-3.5 text-brand shrink-0" />{note.destStoreName || note.destStoreId}</>
                          : <><User className="w-3.5 h-3.5 text-ok shrink-0" />{note.customerName || 'Cliente externo'}</>
                        }
                      </div>
                      <div className="text-xs text-dim mt-0.5">
                        {note.items.length} producto{note.items.length !== 1 ? 's' : ''} ·{' '}
                        {new Date(note.createdAt).toLocaleDateString('es-VE')}
                      </div>
                    </div>

                    {/* Total */}
                    <div className="text-right shrink-0">
                      <div className="font-bold text-ok text-sm">{formatCurrency(note.total)}</div>
                      <div className="text-[10px] text-dim">{note.currency}</div>
                    </div>

                    {/* Acciones */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button variant="outline" size="sm" className="h-7"
                        onClick={() => router.push(PRIVATE_ROUTES.DELIVERY_NOTE_DETAIL(note._id || note.id))}>
                        <FileText className="w-3.5 h-3.5" />
                      </Button>
                      {note.status === 'draft' && (
                        <Button size="sm" className="h-7 bg-brand text-white text-xs"
                          onClick={() => handleAction('confirm', note)}>
                          Confirmar
                        </Button>
                      )}
                      {note.status === 'confirmed' && (
                        <>
                          <Button size="sm" className="h-7 bg-ok text-white text-xs"
                            onClick={() => handleAction('deliver', note)}>
                            Entregar
                          </Button>
                          {!note.invoiceId && (
                            <Button variant="outline" size="sm" className="h-7 text-xs"
                              onClick={() => handleAction('invoice', note)}>
                              Facturar
                            </Button>
                          )}
                        </>
                      )}
                      {['draft', 'confirmed'].includes(note.status) && (
                        <Button variant="outline" size="sm" className="h-7 text-danger border-danger/30 text-xs"
                          onClick={() => handleAction('cancel', note)}>
                          Cancelar
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
