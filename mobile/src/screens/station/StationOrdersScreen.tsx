// Pantalla compartida para Cocina y Barra. Recibe `station` como prop y
// muestra los items pendientes filtrados por esa estacion. Cada item tiene
// botones para marcar entrega individual; los pack products (tobos, cajas)
// muestran una UI de rondas con barra de progreso.
//
// Tiempo real: usa subscribeToActiveOrdersForStation que se actualiza por
// WebSocket — al marcar un item como entregado el cambio se refleja en
// todas las pantallas (incluida esta) sin recargar.

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SPACING, BORDER_RADIUS, FONT_SIZE, FONT_WEIGHT } from '../../constants';
import {
  orderService,
  kitchenOrderService,
  flattenPendingItems,
  type Station,
  type PendingStationItem,
} from '../../services';
import { enqueuePrintRonda } from '../../services/printQueueService';
import { Order } from '../../types/models';
import { useAuthStore } from '../../store';

// Unidades entregadas por ronda para pack products (tobos, cajas)
const ROUND_SIZE = 4;

interface StationOrdersScreenProps {
  station: Station;
}

// Agrupa items pendientes por orderId para mostrarlos como tarjetas
interface OrderGroup {
  orderId: string;
  orderNumber?: string;
  tableName?: string;
  sector?: string;
  waiterName?: string;
  customerAlias?: string;
  orderCreatedAt: Date | null;
  items: PendingStationItem[];
  totalPendingUnits: number;
  oldestMinutes: number;
}

function groupByOrder(items: PendingStationItem[]): OrderGroup[] {
  const map = new Map<string, OrderGroup>();
  for (const it of items) {
    const existing = map.get(it.orderId);
    if (existing) {
      existing.items.push(it);
      existing.totalPendingUnits += it.pendingQty;
    } else {
      map.set(it.orderId, {
        orderId: it.orderId,
        orderNumber: it.orderNumber,
        tableName: it.tableName,
        sector: it.sector,
        waiterName: it.waiterName,
        customerAlias: it.customerAlias,
        orderCreatedAt: it.orderCreatedAt,
        items: [it],
        totalPendingUnits: it.pendingQty,
        oldestMinutes: 0,
      });
    }
  }
  const groups = Array.from(map.values());
  for (const g of groups) {
    const oldest = g.items.reduce((min, it) => {
      const t = (it.addedAt ?? g.orderCreatedAt)?.getTime?.() ?? 0;
      return t > 0 && (min === 0 || t < min) ? t : min;
    }, 0);
    g.oldestMinutes = oldest > 0 ? Math.floor((Date.now() - oldest) / 60000) : 0;
  }
  // Ordenar por antiguedad descendente (los mas viejos primero)
  groups.sort((a, b) => b.oldestMinutes - a.oldestMinutes);
  return groups;
}

