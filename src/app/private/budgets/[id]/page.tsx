'use client';
import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  FileText,
  Download,
  Pencil,
  Users,
  Calendar,
  Mail,
  Phone,
  ClipboardList,
  ChevronDown,
  Send,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  StickyNote,
  Receipt,
} from 'lucide-react';

import { Budget } from '@/modelTypes/budget';
import { BudgetStatusEnum } from '@/shared/types/enumShared';
import { useBudget, useUpdateBudget } from '@/hooks/useBudgets';
import { PRIVATE_ROUTES } from '@/shared/constantsRoutes/routes';
import { Button } from '@/components/shared/button/Button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/shared/card/card';
import { Badge, BadgeVariant } from '@/components/shared/badge/badge';
import { convertFirebaseDate } from '@/shared/utils/dateHelpers';
import { downloadBudgetPDF, downloadAcuseRecibo } from '@/shared/utils/pdfGenerator';
import { useToast } from '@/components/hooks/useToast';
import ShareBudgetWhatsApp from '@/features/budgets/ShareBudgetWhatsApp';
import GenerateInvoiceModal from '@/features/budgets/GenerateInvoiceModal';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('es-VE', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
}

function formatDateVE(date: Date | string | undefined): string {
  if (!date) return '—';
  const d = convertFirebaseDate(date);
  return d.toLocaleDateString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Caracas',
  });
}

interface StatusConfig {
  label: string;
  variant: BadgeVariant;
  icon: React.ReactNode;
}

const STATUS_CONFIG: Record<BudgetStatusEnum, StatusConfig> = {
  [BudgetStatusEnum.DRAFT]: {
    label: 'Borrador',
    variant: 'secondary',
    icon: <Clock className="w-3 h-3" />,
  },
  [BudgetStatusEnum.SENT]: {
    label: 'Enviado',
    variant: 'info',
    icon: <Send className="w-3 h-3" />,
  },
  [BudgetStatusEnum.APPROVED]: {
    label: 'Aprobado',
    variant: 'success',
    icon: <CheckCircle className="w-3 h-3" />,
  },
  [BudgetStatusEnum.REJECTED]: {
    label: 'Rechazado',
    variant: 'destructive',
    icon: <XCircle className="w-3 h-3" />,
  },
  [BudgetStatusEnum.EXPIRED]: {
    label: 'Vencido',
    variant: 'warning',
    icon: <AlertTriangle className="w-3 h-3" />,
  },
};

function getStatusBadge(status: BudgetStatusEnum) {
  const config = STATUS_CONFIG[status];
  return (
    <Badge variant={config.variant} className="flex items-center gap-1">
      {config.icon}
      {config.label}
    </Badge>
  );
}

// ─── Status transition logic ──────────────────────────────────────────────────

interface StatusTransition {
  target: BudgetStatusEnum;
  label: string;
  icon: React.ReactNode;
  variant: 'default' | 'outline' | 'ghost' | 'destructive';
}

function getAvailableTransitions(current: BudgetStatusEnum): StatusTransition[] {
  const transitions: StatusTransition[] = [];

  switch (current) {
    case BudgetStatusEnum.DRAFT:
      transitions.push({
        target: BudgetStatusEnum.SENT,
        label: 'Marcar como Enviado',
        icon: <Send className="w-3.5 h-3.5" />,
        variant: 'default',
      });
      break;
    case BudgetStatusEnum.SENT:
      transitions.push(
        {
          target: BudgetStatusEnum.APPROVED,
          label: 'Aprobar',
          icon: <CheckCircle className="w-3.5 h-3.5" />,
          variant: 'default',
        },
        {
          target: BudgetStatusEnum.REJECTED,
          label: 'Rechazar',
          icon: <XCircle className="w-3.5 h-3.5" />,
          variant: 'destructive',
        },
      );
      break;
    case BudgetStatusEnum.APPROVED:
      transitions.push({
        target: BudgetStatusEnum.EXPIRED,
        label: 'Marcar como Vencido',
        icon: <AlertTriangle className="w-3.5 h-3.5" />,
        variant: 'outline',
      });
      break;
    case BudgetStatusEnum.REJECTED:
      transitions.push({
        target: BudgetStatusEnum.DRAFT,
        label: 'Volver a Borrador',
        icon: <Clock className="w-3.5 h-3.5" />,
        variant: 'outline',
      });
      break;
    case BudgetStatusEnum.EXPIRED:
      transitions.push({
        target: BudgetStatusEnum.DRAFT,
        label: 'Volver a Borrador',
        icon: <Clock className="w-3.5 h-3.5" />,
        variant: 'outline',
      });
      break;
  }

  return transitions;
}

