import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../../services/api/apiClient';
import { COLORS, SPACING, FONT_SIZE, FONT_WEIGHT, SHADOWS, BORDER_RADIUS } from '../../constants';
import { getBcvRate, usdToBs } from '../../services/bcvRateService';
import {
  cashRegisterService,
  CashRegisterSession,
  PaymentMethodSummary,
  SessionSummary,
} from '../../services/cashRegisterService';
import { RootStackParamList } from '../../navigation/types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type ScreenRouteProp = RouteProp<RootStackParamList, 'CashierClose'>;

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH_BS: 'Efectivo Bs',
  CASH_USD: 'Efectivo USD',
  CARD: 'Tarjeta',
  TRANSFER: 'Transferencia',
  PAGO_MOVIL: 'Pago Movil',
  MIXED: 'Mixto',
  PENDING: 'Pendiente',
};

const formatTime = (date: Date | null): string => {
  if (!date) return '--:--';
  return date.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
};

const formatDate = (date: Date | null): string => {
  if (!date) return '';
  return date.toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

export const CashierCloseScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<ScreenRouteProp>();
  const { sessionId } = route.params;

  const [session, setSession] = useState<CashRegisterSession | null>(null);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isClosing, setIsClosing] = useState(false);
  const [bcvRate, setBcvRate] = useState(0);

  useEffect(() => {
    loadSummary();
  }, [sessionId]);

  const loadSummary = async () => {
    try {
      const [rate] = await Promise.all([getBcvRate()]);
      setBcvRate(rate);

      // Fetch sesion activa desde backend
      const sess = await api.get<{
        id: string;
        userId: string;
        userName: string;
        status: 'open' | 'closed';
        openedAt: string | null;
        closedAt: string | null;
      }>(`/api/cash-register/sessions/${sessionId}`);

      const parsedSession: CashRegisterSession = {
        id: sess.id,
        userId: sess.userId,
        userName: sess.userName,
        status: sess.status,
        openedAt: sess.openedAt ? new Date(sess.openedAt) : null,
        closedAt: sess.closedAt ? new Date(sess.closedAt) : null,
        summary: null,
      };
      setSession(parsedSession);

      // Get payments made during this session
      interface RawPayment {
        id?: string;
        _id?: string;
        paymentMethod?: string;
        amount?: number;
        orderId?: string;
        createdAt?: string;
      }
      const payments = await api.get<RawPayment[]>('/api/payments');

      const openedAtMs = parsedSession.openedAt?.getTime() ?? 0;
      const filteredPayments = payments.filter((p) => {
        if (!p.createdAt) return false;
        const t = new Date(p.createdAt).getTime();
        return Number.isFinite(t) && t >= openedAtMs;
      });

      const methodMap = new Map<string, { count: number; amount: number }>();
      let totalAmount = 0;
      let totalOrders = 0;
      const orderIds = new Set<string>();

      filteredPayments.forEach((pay) => {
        const method = pay.paymentMethod ?? 'PENDING';
        const amount = pay.amount ?? 0;
        const orderId = pay.orderId ?? '';

        totalAmount += amount;
        if (orderId && !orderIds.has(orderId)) {
          orderIds.add(orderId);
          totalOrders++;
        }

        const existing = methodMap.get(method) ?? { count: 0, amount: 0 };
        methodMap.set(method, {
          count: existing.count + 1,
          amount: existing.amount + amount,
        });
      });

      const byPaymentMethod: PaymentMethodSummary[] = [];
      for (const [method, data] of methodMap.entries()) {
        byPaymentMethod.push({
          method,
          methodLabel: PAYMENT_METHOD_LABELS[method] ?? method,
          count: data.count,
          amount: data.amount,
        });
      }
      byPaymentMethod.sort((a, b) => b.amount - a.amount);

      setSummary({
        totalOrders,
        totalAmount,
        totalAmountBs: usdToBs(totalAmount, rate),
        byPaymentMethod,
      });
    } catch (error) {
      console.error('Error cargando resumen:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmClose = () => {
    Alert.alert(
      'Cerrar Caja',
      'Esta seguro que desea cerrar la caja? Esta accion no se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Cerrar Caja',
          style: 'destructive',
          onPress: async () => {
            if (!summary) return;
            setIsClosing(true);
            try {
              await cashRegisterService.closeSession(sessionId, summary);
              Alert.alert('Caja Cerrada', 'La sesion de caja ha sido cerrada exitosamente.', [
                { text: 'OK', onPress: () => navigation.goBack() },
              ]);
            } catch (error) {
              console.error('Error cerrando caja:', error);
              Alert.alert('Error', 'No se pudo cerrar la caja. Intenta de nuevo.');
            } finally {
              setIsClosing(false);
            }
          },
        },
      ],
    );
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Calculando resumen...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header */}
      <View style={styles.headerCard}>
        <View style={styles.headerIcon}>
          <Ionicons name="lock-closed-outline" size={32} color={COLORS.warning} />
        </View>
        <Text style={styles.headerTitle}>Cerrar Caja</Text>
        <Text style={styles.headerSubtitle}>
          {session?.userName ?? 'Cajero'} &bull; {formatDate(session?.openedAt ?? null)}
        </Text>
        <View style={styles.timeRange}>
          <Text style={styles.timeRangeText}>
            {formatTime(session?.openedAt ?? null)} → Ahora
          </Text>
        </View>
      </View>

      {/* Totals */}
      <View style={styles.totalsCard}>
        <Text style={styles.totalsLabel}>Total Facturado</Text>
        <Text style={styles.totalsUsd}>${(summary?.totalAmount ?? 0).toFixed(2)}</Text>
        {bcvRate > 0 && (
          <Text style={styles.totalsBs}>Bs. {(summary?.totalAmountBs ?? 0).toFixed(2)}</Text>
        )}
        <View style={styles.totalsDivider} />
        <View style={styles.totalsRow}>
          <Text style={styles.totalsRowLabel}>Ordenes procesadas</Text>
          <Text style={styles.totalsRowValue}>{summary?.totalOrders ?? 0}</Text>
        </View>
        <View style={styles.totalsRow}>
          <Text style={styles.totalsRowLabel}>Transacciones</Text>
          <Text style={styles.totalsRowValue}>
            {(summary?.byPaymentMethod ?? []).reduce((sum, m) => sum + m.count, 0)}
          </Text>
        </View>
      </View>

      {/* Payment breakdown */}
      {(summary?.byPaymentMethod ?? []).length > 0 && (
        <View style={styles.breakdownCard}>
          <Text style={styles.breakdownTitle}>Desglose por Metodo de Pago</Text>
          {summary!.byPaymentMethod.map((pm) => (
            <View key={pm.method} style={styles.breakdownRow}>
              <View style={styles.breakdownLeft}>
                <Text style={styles.breakdownMethod}>{pm.methodLabel}</Text>
                <Text style={styles.breakdownCount}>{pm.count} pago{pm.count !== 1 ? 's' : ''}</Text>
              </View>
              <View style={styles.breakdownRight}>
                <Text style={styles.breakdownAmount}>${pm.amount.toFixed(2)}</Text>
                {bcvRate > 0 && (
                  <Text style={styles.breakdownAmountBs}>Bs. {usdToBs(pm.amount, bcvRate).toFixed(2)}</Text>
                )}
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Confirm button */}
      <TouchableOpacity
        onPress={handleConfirmClose}
        disabled={isClosing}
        activeOpacity={0.9}
        style={[styles.closeBtnWrapper, isClosing && { opacity: 0.6 }]}
      >
        <LinearGradient
          colors={[COLORS.error, '#b91c1c']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.closeBtn}
        >
          {isClosing ? (
            <ActivityIndicator size="small" color={COLORS.background} />
          ) : (
            <>
              <Ionicons name="lock-closed" size={20} color={COLORS.background} />
              <Text style={styles.closeBtnText}>Confirmar Cierre de Caja</Text>
            </>
          )}
        </LinearGradient>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, paddingBottom: SPACING.xxxl * 2 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background, gap: SPACING.md },
  loadingText: { fontSize: FONT_SIZE.md, color: COLORS.textSecondary },

  headerCard: {
    backgroundColor: COLORS.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.xl,
    alignItems: 'center', marginBottom: SPACING.lg, borderWidth: 1, borderColor: COLORS.border, ...SHADOWS.small,
  },
  headerIcon: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: `${COLORS.warning}15`,
    justifyContent: 'center', alignItems: 'center', marginBottom: SPACING.md,
  },
  headerTitle: { fontSize: FONT_SIZE.xxl, fontWeight: FONT_WEIGHT.bold, color: COLORS.text },
  headerSubtitle: { fontSize: FONT_SIZE.sm, color: COLORS.textSecondary, marginTop: SPACING.xs },
  timeRange: {
    backgroundColor: `${COLORS.primary}10`, paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.full, marginTop: SPACING.md,
  },
  timeRangeText: { fontSize: FONT_SIZE.sm, color: COLORS.primary, fontWeight: FONT_WEIGHT.medium },

  totalsCard: {
    backgroundColor: COLORS.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.xl,
    alignItems: 'center', marginBottom: SPACING.lg, borderWidth: 1, borderColor: COLORS.border, ...SHADOWS.small,
  },
  totalsLabel: { fontSize: FONT_SIZE.sm, color: COLORS.textSecondary, marginBottom: SPACING.xs },
  totalsUsd: { fontSize: 36, fontWeight: FONT_WEIGHT.bold, color: COLORS.primary },
  totalsBs: { fontSize: FONT_SIZE.lg, color: COLORS.textSecondary, marginTop: SPACING.xs },
  totalsDivider: { width: '100%', height: 1, backgroundColor: COLORS.border, marginVertical: SPACING.lg },
  totalsRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', paddingVertical: SPACING.xs },
  totalsRowLabel: { fontSize: FONT_SIZE.md, color: COLORS.textSecondary },
  totalsRowValue: { fontSize: FONT_SIZE.md, fontWeight: FONT_WEIGHT.bold, color: COLORS.text },

  breakdownCard: {
    backgroundColor: COLORS.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.xl,
    marginBottom: SPACING.xl, borderWidth: 1, borderColor: COLORS.border, ...SHADOWS.small,
  },
  breakdownTitle: { fontSize: FONT_SIZE.lg, fontWeight: FONT_WEIGHT.bold, color: COLORS.text, marginBottom: SPACING.lg },
  breakdownRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  breakdownLeft: {},
  breakdownMethod: { fontSize: FONT_SIZE.md, fontWeight: FONT_WEIGHT.medium, color: COLORS.text },
  breakdownCount: { fontSize: FONT_SIZE.xs, color: COLORS.textSecondary, marginTop: 2 },
  breakdownRight: { alignItems: 'flex-end' },
  breakdownAmount: { fontSize: FONT_SIZE.md, fontWeight: FONT_WEIGHT.bold, color: COLORS.primary },
  breakdownAmountBs: { fontSize: FONT_SIZE.xs, color: COLORS.textSecondary, marginTop: 2 },

  closeBtnWrapper: { borderRadius: BORDER_RADIUS.xl, ...SHADOWS.medium },
  closeBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: SPACING.sm, paddingVertical: SPACING.lg, borderRadius: BORDER_RADIUS.xl,
  },
  closeBtnText: { fontSize: FONT_SIZE.lg, fontWeight: FONT_WEIGHT.bold, color: COLORS.background },
});
