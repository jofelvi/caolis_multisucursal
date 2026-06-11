import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SPACING, FONT_SIZE, FONT_WEIGHT, SHADOWS, BORDER_RADIUS } from '../../constants';
import { orderService, printQueueService } from '../../services';
import { getBcvRate, usdToBs } from '../../services/bcvRateService';
import { Order, OrderStatusEnum, PaymentStatusEnum } from '../../types';
import { RootStackParamList } from '../../navigation/types';
import { useAuthStore } from '../../store';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const getStatusColor = (status: OrderStatusEnum): string => {
  switch (status) {
    case OrderStatusEnum.PENDING:      return COLORS.statusPending;
    case OrderStatusEnum.IN_PROGRESS:  return COLORS.statusInProgress;
    case OrderStatusEnum.READY:        return COLORS.statusReady;
    case OrderStatusEnum.DELIVERED:    return COLORS.statusDelivered;
    case OrderStatusEnum.CREDIT:       return '#0891b2';
    case OrderStatusEnum.CANCELLED:    return COLORS.statusCancelled;
    case OrderStatusEnum.PAID:         return COLORS.success;
    default:                           return COLORS.textSecondary;
  }
};

const getStatusLabel = (status: OrderStatusEnum): string => {
  switch (status) {
    case OrderStatusEnum.PENDING:      return 'Pendiente';
    case OrderStatusEnum.IN_PROGRESS:  return 'En preparación';
    case OrderStatusEnum.READY:        return 'Listo';
    case OrderStatusEnum.DELIVERED:    return 'Entregado';
    case OrderStatusEnum.CREDIT:       return 'Crédito';
    case OrderStatusEnum.CANCELLED:    return 'Cancelado';
    case OrderStatusEnum.PAID:         return 'Pagado';
    default:                           return status;
  }
};

const getStatusIcon = (status: OrderStatusEnum): keyof typeof Ionicons.glyphMap => {
  switch (status) {
    case OrderStatusEnum.PENDING:      return 'time-outline';
    case OrderStatusEnum.IN_PROGRESS:  return 'flame-outline';
    case OrderStatusEnum.READY:        return 'checkmark-circle-outline';
    case OrderStatusEnum.DELIVERED:    return 'checkmark-done-outline';
    case OrderStatusEnum.CREDIT:       return 'card-outline';
    case OrderStatusEnum.CANCELLED:    return 'close-circle-outline';
    case OrderStatusEnum.PAID:         return 'card-outline';
    default:                           return 'ellipse-outline';
  }
};