// ─── WhatsApp share helper ────────────────────────────────────────────────────

function buildWhatsAppMessage(budget: Budget): string {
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
    lines.push(`Descuento: -$${budget.discount.toFixed(2)}`);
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

  return encodeURIComponent(lines.join('\n'));
}


// ─── Page Component ───────────────────────────────────────────────────────────

export default function BudgetDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();

  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [showGenerateInvoice, setShowGenerateInvoice] = useState(false);

  const { id: budgetId  } = params;
  const { data: budget, isLoading } = useBudget(budgetId);
  const updateBudget = useUpdateBudget();

  // ─── Status change handler ──────────────────────────────────────────────

  const handleStatusChange = async (newStatus: BudgetStatusEnum) => {
    if (!budget) return;

    setShowStatusMenu(false);

    try {
      await updateBudget.mutateAsync({
        id: budget.id,
        data: {
          status: newStatus,
          updatedAt: new Date(),
        },
      });
      const statusLabel = STATUS_CONFIG[newStatus].label;
      toast.success({ description: `Estado cambiado a "${statusLabel}"` });
    } catch (error) {
      console.error('Error al cambiar estado:', error);
      toast.error({ description: 'Error al cambiar el estado del presupuesto' });
    }
  };

  // ─── PDF download ───────────────────────────────────────────────────────

  const handleDownloadPDF = () => {
    if (!budget) return;
    try {
      downloadBudgetPDF(budget);
      toast.success({ description: 'PDF descargado correctamente' });
    } catch (error) {
      console.error('Error al generar PDF:', error);
      toast.error({ description: 'Error al generar el PDF' });
    }
  };

  const handleDownloadAcuse = () => {
    if (!budget) return;
    try {
      downloadAcuseRecibo({
        budget,
        representativeName: 'Jonathan Zambrano',
        representativeCI: '19.174.611',
      });
      toast.success({ description: 'Acuse de recibo descargado' });
    } catch (error) {
      console.error('Error al generar acuse:', error);
      toast.error({ description: 'Error al generar el acuse de recibo' });
    }
  };

  // ─── Loading state ──────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-brand/30 border-t-brand rounded-full animate-spin mx-auto mb-4" />
          <p className="text-brand font-medium">Cargando presupuesto...</p>
        </div>
      </div>
    );
  }

  if (!budget) return null;

  const availableTransitions = getAvailableTransitions(budget.status);

  // ─── Render ─────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated">
      <div className="container mx-auto px-4 py-6 max-w-5xl">
        {/* Header */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-2xl border border-line/50 shadow-lg p-4 sm:p-5 mb-6">
          {/* Top row: back + title + status */}
          <div className="flex items-center gap-3 mb-4">
            <Link href={PRIVATE_ROUTES.BUDGETS}>
              <Button variant="ghost" size="sm" className="shrink-0 px-2">
                <ArrowLeft className="w-4 h-4" />
              </Button>
            </Link>
            <div className="w-10 h-10 bg-gradient-to-br from-brand to-accent rounded-xl flex items-center justify-center shadow-lg shadow-brand/30 shrink-0">
              <FileText className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-xl sm:text-2xl font-bold bg-gradient-to-r from-brand to-accent bg-clip-text text-transparent truncate">
                {budget.budgetNumber}
              </h1>
              <p className="text-brand/80 text-xs">
                {budget.eventName} - {budget.customerName}
              </p>
            </div>
            <div className="shrink-0">
              {getStatusBadge(budget.status)}
            </div>
          </div>

          {/* Separator */}
          <div className="border-t border-line/50 mb-3" />

          {/* Action buttons */}
          <div className="flex flex-wrap gap-2 [&_button]:h-9 [&_button]:text-xs [&_button]:font-medium">
            <Button variant="outline" size="sm" onClick={handleDownloadPDF}>
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Descargar PDF
            </Button>

            {budget.status === BudgetStatusEnum.APPROVED && budget.abonoAmount != null && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadAcuse}
                className="border-ok/40 text-ok hover:bg-ok/10"
              >
                <Receipt className="w-3.5 h-3.5 mr-1.5" />
                Acuse de Recibo
              </Button>
            )}

            <ShareBudgetWhatsApp budget={budget} />

            <Link href={PRIVATE_ROUTES.BUDGETS_EDIT(budget.id)}>
              <Button variant="outline" size="sm">
                <Pencil className="w-3.5 h-3.5 mr-1.5" />
                Editar
              </Button>
            </Link>

            {/* Generar / Ver Factura Fiscal */}
            {budget.invoiceId ? (
              <Link href={PRIVATE_ROUTES.INVOICES_DETAILS(budget.invoiceId)}>
                <Button variant="outline" size="sm">
                  <Receipt className="w-3.5 h-3.5 mr-1.5" />
                  Ver Factura
                </Button>
              </Link>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowGenerateInvoice(true)}
                title="Genera una factura fiscal con IVA a partir de este presupuesto"
              >
                <Receipt className="w-3.5 h-3.5 mr-1.5" />
                Generar Factura
              </Button>
            )}

            {/* Status change dropdown */}
            {availableTransitions.length > 0 && (
              <div className="relative">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowStatusMenu(!showStatusMenu)}
                  isLoading={updateBudget.isPending}
                >
                  <ClipboardList className="w-3.5 h-3.5 mr-1.5" />
                  Cambiar Estado
                  <ChevronDown className="w-3.5 h-3.5 ml-1" />
                </Button>

                {showStatusMenu && (
                  <div className="absolute z-30 top-full mt-1 right-0 w-56 bg-surface rounded-xl border border-line shadow-xl py-1">
                    {availableTransitions.map((transition) => (
                      <button
                        key={transition.target}
                        type="button"
                        className="w-full flex items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-surface transition-colors"
                        onClick={() => handleStatusChange(transition.target)}
                      >
                        {transition.icon}
                        <span>{transition.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Items & Totals */}
          <div className="lg:col-span-2 space-y-6">
            {/* Items Table */}
            <Card className="bg-surface/90 backdrop-blur-sm shadow-xl border border-line/50 hover:shadow-xl hover:-translate-y-0">
              <CardHeader className="border-b border-accent/20/50 pb-4">
                <CardTitle className="text-content flex items-center gap-2 text-lg">
                  <ClipboardList className="h-5 w-5 text-brand" />
                  Productos ({budget.items.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-accent/20 bg-surface/50">
                        <th className="text-left px-4 py-3 font-semibold text-accent">
                          Producto
                        </th>
                        <th className="text-center px-4 py-3 font-semibold text-accent w-20">
                          Cant.
                        </th>
                        <th className="text-right px-4 py-3 font-semibold text-accent w-28">
                          Precio Unit.
                        </th>
                        <th className="text-right px-4 py-3 font-semibold text-accent w-28">
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {budget.items.map((item, index) => (
                        <tr
                          key={`${item.productId}-${index}`}
                          className="border-b border-line hover:bg-surface/30 transition-colors"
                        >
                          <td className="px-4 py-3">
                            <p className="font-medium text-content">{item.name}</p>
                            {item.description && (
                              <p className="text-xs text-dim mt-0.5">
                                {item.description}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center text-dim">
                            {item.quantity}
                          </td>
                          <td className="px-4 py-3 text-right text-dim">
                            ${item.unitPrice.toFixed(2)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-content">
                            ${item.total.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Totals breakdown */}
                <div className="border-t border-accent/20 px-4 py-4 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-dim">Subtotal</span>
                    <span className="font-medium text-content">
                      ${budget.subtotal.toFixed(2)}
                    </span>
                  </div>

                  {budget.serviceCharge > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-dim">Cargo por Servicio (10%)</span>
                      <span className="font-medium text-content">
                        ${budget.serviceCharge.toFixed(2)}
                      </span>
                    </div>
                  )}

                  {budget.discount > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-dim">
                        Descuento{budget.discountType === 'percentage' ? ` (${budget.discountValue}%)` : ''}
                      </span>
                      <span className="font-medium text-danger">
                        -${budget.discount.toFixed(2)}
                      </span>
                    </div>
                  )}

                  <div className="border-t border-accent/20 pt-2">
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-bold text-content">
                        Total
                      </span>
                      <span className="text-lg font-bold text-content">
                        {formatCurrency(budget.total)}
                      </span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Notes */}
            {budget.notes && (
              <Card className="bg-surface/90 backdrop-blur-sm shadow-xl border border-line/50 hover:shadow-xl hover:-translate-y-0">
                <CardHeader className="border-b border-accent/20/50 pb-4">
                  <CardTitle className="text-content flex items-center gap-2 text-lg">
                    <StickyNote className="h-5 w-5 text-brand" />
                    Notas
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="bg-gradient-to-br from-surface/60 to-elevated/60 p-4 rounded-xl border border-line/50">
                    <p className="text-sm text-content leading-relaxed whitespace-pre-wrap">
                      {budget.notes}
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Column: Client & Event Info */}
          <div className="space-y-6">
            {/* Client Info */}
            <Card className="bg-surface/90 backdrop-blur-sm shadow-xl border border-line/50 hover:shadow-xl hover:-translate-y-0">
              <CardHeader className="border-b border-accent/20/50 pb-4">
                <CardTitle className="text-content flex items-center gap-2 text-lg">
                  <Users className="h-5 w-5 text-brand" />
                  Cliente
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-4">
                {/* Avatar & Name */}
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-gradient-to-br from-brand to-accent rounded-full flex items-center justify-center shadow-lg shadow-brand/20">
                    <span className="text-white font-bold text-lg">
                      {budget.customerName.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-content text-lg truncate">
                      {budget.customerName}
                    </p>
                  </div>
                </div>

                {/* Contact info */}
                <div className="space-y-3 pt-2 border-t border-accent/20/50">
                  {budget.customerPhone && (
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-gradient-to-br from-ok to-ok rounded-lg flex items-center justify-center shrink-0">
                        <Phone className="h-3.5 w-3.5 text-white" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-brand">Telefono</p>
                        <p className="text-sm font-medium text-content truncate">
                          {budget.customerPhone}
                        </p>
                      </div>
                    </div>
                  )}

                  {budget.customerEmail && (
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-gradient-to-br from-accent to-accent rounded-lg flex items-center justify-center shrink-0">
                        <Mail className="h-3.5 w-3.5 text-white" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-brand">Email</p>
                        <p className="text-sm font-medium text-content truncate">
                          {budget.customerEmail}
                        </p>
                      </div>
                    </div>
                  )}

                  {!budget.customerPhone && !budget.customerEmail && (
                    <p className="text-sm text-brand italic">
                      Sin datos de contacto registrados
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Event Info */}
            <Card className="bg-surface/90 backdrop-blur-sm shadow-xl border border-line/50 hover:shadow-xl hover:-translate-y-0">
              <CardHeader className="border-b border-accent/20/50 pb-4">
                <CardTitle className="text-content flex items-center gap-2 text-lg">
                  <Calendar className="h-5 w-5 text-brand" />
                  Evento
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 bg-gradient-to-br from-brand to-accent rounded-lg flex items-center justify-center shrink-0">
                    <FileText className="h-4 w-4 text-white" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-brand">Evento</p>
                    <p className="font-semibold text-content">
                      {budget.eventName}
                    </p>
                  </div>
                </div>

                {budget.eventDate && (
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 bg-gradient-to-br from-accent to-accent rounded-lg flex items-center justify-center shrink-0">
                      <Calendar className="h-4 w-4 text-white" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-accent">Fecha</p>
                      <p className="font-semibold text-content">
                        {formatDateVE(budget.eventDate)}
                      </p>
                    </div>
                  </div>
                )}

                {budget.eventGuests && (
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 bg-gradient-to-br from-accent to-accent rounded-lg flex items-center justify-center shrink-0">
                      <Users className="h-4 w-4 text-white" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-accent">Invitados</p>
                      <p className="font-semibold text-content">
                        {budget.eventGuests} personas
                      </p>
                    </div>
                  </div>
                )}

                {budget.validUntil && (
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 bg-gradient-to-br from-accent to-danger rounded-lg flex items-center justify-center shrink-0">
                      <AlertTriangle className="h-4 w-4 text-white" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-accent">Valido hasta</p>
                      <p className="font-semibold text-content">
                        {formatDateVE(budget.validUntil)}
                      </p>
                    </div>
                  </div>
                )}

                {/* Creation date */}
                <div className="pt-3 border-t border-accent/20/50 text-xs text-brand space-y-1">
                  <p>Creado: {formatDateVE(budget.createdAt)}</p>
                  {budget.updatedAt && (
                    <p>Actualizado: {formatDateVE(budget.updatedAt)}</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {showGenerateInvoice && (
        <GenerateInvoiceModal
          budget={budget}
          onClose={() => setShowGenerateInvoice(false)}
        />
      )}
    </div>
  );
}
