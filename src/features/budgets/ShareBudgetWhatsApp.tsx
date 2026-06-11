'use client';

import { useState } from 'react';
import { Button } from '@/components/shared/button/Button';
import { Loader2, MessageCircle } from 'lucide-react';
import { Budget } from '@/modelTypes/budget';
import { BudgetStatusEnum } from '@/shared/types/enumShared';
import { generateBudgetPDF } from '@/shared/utils/pdfGenerator';
import { convertFirebaseDate } from '@/shared/utils/dateHelpers';
import { useUpdateBudgetStatus } from '@/hooks/useBudgets';

interface ShareBudgetWhatsAppProps {
  budget: Budget;
  onStatusChange?: (newStatus: BudgetStatusEnum) => void;
}

function formatDateVE(date: Date | string | unknown): string {
  const d = date instanceof Date ? date : convertFirebaseDate(date as Date);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Caracas',
  });
}

function buildMessage(budget: Budget): string {
  const lines: string[] = [];

  lines.push(`*Presupuesto ${budget.budgetNumber}*`);
  lines.push(`*Caolis POS*`);
  lines.push('');
  lines.push(`Evento: *${budget.eventName}*`);
  if (budget.eventDate) {
    lines.push(`Fecha: ${formatDateVE(budget.eventDate)}`);
  }
  if (budget.eventGuests) {
    lines.push(`Invitados: ${budget.eventGuests}`);
  }
  lines.push('');
  lines.push('*Detalle:*');

  for (const item of budget.items) {
    lines.push(`  ${item.quantity}x ${item.name} — $${item.total.toFixed(2)}`);
  }

  lines.push('');
  lines.push(`Subtotal: $${budget.subtotal.toFixed(2)}`);
  if (budget.serviceCharge > 0) {
    lines.push(`Servicio (10%): $${budget.serviceCharge.toFixed(2)}`);
  }
  if (budget.discount > 0) {
    const discountLabel = budget.discountType === 'percentage'
      ? `Descuento (${budget.discountValue}%)`
      : 'Descuento';
    lines.push(`${discountLabel}: -$${budget.discount.toFixed(2)}`);
  }
  lines.push(`*Total: $${budget.total.toFixed(2)}*`);

  if (budget.validUntil) {
    lines.push('');
    lines.push(`Valido hasta: ${formatDateVE(budget.validUntil)}`);
  }

  if (budget.notes) {
    lines.push('');
    lines.push(`Notas: ${budget.notes}`);
  }

  return lines.join('\n');
}

function formatPhone(phone: string | undefined): string {
  let waPhone = (phone || '').replace(/[\s\-()]/g, '');
  if (waPhone.startsWith('0')) {
    waPhone = '58' + waPhone.slice(1);
  } else if (!waPhone.startsWith('+') && !waPhone.startsWith('58')) {
    waPhone = '58' + waPhone;
  }
  return waPhone.replace('+', '');
}

function updateStatusToSent(budget: Budget, updateMutation: ReturnType<typeof useUpdateBudgetStatus>, onStatusChange?: (s: BudgetStatusEnum) => void) {
  if (budget.status !== BudgetStatusEnum.DRAFT) return;
  updateMutation.mutate(
    { id: budget.id, status: BudgetStatusEnum.SENT },
    {
      onSuccess: () => {
        onStatusChange?.(BudgetStatusEnum.SENT);
      },
    }
  );
}

export default function ShareBudgetWhatsApp({
  budget,
  onStatusChange,
}: ShareBudgetWhatsAppProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const updateBudgetStatus = useUpdateBudgetStatus();

  const handleShare = async () => {
    setIsGenerating(true);
    try {
      // Generar PDF con estado "Enviado" si esta en borrador
      const budgetForPdf = budget.status === BudgetStatusEnum.DRAFT
        ? { ...budget, status: BudgetStatusEnum.SENT }
        : budget;

      const doc = generateBudgetPDF(budgetForPdf);
      const pdfBlob = doc.output('blob');
      const fileName = `presupuesto-${budget.budgetNumber}.pdf`;
      const message = buildMessage(budgetForPdf);

      // Web Share API: adjunta PDF + mensaje de texto
      if (navigator.share && navigator.canShare) {
        const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
        const shareData = {
          files: [file],
          title: `Presupuesto ${budget.budgetNumber}`,
          text: message,
        };

        if (navigator.canShare(shareData)) {
          await navigator.share(shareData);
          updateStatusToSent(budget, updateBudgetStatus, onStatusChange);
          return;
        }
      }

      // Fallback desktop: descargar PDF + abrir WhatsApp con mensaje
      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);

      const waPhone = formatPhone(budget.customerPhone);
      const encoded = encodeURIComponent(message + '\n\n_El PDF ha sido descargado, por favor adjuntelo a este chat._');
      const waUrl = waPhone
        ? `https://wa.me/${waPhone}?text=${encoded}`
        : `https://wa.me/?text=${encoded}`;

      window.open(waUrl, '_blank');
      updateStatusToSent(budget, updateBudgetStatus, onStatusChange);
    } catch {
      alert('Error al generar el PDF para compartir');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleShare}
      disabled={isGenerating}
      className="border-ok text-ok hover:bg-ok/10"
    >
      {isGenerating ? (
        <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
      ) : (
        <MessageCircle className="w-4 h-4 mr-1.5" />
      )}
      {isGenerating ? 'Generando...' : 'Enviar WhatsApp'}
    </Button>
  );
}
