'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { Trash2, Plus, ShieldCheck, X } from 'lucide-react';
import { useAddAdditionalNote, useCancelOrderWithPin } from '@/hooks/useOrders';
import type { Order } from '@/modelTypes/order';

interface Props {
  order: Order;
  onCancelled?: () => void;
}

interface AdditionalNote {
  text: string;
  createdAt: string | Date;
  authorName?: string;
}

export default function OrderActionsPanel({ order, onCancelled }: Props) {
  const { data: session } = useSession();
  const addNoteMut = useAddAdditionalNote();
  const cancelMut = useCancelOrderWithPin();

  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteText, setNoteText] = useState('');

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [pin, setPin] = useState('');
  const [reason, setReason] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const additionalNotes = ((order as Order & { additionalNotes?: AdditionalNote[] })
    .additionalNotes ?? []) as AdditionalNote[];

  const userId = (session?.user as { id?: string } | undefined)?.id;
  const userName = session?.user?.name ?? undefined;

  const submitNote = async () => {
    const text = noteText.trim();
    if (!text) return;
    try {
      await addNoteMut.mutateAsync({
        orderId: order.id,
        text,
        authorId: userId,
        authorName: userName,
      });
      setNoteText('');
      setShowNoteForm(false);
    } catch {
      alert('No se pudo agregar la nota');
    }
  };

  const submitCancel = async () => {
    setPinError(null);
    if (!pin.trim()) {
      setPinError('PIN requerido');
      return;
    }
    try {
      await cancelMut.mutateAsync({
        orderId: order.id,
        pin: pin.trim(),
        reason: reason.trim() || undefined,
        userId,
        userName,
      });
      setShowDeleteModal(false);
      setPin('');
      setReason('');
      onCancelled?.();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      setPinError(message.includes('400') ? 'PIN invalido' : message);
    }
  };

  const formatDate = (d: string | Date) => {
    try {
      return new Date(d).toLocaleString('es-VE', {
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <div className="rounded-lg border border-stone-700 bg-stone-900 p-4 space-y-4">
      {/* Notas adicionales */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-amber-400">Notas adicionales</h3>
          <button
            type="button"
            onClick={() => setShowNoteForm((v) => !v)}
            className="flex items-center gap-1 text-xs text-amber-500 hover:text-amber-400"
          >
            {showNoteForm ? <X size={14} /> : <Plus size={14} />}
            {showNoteForm ? 'Cancelar' : 'Agregar nota'}
          </button>
        </div>

        {order.notes && (
          <div className="bg-stone-800 rounded p-2 mb-2 text-sm text-stone-200">
            <span className="text-xs text-amber-400 font-bold">Nota original:</span>
            <p className="mt-1 whitespace-pre-wrap">{order.notes}</p>
          </div>
        )}

        {additionalNotes.map((n, idx) => (
          <div key={idx} className="bg-stone-800 rounded p-2 mb-2 text-sm text-stone-200">
            <div className="flex items-center justify-between text-xs">
              <span className="text-amber-400 font-bold">Nota {idx + 1}</span>
              <span className="text-stone-400">
                {n.authorName ? `${n.authorName} · ` : ''}
                {formatDate(n.createdAt)}
              </span>
            </div>
            <p className="mt-1 whitespace-pre-wrap">{n.text}</p>
          </div>
        ))}

        {!order.notes && additionalNotes.length === 0 && !showNoteForm && (
          <p className="text-xs text-stone-500 italic">Sin notas</p>
        )}

        {showNoteForm && (
          <div className="mt-2 space-y-2">
            <textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Escribe una nota adicional..."
              rows={3}
              className="w-full bg-stone-800 border border-stone-700 rounded p-2 text-sm text-stone-100 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={submitNote}
              disabled={addNoteMut.isPending || !noteText.trim()}
              className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-stone-900 font-semibold py-2 rounded text-sm"
            >
              {addNoteMut.isPending ? 'Guardando...' : 'Guardar nota'}
            </button>
          </div>
        )}
      </div>

      {/* Eliminar orden */}
      <div className="border-t border-stone-700 pt-3">
        <button
          type="button"
          onClick={() => setShowDeleteModal(true)}
          className="w-full flex items-center justify-center gap-2 bg-red-900/50 hover:bg-red-900/70 border border-red-800 text-red-300 py-2 rounded text-sm"
        >
          <Trash2 size={16} />
          Eliminar orden (requiere PIN admin)
        </button>
      </div>

      {/* Modal eliminar */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-stone-900 border border-stone-700 rounded-lg p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-stone-100 flex items-center gap-2">
                  <ShieldCheck size={20} className="text-amber-500" />
                  Eliminar orden
                </h3>
                <p className="text-xs text-stone-400 mt-1">
                  La orden quedara cancelada (no se borra fisicamente). Requiere PIN de admin/manager.
                </p>
              </div>
              <button
                onClick={() => setShowDeleteModal(false)}
                className="text-stone-500 hover:text-stone-300"
              >
                <X size={20} />
              </button>
            </div>

            <div>
              <label className="block text-xs text-stone-400 mb-1">PIN admin *</label>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="****"
                className="w-full bg-stone-800 border border-stone-700 rounded p-2 text-stone-100 focus:border-amber-500 focus:outline-none"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-xs text-stone-400 mb-1">Motivo (opcional)</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ej: Cliente cancelo, error al crear..."
                className="w-full bg-stone-800 border border-stone-700 rounded p-2 text-stone-100 focus:border-amber-500 focus:outline-none"
              />
            </div>

            {pinError && (
              <div className="bg-red-900/30 border border-red-800 rounded p-2 text-sm text-red-300">
                {pinError}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 bg-stone-800 hover:bg-stone-700 text-stone-200 py-2 rounded"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={submitCancel}
                disabled={cancelMut.isPending || !pin.trim()}
                className="flex-1 bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white py-2 rounded font-semibold"
              >
                {cancelMut.isPending ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