export const StationOrdersScreen: React.FC<StationOrdersScreenProps> = ({ station }) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyItems, setBusyItems] = useState<Set<string>>(new Set());
  const [busyOrders, setBusyOrders] = useState<Set<string>>(new Set());
  // Tick cada 30s para actualizar los minutos transcurridos en pantalla
  const [, setTick] = useState(0);
  const signOut = useAuthStore((s) => s.signOut);
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(interval);
  }, []);

  // Suscripcion WS — la lista se actualiza sola
  useEffect(() => {
    setLoading(true);
    const unsubscribe = orderService.subscribeToActiveOrdersForStation((list) => {
      setOrders(list);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const groups = useMemo(() => {
    const items = flattenPendingItems(orders, station);
    return groupByOrder(items);
  }, [orders, station]);

  const totalPendingUnits = useMemo(
    () => groups.reduce((s, g) => s + g.totalPendingUnits, 0),
    [groups],
  );

  const handleDeliverOne = useCallback(
    async (item: PendingStationItem) => {
      const key = `${item.orderId}:${item.itemId}`;
      if (busyItems.has(key)) return;
      setBusyItems((prev) => new Set(prev).add(key));
      try {
        await kitchenOrderService.deliverItem(item.orderId, item.itemId, 1);
      } catch (e) {
        Alert.alert(
          'Error',
          e instanceof Error ? e.message : 'No se pudo marcar como entregado',
        );
      } finally {
        setBusyItems((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }
    },
    [busyItems],
  );

  const handleDeliverAllOfItem = useCallback(
    async (item: PendingStationItem) => {
      const key = `${item.orderId}:${item.itemId}`;
      if (busyItems.has(key)) return;
      if (item.pendingQty <= 1) {
        await handleDeliverOne(item);
        return;
      }
      Alert.alert(
        'Marcar todo este item',
        `Marcar ${item.pendingQty} unidades restantes de "${item.productName}" como entregadas?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Sí, todo',
            onPress: async () => {
              setBusyItems((prev) => new Set(prev).add(key));
              try {
                await kitchenOrderService.deliverItemAll(
                  item.orderId,
                  item.itemId,
                  item.pendingQty,
                );
              } catch (e) {
                Alert.alert(
                  'Error',
                  e instanceof Error ? e.message : 'No se pudo marcar',
                );
              } finally {
                setBusyItems((prev) => {
                  const next = new Set(prev);
                  next.delete(key);
                  return next;
                });
              }
            },
          },
        ],
      );
    },
    [busyItems, handleDeliverOne],
  );

  // Entrega una ronda de un pack product (tobo/caja) e imprime ticket de ronda
  const handleDeliverRound = useCallback(
    async (item: PendingStationItem) => {
      const key = `${item.orderId}:${item.itemId}`;
      if (busyItems.has(key)) return;
      const delta = Math.min(ROUND_SIZE, item.pendingQty);
      if (delta <= 0) return;
      setBusyItems((prev) => new Set(prev).add(key));
      try {
        await kitchenOrderService.deliverItem(item.orderId, item.itemId, delta);
        const newDelivered = item.deliveredQty + delta;
        const rondaNum = Math.ceil(newDelivered / ROUND_SIZE);
        // Imprimir ticket de ronda fire-and-forget
        enqueuePrintRonda({
          orderNumber: item.orderNumber ?? item.orderId.slice(-6).toUpperCase(),
          tableName: item.tableName ?? item.sector,
          productName: item.productName,
          rondaNum,
          unitsThisRound: delta,
          totalDelivered: newDelivered,
          totalUnits: item.quantity,
          bartenderName: user?.name,
          time: new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }),
        }).catch(() => {
          // El error de impresion no bloquea la entrega
        });
      } catch (e) {
        Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo servir la ronda');
      } finally {
        setBusyItems((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }
    },
    [busyItems, user?.name],
  );

  const handleDeliverAllOrder = useCallback(
    async (group: OrderGroup) => {
      if (busyOrders.has(group.orderId)) return;
      Alert.alert(
        'Listo todo',
        `Marcar TODOS los ${group.totalPendingUnits} items pendientes de esta orden como entregados?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Sí, todo listo',
            style: 'default',
            onPress: async () => {
              setBusyOrders((prev) => new Set(prev).add(group.orderId));
              try {
                await kitchenOrderService.deliverStation(group.orderId, station);
              } catch (e) {
                Alert.alert(
                  'Error',
                  e instanceof Error ? e.message : 'No se pudo marcar',
                );
              } finally {
                setBusyOrders((prev) => {
                  const next = new Set(prev);
                  next.delete(group.orderId);
                  return next;
                });
              }
            },
          },
        ],
      );
    },
    [busyOrders, station],
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 600);
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const stationLabel = station === 'KITCHEN' ? 'Cocina' : 'Barra';
  const stationIcon = station === 'KITCHEN' ? 'restaurant' : 'wine';

  return (
    <View style={styles.container}>
      {/* Header con totales y logout */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Ionicons name={stationIcon as 'restaurant' | 'wine'} size={28} color={COLORS.primary} />
          <View>
            <Text style={styles.headerTitle}>{stationLabel}</Text>
            <Text style={styles.headerSubtitle}>
              {totalPendingUnits} pendientes · {groups.length} orden(es) · {user?.name ?? '...'}
            </Text>
          </View>
        </View>
        <TouchableOpacity onPress={() => void signOut()} style={styles.logoutBtn}>
          <Ionicons name="log-out-outline" size={22} color={COLORS.textSecondary} />
        </TouchableOpacity>
      </View>

      {groups.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="checkmark-circle" size={64} color={COLORS.success} />
          <Text style={styles.emptyTitle}>Todo al dia</Text>
          <Text style={styles.emptySubtitle}>
            No hay items pendientes de {stationLabel.toLowerCase()}.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={COLORS.primary}
            />
          }
        >
          {groups.map((group) => {
            const orderBusy = busyOrders.has(group.orderId);
            const isOld = group.oldestMinutes >= 15;
            return (
              <View
                key={group.orderId}
                style={[styles.orderCard, isOld && styles.orderCardUrgent]}
              >
                {/* Cabecera de la orden */}
                <View style={styles.orderHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.orderTitle}>
                      {group.tableName ?? group.sector ?? 'Para llevar'}
                    </Text>
                    <Text style={styles.orderSubtitle}>
                      {group.orderNumber ?? `#${group.orderId.slice(-6).toUpperCase()}`}
                      {group.waiterName ? ` · ${group.waiterName}` : ''}
                      {group.customerAlias ? ` · ${group.customerAlias}` : ''}
                    </Text>
                  </View>
                  <View style={[styles.timeBadge, isOld && styles.timeBadgeUrgent]}>
                    <Ionicons
                      name="time-outline"
                      size={14}
                      color={isOld ? COLORS.error : COLORS.textSecondary}
                    />
                    <Text style={[styles.timeBadgeText, isOld && styles.timeBadgeTextUrgent]}>
                      {group.oldestMinutes} min
                    </Text>
                  </View>
                </View>

                {/* Items */}
                {group.items.map((item) => {
                  const itemKey = `${item.orderId}:${item.itemId}`;
                  const itemBusy = busyItems.has(itemKey) || orderBusy;
                  const isPack = (item.presentationQty ?? 0) > 0;

                  if (isPack) {
                    // ── UI de rondas para tobos/cajas ──
                    const totalUnits = item.quantity;
                    const delivered = item.deliveredQty;
                    const pending = item.pendingQty;
                    const progress = totalUnits > 0 ? delivered / totalUnits : 0;
                    const completedRounds = delivered > 0 ? Math.ceil(delivered / ROUND_SIZE) : 0;
                    const nextRoundUnits = Math.min(ROUND_SIZE, pending);
                    return (
                      <View key={item.itemId} style={styles.packRow}>
                        {/* Header del pack */}
                        <View style={styles.packHeader}>
                          <View style={{ flex: 1 }}>
                            <View style={styles.packTitleRow}>
                              <Ionicons name="beer-outline" size={16} color={COLORS.primary} />
                              <Text style={styles.packName}>{item.productName}</Text>
                              {completedRounds > 0 && (
                                <View style={styles.rondaBadge}>
                                  <Text style={styles.rondaBadgeText}>
                                    Ronda #{completedRounds}
                                  </Text>
                                </View>
                              )}
                            </View>
                            {item.notes ? (
                              <Text style={styles.itemNotes}>{item.notes}</Text>
                            ) : null}
                          </View>
                          <Text style={styles.packProgress}>
                            {delivered}/{totalUnits}
                          </Text>
                        </View>
                        {/* Barra de progreso */}
                        <View style={styles.progressBar}>
                          <View style={[styles.progressFill, { width: `${progress * 100}%` as `${number}%` }]} />
                        </View>
                        <Text style={styles.packSubtitle}>
                          {pending} cervezas pendientes · siguiente ronda: {nextRoundUnits}
                        </Text>
                        {/* Botones de ronda */}
                        <View style={styles.packActions}>
                          <TouchableOpacity
                            onPress={() => void handleDeliverRound(item)}
                            disabled={itemBusy || pending === 0}
                            style={[styles.btnRound, (itemBusy || pending === 0) && styles.btnDisabled]}
                          >
                            {itemBusy ? (
                              <ActivityIndicator size="small" color="#fff" />
                            ) : (
                              <>
                                <Ionicons name="beer" size={16} color="#fff" />
                                <Text style={styles.btnRoundText}>
                                  Servir ronda ({nextRoundUnits})
                                </Text>
                              </>
                            )}
                          </TouchableOpacity>
                          {pending > ROUND_SIZE && (
                            <TouchableOpacity
                              onPress={() => void handleDeliverAllOfItem(item)}
                              disabled={itemBusy}
                              style={[styles.btnSecondary, itemBusy && styles.btnDisabled]}
                            >
                              <Text style={styles.btnSecondaryText}>Todo</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    );
                  }

                  // ── UI normal para items individuales ──
                  return (
                    <View key={item.itemId} style={styles.itemRow}>
                      <View style={styles.itemInfo}>
                        <Text style={styles.itemName}>{item.productName}</Text>
                        <Text style={styles.itemQty}>
                          Pendientes:{' '}
                          <Text style={styles.itemQtyHighlight}>{item.pendingQty}</Text>{' '}
                          de {item.quantity}
                        </Text>
                        {item.notes ? (
                          <Text style={styles.itemNotes}>{item.notes}</Text>
                        ) : null}
                      </View>
                      <View style={styles.itemActions}>
                        <TouchableOpacity
                          onPress={() => void handleDeliverOne(item)}
                          disabled={itemBusy}
                          style={[styles.btnPrimary, itemBusy && styles.btnDisabled]}
                        >
                          {itemBusy ? (
                            <ActivityIndicator size="small" color="#fff" />
                          ) : (
                            <>
                              <Ionicons name="add" size={16} color="#fff" />
                              <Text style={styles.btnPrimaryText}>Listo 1</Text>
                            </>
                          )}
                        </TouchableOpacity>
                        {item.pendingQty > 1 && (
                          <TouchableOpacity
                            onPress={() => void handleDeliverAllOfItem(item)}
                            disabled={itemBusy}
                            style={[styles.btnSecondary, itemBusy && styles.btnDisabled]}
                          >
                            <Text style={styles.btnSecondaryText}>Listo {item.pendingQty}</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  );
                })}

                {/* Boton Listo todo */}
                <TouchableOpacity
                  onPress={() => void handleDeliverAllOrder(group)}
                  disabled={orderBusy}
                  style={[styles.btnDeliverAll, orderBusy && styles.btnDisabled]}
                >
                  {orderBusy ? (
                    <ActivityIndicator size="small" color={COLORS.primary} />
                  ) : (
                    <>
                      <Ionicons name="checkmark-done" size={18} color={COLORS.primary} />
                      <Text style={styles.btnDeliverAllText}>
                        Listo todo ({group.totalPendingUnits} items)
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            );
          })}
          <View style={{ height: 24 }} />
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg, paddingTop: SPACING.xl, paddingBottom: SPACING.md,
    backgroundColor: COLORS.backgroundSecondary, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  headerTitle: { color: COLORS.text, fontSize: FONT_SIZE.xl, fontWeight: FONT_WEIGHT.bold },
  headerSubtitle: { color: COLORS.textSecondary, fontSize: FONT_SIZE.sm, marginTop: 2 },
  logoutBtn: { padding: SPACING.sm },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: SPACING.xl },
  emptyTitle: { color: COLORS.text, fontSize: FONT_SIZE.xl, fontWeight: FONT_WEIGHT.bold, marginTop: SPACING.md },
  emptySubtitle: { color: COLORS.textSecondary, fontSize: FONT_SIZE.md, marginTop: SPACING.sm, textAlign: 'center' },
  listContent: { padding: SPACING.md },
  orderCard: {
    backgroundColor: COLORS.backgroundSecondary, borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md, marginBottom: SPACING.md, borderWidth: 1, borderColor: COLORS.border,
  },
  orderCardUrgent: { borderColor: COLORS.error, borderWidth: 2 },
  orderHeader: {
    flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.md,
    paddingBottom: SPACING.sm, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  orderTitle: { color: COLORS.text, fontSize: FONT_SIZE.lg, fontWeight: FONT_WEIGHT.bold },
  orderSubtitle: { color: COLORS.textSecondary, fontSize: FONT_SIZE.sm, marginTop: 2 },
  timeBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: SPACING.sm, paddingVertical: 4,
    backgroundColor: COLORS.background, borderRadius: BORDER_RADIUS.full,
  },
  timeBadgeUrgent: { backgroundColor: `${COLORS.error}20` },
  timeBadgeText: { color: COLORS.textSecondary, fontSize: FONT_SIZE.xs, fontWeight: FONT_WEIGHT.semibold },
  timeBadgeTextUrgent: { color: COLORS.error },
  // Items normales
  itemRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: SPACING.sm,
    borderBottomWidth: 1, borderBottomColor: `${COLORS.border}40`,
  },
  itemInfo: { flex: 1 },
  itemName: { color: COLORS.text, fontSize: FONT_SIZE.md, fontWeight: FONT_WEIGHT.semibold },
  itemQty: { color: COLORS.textSecondary, fontSize: FONT_SIZE.sm, marginTop: 2 },
  itemQtyHighlight: { color: COLORS.primary, fontWeight: FONT_WEIGHT.bold },
  itemNotes: { color: COLORS.warning, fontSize: FONT_SIZE.xs, fontStyle: 'italic', marginTop: 2 },
  itemActions: { flexDirection: 'row', gap: SPACING.xs },
  // Botones normales
  btnPrimary: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.md, minWidth: 80, justifyContent: 'center',
  },
  btnPrimaryText: { color: '#fff', fontSize: FONT_SIZE.sm, fontWeight: FONT_WEIGHT.bold },
  btnSecondary: {
    backgroundColor: 'transparent', paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.md, borderWidth: 1, borderColor: COLORS.primary, justifyContent: 'center',
  },
  btnSecondaryText: { color: COLORS.primary, fontSize: FONT_SIZE.sm, fontWeight: FONT_WEIGHT.semibold },
  btnDisabled: { opacity: 0.5 },
  btnDeliverAll: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm,
    marginTop: SPACING.md, paddingVertical: SPACING.md, borderWidth: 2, borderColor: COLORS.primary,
    borderRadius: BORDER_RADIUS.md, backgroundColor: `${COLORS.primary}10`,
  },
  btnDeliverAllText: { color: COLORS.primary, fontSize: FONT_SIZE.md, fontWeight: FONT_WEIGHT.bold },
  // Pack products (tobos/cajas)
  packRow: {
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: `${COLORS.border}40`,
  },
  packHeader: {
    flexDirection: 'row', alignItems: 'flex-start', marginBottom: SPACING.sm,
  },
  packTitleRow: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, flexWrap: 'wrap',
  },
  packName: {
    color: COLORS.text, fontSize: FONT_SIZE.md, fontWeight: FONT_WEIGHT.bold,
  },
  rondaBadge: {
    backgroundColor: `${COLORS.primary}25`, borderRadius: BORDER_RADIUS.full,
    paddingHorizontal: SPACING.sm, paddingVertical: 2,
  },
  rondaBadgeText: {
    color: COLORS.primary, fontSize: FONT_SIZE.xs, fontWeight: FONT_WEIGHT.bold,
  },
  packProgress: {
    color: COLORS.primary, fontSize: FONT_SIZE.lg, fontWeight: FONT_WEIGHT.bold,
    marginLeft: SPACING.sm,
  },
  progressBar: {
    height: 6, backgroundColor: `${COLORS.border}80`,
    borderRadius: 3, marginBottom: SPACING.xs, overflow: 'hidden',
  },
  progressFill: {
    height: 6, backgroundColor: COLORS.primary, borderRadius: 3,
  },
  packSubtitle: {
    color: COLORS.textSecondary, fontSize: FONT_SIZE.xs, marginBottom: SPACING.sm,
  },
  packActions: { flexDirection: 'row', gap: SPACING.sm },
  btnRound: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, backgroundColor: COLORS.primary, paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
  },
  btnRoundText: { color: '#fff', fontSize: FONT_SIZE.sm, fontWeight: FONT_WEIGHT.bold },
});
