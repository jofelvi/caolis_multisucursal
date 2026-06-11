import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  Animated,
  ScrollView,
  Dimensions,
  AppState,
  AppStateStatus,
  Alert,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SPACING, FONT_SIZE, FONT_WEIGHT, BORDER_RADIUS } from '../../constants';
import { tableService, orderService } from '../../services';
import { Table, TableStatusEnum, UserRoleEnum, ZoneSectorEnum } from '../../types';
import { RootStackParamList } from '../../navigation/types';
import { TableCard, TransferModal } from '../../components';
import { useAuthStore, useWaiterOrderStore } from '../../store';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface StatusStat {
  label: string;
  color: string;
  icon: keyof typeof Ionicons.glyphMap;
  count: number;
}

interface TableOrderInfo {
  waiterName: string;
  waiterId: string;
  customerAlias?: string | null;
  createdAt?: Date | null;
}

export const TablesScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const role = useAuthStore((s) => s.role);
  const user = useAuthStore((s) => s.user);
  const customer = useAuthStore((s) => s.customer);
  const isCashier = role === UserRoleEnum.CASHIER;
  const isWaiter = role === UserRoleEnum.WAITER;
  const [tables, setTables] = useState<Table[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [transferSource, setTransferSource] = useState<{
    id: string;
    tableId?: string | null;
    tableName?: string | null;
    sector?: ZoneSectorEnum | null;
  } | null>(null);
  const [waiterMap, setWaiterMap] = useState<Record<string, TableOrderInfo>>({});
  const fadeAnim = React.useRef(new Animated.Value(0)).current;

  // Mantener la ultima snapshot para poder refrescar sin desmontar
  const refreshTablesRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    const unsubscribe = tableService.subscribeToTables((updatedTables) => {
      setTables(updatedTables);
      setIsLoading(false);
      setIsRefreshing(false);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }).start();
    });

    refreshTablesRef.current = async () => {
      try {
        const fresh = await tableService.getAllTables();
        setTables(fresh);
      } catch (err) {
        console.error('[TablesScreen] refresh error', err);
      }
    };

    return () => unsubscribe();
  }, []);

  // Android suspende sockets con pantalla bloqueada: socket.connected puede
  // decir true pero no recibir eventos. Al volver al foreground forzamos
  // re-fetch HTTP para sincronizar el estado sin depender del socket.
  useEffect(() => {
    const onAppStateChange = (state: AppStateStatus) => {
      if (state === 'active') {
        void refreshTablesRef.current();
      }
    };
    const sub = AppState.addEventListener('change', onAppStateChange);
    return () => sub.remove();
  }, []);

  // Tambien refetch al volver al tab Mesas desde otra pantalla (Menu, Perfil, etc.)
  useFocusEffect(
    useCallback(() => {
      void refreshTablesRef.current();
    }, []),
  );

  // Cargar nombres e IDs de mesoneros para mesas ocupadas
  useEffect(() => {
    const occupied = tables.filter((t) => t.status === TableStatusEnum.OCCUPIED && t.orderId);
    if (occupied.length === 0) {
      setWaiterMap({});
      return;
    }
    const fetchWaiters = async () => {
      const map: Record<string, TableOrderInfo> = {};
      for (const table of occupied) {
        if (!table.orderId) continue;
        try {
          const order = await orderService.getOrderById(table.orderId);
          if (order) {
            map[table.id] = {
              waiterName: order.waiterName ?? '',
              waiterId: order.waiterId ?? order.userId ?? '',
              customerAlias: order.customerAlias ?? null,
              createdAt: order.createdAt ?? null,
            };
          }
        } catch {
          // Silenciar error individual
        }
      }
      setWaiterMap(map);
    };
    fetchWaiters();
  }, [tables]);

  const onRefresh = useCallback(() => {
    setIsRefreshing(true);
    tableService.getAllTables().then((data) => {
      setTables(data);
      setIsRefreshing(false);
    });
  }, []);

  const performClaimAndNavigate = async (
    table: Table,
    userId: string,
    waiterName: string,
  ) => {
    try {
      await tableService.claimTable(table.id, userId, waiterName);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'No se pudo tomar la mesa.';
      Alert.alert('Mesa no disponible', msg);
      void refreshTablesRef.current();
      return;
    }

    if (isCashier) {
      navigation.navigate('CashierCreateOrder', {
        tableId: table.id,
        tableName: table.name,
      });
    } else {
      navigation.navigate('WaiterCreateOrder', {
        tableId: table.id,
        tableName: table.name,
      });
    }
  };

  const handleTablePress = async (table: Table) => {
    // Mesa con orden activa: ir al detalle.
    if (table.status === TableStatusEnum.OCCUPIED && table.orderId) {
      navigation.navigate('OrderDetail', { orderId: table.orderId });
      return;
    }

    const userId = user?.uid ?? customer?.id;
    if (!userId) {
      Alert.alert('Error', 'No se pudo identificar tu usuario.');
      return;
    }
    const waiterName = customer?.name ?? 'Mesonero';

    // Mesa OCCUPIED pero sin orden (solo claim): si es MIA, permitir
    // continuar el armado de pedido. Si es de otro, informar.
    if (
      table.status === TableStatusEnum.OCCUPIED &&
      !table.orderId &&
      table.claimedBy
    ) {
      if (table.claimedBy === userId) {
        if (isCashier) {
          navigation.navigate('CashierCreateOrder', {
            tableId: table.id,
            tableName: table.name,
          });
        } else {
          navigation.navigate('WaiterCreateOrder', {
            tableId: table.id,
            tableName: table.name,
          });
        }
        return;
      }
      Alert.alert(
        'Mesa en uso',
        `${table.claimedByName ?? 'Otro mesonero'} esta armando un pedido en esta mesa.`,
      );
      return;
    }

    if (table.status !== TableStatusEnum.ISAVAILABLE) return;

    // Proteccion contra perder productos en curso: si el mesonero ya esta
    // armando un pedido en OTRA mesa (carrito con items + tableId distinto),
    // no liberamos automaticamente — preguntamos.
    const store = useWaiterOrderStore.getState();
    const hasInProgress =
      store.items.length > 0 &&
      !!store.tableId &&
      store.tableId !== table.id;

    if (hasInProgress) {
      const prevTableId = store.tableId;
      const prevTableName = store.tableName || 'mesa anterior';
      Alert.alert(
        'Pedido en progreso',
        `Tienes productos pendientes en ${prevTableName}. ¿Que deseas hacer?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: `Volver a ${prevTableName}`,
            onPress: () => {
              if (isCashier) {
                navigation.navigate('CashierCreateOrder', {
                  tableId: prevTableId,
                  tableName: store.tableName,
                });
              } else {
                navigation.navigate('WaiterCreateOrder', {
                  tableId: prevTableId,
                  tableName: store.tableName,
                });
              }
            },
          },
          {
            text: 'Descartar y cambiar',
            style: 'destructive',
            onPress: async () => {
              await tableService.releaseTable(prevTableId, userId);
              store.clearOrder();
              await performClaimAndNavigate(table, userId, waiterName);
            },
          },
        ],
      );
      return;
    }

    await performClaimAndNavigate(table, userId, waiterName);
  };

  const handleTableLongPress = async (table: Table) => {
    if (table.status !== TableStatusEnum.OCCUPIED || !table.orderId) return;
    const order = await orderService.getOrderById(table.orderId);
    if (!order) return;
    setTransferSource({
      id: order.id,
      tableId: table.id,
      tableName: table.name,
      sector: order.sector,
    });
  };

  // Mesas asignadas al mesonero actual
  const myTables = useMemo(() => {
    if (!isWaiter || !user?.uid) return [];
    return tables.filter(
      (t) =>
        t.status === TableStatusEnum.OCCUPIED &&
        waiterMap[t.id]?.waiterId === user.uid
    );
  }, [tables, waiterMap, isWaiter, user?.uid]);

  // Mesas restantes (todas menos las del mesonero en la seccion "Mis Mesas")
  const otherTables = useMemo(() => {
    if (!isWaiter || myTables.length === 0) return tables;
    const myTableIds = new Set(myTables.map((t) => t.id));
    return tables.filter((t) => !myTableIds.has(t.id));
  }, [tables, myTables, isWaiter]);

  const stats: StatusStat[] = [
    {
      label: 'Disponibles',
      color: COLORS.success,
      icon: 'checkmark-circle-outline' as keyof typeof Ionicons.glyphMap,
      count: tables.filter((t) => t.status === TableStatusEnum.ISAVAILABLE).length,
    },
    {
      label: 'Ocupadas',
      color: COLORS.error,
      icon: 'people-outline' as keyof typeof Ionicons.glyphMap,
      count: tables.filter((t) => t.status === TableStatusEnum.OCCUPIED).length,
    },
    {
      label: 'Reservadas',
      color: COLORS.info,
      icon: 'bookmark-outline' as keyof typeof Ionicons.glyphMap,
      count: tables.filter((t) => t.status === TableStatusEnum.RESERVED).length,
    },
    {
      label: 'En limpieza',
      color: COLORS.textSecondary,
      icon: 'sparkles-outline' as keyof typeof Ionicons.glyphMap,
      count: tables.filter((t) => t.status === TableStatusEnum.CLEANING).length,
    },
  ].filter((s) => s.count > 0);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <View style={styles.loadingIcon}>
          <Ionicons name="grid-outline" size={36} color={COLORS.primary} />
        </View>
        <Text style={styles.loadingText}>Cargando mesas...</Text>
      </View>
    );
  }

  const waiterDisplayName = customer?.name ?? 'Mesonero';

  const renderMyTablesSection = () => {
    if (!isWaiter || myTables.length === 0) return null;
    return (
      <View style={styles.myTablesSection}>
        <View style={styles.myTablesHeader}>
          <View style={styles.myTablesIconContainer}>
            <Ionicons name="person-circle-outline" size={22} color={COLORS.primary} />
          </View>
          <View style={styles.myTablesHeaderText}>
            <Text style={styles.myTablesTitle}>Mis Mesas</Text>
            <Text style={styles.myTablesSubtitle}>
              {myTables.length} mesa{myTables.length !== 1 ? 's' : ''} atendiendo
              {waiterDisplayName !== 'Mesonero' ? ` · ${waiterDisplayName}` : ''}
            </Text>
          </View>
          <View style={styles.myTablesCountBadge}>
            <Text style={styles.myTablesCountText}>{myTables.length}</Text>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.myTablesScroll}
        >
          {myTables.map((table) => (
            <View key={table.id} style={styles.myTableCardWrapper}>
              <View style={styles.myTableHighlight} />
              <TableCard
                table={table}
                onPress={() => handleTablePress(table)}
                onLongPress={() => handleTableLongPress(table)}
                waiterName={waiterMap[table.id]?.waiterName}
                customerAlias={waiterMap[table.id]?.customerAlias}
                orderStartTime={waiterMap[table.id]?.createdAt}
              />
            </View>
          ))}
        </ScrollView>
      </View>
    );
  };

  const renderHeader = () => (
    <View>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Mesas del Restaurante</Text>
          <Text style={styles.subtitle}>
            {tables.length} mesa{tables.length !== 1 ? 's' : ''} en total
          </Text>
        </View>
      </View>

      {/* Stats chips */}
      {stats.length > 0 && (
        <View style={styles.statsRow}>
          {stats.map((stat) => (
            <View key={stat.label} style={[styles.statChip, { borderColor: `${stat.color}40` }]}>
              <Ionicons name={stat.icon} size={14} color={stat.color} />
              <Text style={[styles.statCount, { color: stat.color }]}>{stat.count}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Seccion Mis Mesas */}
      {renderMyTablesSection()}

      {/* Separador si hay mis mesas y otras mesas */}
      {isWaiter && myTables.length > 0 && otherTables.length > 0 && (
        <View style={styles.allTablesSectionHeader}>
          <View style={styles.sectionDivider} />
          <Text style={styles.allTablesLabel}>Todas las mesas</Text>
          <View style={styles.sectionDivider} />
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
        <FlatList
          data={otherTables}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={otherTables.length > 0 ? styles.row : undefined}
          contentContainerStyle={styles.list}
          ListHeaderComponent={renderHeader}
          renderItem={({ item }) => (
            <TableCard
              table={item}
              onPress={() => handleTablePress(item)}
              onLongPress={() => handleTableLongPress(item)}
              waiterName={waiterMap[item.id]?.waiterName}
              customerAlias={waiterMap[item.id]?.customerAlias}
              orderStartTime={waiterMap[item.id]?.createdAt}
            />
          )}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
          ListEmptyComponent={
            myTables.length === 0 ? (
              <View style={styles.emptyContainer}>
                <View style={styles.emptyIconContainer}>
                  <Ionicons name="grid-outline" size={48} color={`${COLORS.primary}60`} />
                </View>
                <Text style={styles.emptyTitle}>Sin mesas configuradas</Text>
                <Text style={styles.emptyText}>Contacta al administrador para agregar mesas</Text>
              </View>
            ) : null
          }
        />
      </Animated.View>

      {transferSource && (
        <TransferModal
          visible={!!transferSource}
          onClose={() => setTransferSource(null)}
          sourceOrder={transferSource}
          onTransferComplete={() => setTransferSource(null)}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  title: {
    fontSize: FONT_SIZE.xxl,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
  },
  subtitle: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: SPACING.lg,
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: BORDER_RADIUS.full,
    borderWidth: 1,
  },
  statCount: {
    fontSize: FONT_SIZE.sm,
    fontWeight: FONT_WEIGHT.bold,
  },
  statLabel: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textSecondary,
  },
  // ---- Mis Mesas section ----
  myTablesSection: {
    marginBottom: SPACING.md,
  },
  myTablesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  myTablesIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: `${COLORS.primary}20`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  myTablesHeaderText: {
    flex: 1,
  },
  myTablesTitle: {
    fontSize: FONT_SIZE.lg,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.primary,
  },
  myTablesSubtitle: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  myTablesCountBadge: {
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
  },
  myTablesCountText: {
    fontSize: FONT_SIZE.sm,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.background,
  },
  myTablesScroll: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.md,
  },
  myTableCardWrapper: {
    position: 'relative',
    width: (SCREEN_WIDTH - SPACING.lg * 3) / 2,
  },
  myTableHighlight: {
    position: 'absolute',
    top: -2,
    left: -2,
    right: -2,
    bottom: SPACING.md - 2,
    borderRadius: BORDER_RADIUS.xl + 2,
    borderWidth: 2,
    borderColor: COLORS.primary,
    zIndex: 1,
    pointerEvents: 'none',
  },
  // ---- All tables divider ----
  allTablesSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
    gap: SPACING.md,
  },
  sectionDivider: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  allTablesLabel: {
    fontSize: FONT_SIZE.sm,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.textSecondary,
  },
  // ---- Grid & list ----
  list: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    paddingBottom: 100,
  },
  row: {
    justifyContent: 'space-between',
  },
  // ---- Loading / Empty ----
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    gap: SPACING.lg,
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
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: SPACING.xxxl,
    gap: SPACING.md,
  },
  emptyIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  emptyTitle: {
    fontSize: FONT_SIZE.lg,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.text,
  },
  emptyText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});