export const WaiterOrdersScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const user = useAuthStore((s) => s.user);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [bcvRate, setBcvRate] = useState<number>(0);
  const [printingOrderId, setPrintingOrderId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!user) return;
    try {
      const data = await orderService.getWaiterOrders(user.uid);
      setOrders(data);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    loadOrders();
    getBcvRate().then(setBcvRate);
  }, [loadOrders]);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = orderService.subscribeToWaiterActiveOrders(user.uid, (activeOrders) => {
      setOrders(activeOrders.sort((a, b) => {
        const dateA = a.createdAt?.getTime() ?? 0;
        const dateB = b.createdAt?.getTime() ?? 0;
        return dateB - dateA;
      }));
    });
    return () => unsubscribe();
  }, [user]);

  const onRefresh = useCallback(() => {
    setIsRefreshing(true);
    loadOrders();
  }, [loadOrders]);

  const canCollect = (order: Order): boolean => {
    return (
      order.status !== OrderStatusEnum.CANCELLED &&
      order.status !== OrderStatusEnum.PAID &&
      order.status !== OrderStatusEnum.CREDIT &&
      order.paymentStatus !== PaymentStatusEnum.PENDING_VERIFICATION &&
      (!!order.tableId || !!order.sector)
    );
  };

  const handleOrderPress = (order: Order) => {
    navigation.navigate('OrderDetail', { orderId: order.id });
  };

  const handleCollect = (order: Order) => {
    navigation.navigate('WaiterPayment', {
      orderId: order.id,
      tableId: order.tableId ?? undefined,
    });
  };

  const handleChat = (orderId: string) => {
    navigation.navigate('Chat', { orderId });
  };

  const handlePrecuenta = async (order: Order) => {
    setPrintingOrderId(order.id);
    try {
      await printQueueService.enqueuePrintPrecuenta(order, {
        bcvRate,
        waiterName: user?.name ?? undefined,
      });
    } finally {
      setPrintingOrderId(null);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <View style={styles.loadingIcon}>
          <Ionicons name="receipt-outline" size={36} color={COLORS.primary} />
        </View>
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: SPACING.lg }} />
        <Text style={styles.loadingText}>Cargando pedidos...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={orders}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const statusColor = getStatusColor(item.status);
          const showCollect = canCollect(item);
          return (
            <TouchableOpacity
              style={[styles.orderCard, { borderLeftColor: statusColor }]}
              onPress={() => handleOrderPress(item)}
              activeOpacity={0.8}
            >
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderLeft}>
                  <Text style={styles.orderNumber}>#{item.id.slice(-6).toUpperCase()}</Text>
                  {item.tableName && (
                    <View style={styles.tableBadge}>
                      <Ionicons name="restaurant-outline" size={11} color={COLORS.primary} />
                      <Text style={styles.tableText}>{item.tableName}</Text>
                    </View>
                  )}
                </View>
                <View style={[styles.statusBadge, { backgroundColor: `${statusColor}18` }]}>
                  <Ionicons name={getStatusIcon(item.status)} size={12} color={statusColor} />
                  <Text style={[styles.statusText, { color: statusColor }]}>
                    {getStatusLabel(item.status)}
                  </Text>
                </View>
              </View>

              <View style={styles.cardBody}>
                {(item.customerAlias || item.customerName) && (
                  <View style={styles.customerRow}>
                    <Ionicons name="person-circle-outline" size={12} color={COLORS.primary} />
                    <Text style={styles.customerText} numberOfLines={1}>
                      {item.customerAlias || item.customerName}
                    </Text>
                  </View>
                )}
                <Text style={styles.itemsText} numberOfLines={2}>
                  {item.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}
                </Text>
                <Text style={styles.dateText}>
                  {item.createdAt?.toLocaleDateString('es-VE', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              </View>

              {item.paymentStatus === PaymentStatusEnum.PENDING_VERIFICATION && (
                <View style={styles.verificationBadge}>
                  <Ionicons name="time-outline" size={13} color={COLORS.warning} />
                  <Text style={styles.verificationText}>Por verificar</Text>
                </View>
              )}

              {item.paymentRejected && (
                <View style={styles.rejectedBadge}>
                  <Ionicons name="close-circle" size={13} color="#dc2626" />
                  <View style={styles.rejectedBadgeContent}>
                    <Text style={styles.rejectedBadgeTitle}>Pago rechazado</Text>
                    {item.paymentRejectionReason && (
                      <Text style={styles.rejectedBadgeReason} numberOfLines={2}>
                        {item.paymentRejectionReason}
                      </Text>
                    )}
                  </View>
                </View>
              )}

              <View style={styles.cardFooter}>
                <View>
                  <Text style={styles.totalText}>${item.total.toFixed(2)}</Text>
                  {bcvRate > 0 && (
                    <Text style={styles.totalBsText}>
                      Bs. {usdToBs(item.total, bcvRate).toFixed(2)}
                    </Text>
                  )}
                </View>
                <View style={styles.cardActions}>
                  {item.customerId && item.customerId !== user?.uid && (
                    <TouchableOpacity
                      style={styles.chatIconButton}
                      onPress={() => handleChat(item.id)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="chatbubbles-outline" size={16} color={COLORS.primary} />
                    </TouchableOpacity>
                  )}
                  {item.status !== OrderStatusEnum.CANCELLED && item.status !== OrderStatusEnum.PAID && (
                    <TouchableOpacity
                      style={styles.precuentaButton}
                      onPress={() => { void handlePrecuenta(item); }}
                      activeOpacity={0.8}
                      disabled={printingOrderId === item.id}
                    >
                      {printingOrderId === item.id
                        ? <ActivityIndicator size="small" color={COLORS.primary} />
                        : <Ionicons name="print-outline" size={14} color={COLORS.primary} />
                      }
                    </TouchableOpacity>
                  )}
                  {showCollect && (
                    <TouchableOpacity
                      style={styles.collectButton}
                      onPress={() => handleCollect(item)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="cash-outline" size={14} color={COLORS.background} />
                      <Text style={styles.collectButtonText}>Cobrar</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
        ListHeaderComponent={
          orders.length > 0 ? (
            <View style={styles.listHeader}>
              <Text style={styles.listHeaderText}>{orders.length} pedido{orders.length !== 1 ? 's' : ''}</Text>
            </View>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconContainer}>
              <Ionicons name="receipt-outline" size={52} color={`${COLORS.primary}60`} />
            </View>
            <Text style={styles.emptyTitle}>Sin pedidos activos</Text>
            <Text style={styles.emptyText}>Aquí verás los pedidos de tus mesas</Text>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  list: {
    padding: SPACING.md,
    paddingBottom: 100,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  loadingIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: `${COLORS.primary}12`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
    marginTop: SPACING.md,
  },
  listHeader: {
    marginBottom: SPACING.md,
  },
  listHeaderText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
  },
  orderCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.xl,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderLeftWidth: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexShrink: 1,
  },
  orderNumber: {
    fontSize: FONT_SIZE.md,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
  },
  tableBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${COLORS.primary}15`,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: BORDER_RADIUS.sm,
    gap: 3,
  },
  tableText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.primary,
    fontWeight: FONT_WEIGHT.medium,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: BORDER_RADIUS.full,
    flexShrink: 0,
    gap: 3,
  },
  statusText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: FONT_WEIGHT.semibold,
  },
  cardBody: {
    marginBottom: SPACING.sm,
    gap: SPACING.xs,
  },
  itemsText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  customerText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.text,
    fontWeight: FONT_WEIGHT.semibold,
    flex: 1,
  },
  dateText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textLight,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: SPACING.sm,
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  totalText: {
    fontSize: FONT_SIZE.lg,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.primary,
  },
  totalBsText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  verificationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${COLORS.warning}12`,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: BORDER_RADIUS.sm,
    marginBottom: SPACING.sm,
    alignSelf: 'flex-start',
    gap: 3,
    borderWidth: 1,
    borderColor: `${COLORS.warning}25`,
  },
  verificationText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.warning,
  },
  rejectedBadge: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    alignSelf: 'stretch',
    backgroundColor: '#fef2f2',
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.sm,
    marginBottom: SPACING.sm,
    gap: SPACING.xs,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  rejectedBadgeContent: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  rejectedBadgeTitle: {
    fontSize: FONT_SIZE.xs,
    fontWeight: FONT_WEIGHT.bold,
    color: '#dc2626',
    flexShrink: 1,
  },
  rejectedBadgeReason: {
    fontSize: 10,
    color: '#991b1b',
    marginTop: 1,
    flexShrink: 1,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  chatIconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: `${COLORS.primary}12`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  precuentaButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: `${COLORS.primary}15`,
    borderWidth: 1,
    borderColor: `${COLORS.primary}30`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  collectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.success,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.full,
    gap: 4,
    ...SHADOWS.small,
  },
  collectButtonText: {
    color: COLORS.background,
    fontSize: FONT_SIZE.sm,
    fontWeight: FONT_WEIGHT.bold,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: SPACING.xxxl * 2,
    gap: SPACING.md,
  },
  emptyIconContainer: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: `${COLORS.primary}20`,
  },
  emptyTitle: {
    fontSize: FONT_SIZE.xl,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.text,
  },
  emptyText: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
  },
});
