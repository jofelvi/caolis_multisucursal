import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, SPACING, FONT_SIZE, FONT_WEIGHT, SHADOWS, BORDER_RADIUS } from '../../constants';
import { productService, orderService, categoryService, printQueueService, tableService } from '../../services';
import { waiterAssignmentService } from '../../services/waiterAssignmentService';
import { cashRegisterService } from '../../services/cashRegisterService';
import { Product, Category, ZoneSectorEnum } from '../../types';
import { RootStackParamList } from '../../navigation/types';
import { useWaiterOrderStore, useAuthStore } from '../../store';

const SECTOR_LABELS: Record<ZoneSectorEnum, string> = {
  [ZoneSectorEnum.PISCINA]: '\u{1F3CA} Piscina',
  [ZoneSectorEnum.TENIS]: '\u{1F3BE} Tenis',
  [ZoneSectorEnum.FUTBOL]: '\u26BD Futbol',
  [ZoneSectorEnum.BEISBOL]: '\u26BE Beisbol',
  [ZoneSectorEnum.SALON_PRINCIPAL]: '\u{1F3DB}\uFE0F Salon Principal',
  [ZoneSectorEnum.CANCHAS]: '\u{1F3DF}\uFE0F Canchas',
};

interface WaiterOption {
  waiterId: string;
  waiterName: string;
}

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type ScreenRouteProp = RouteProp<RootStackParamList, 'CashierCreateOrder'>;

export const CashierCreateOrderScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<ScreenRouteProp>();
  const { tableId, tableName, sector: sectorParam } = route.params ?? {};
  const sector = sectorParam as ZoneSectorEnum | undefined;
  const isZoneMode = !!sector && !tableId;
  const user = useAuthStore((s) => s.user);

  const {
    items,
    notes,
    addItem,
    removeItem,
    updateQuantity,
    setTable,
    setSector,
    setNotes,
    getSubtotal,
    getItemCount,
    clearOrder,
  } = useWaiterOrderStore();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState('__all__');
  const [searchText, setSearchText] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);

  // Waiter picker state
  const [availableWaiters, setAvailableWaiters] = useState<WaiterOption[]>([]);
  const [selectedWaiter, setSelectedWaiter] = useState<WaiterOption | null>(null);
  const [showWaiterPicker, setShowWaiterPicker] = useState(false);

  const orderCreatedRef = useRef(false);

  useEffect(() => {
    if (isZoneMode && sector) {
      setSector(sector);
    } else if (tableId && tableName) {
      setTable(tableId, tableName);
    }
    return () => { clearOrder(); };
  }, [tableId, tableName, sector, isZoneMode, setTable, setSector, clearOrder]);

  // Heartbeat del claim de mesa mientras el cajero arma el pedido;
  // release automatico al salir sin crear orden.
  useEffect(() => {
    if (isZoneMode || !tableId) return;
    const waiterId = user?.uid;
    if (!waiterId) return;

    void tableService.heartbeatTable(tableId, waiterId);
    const iv = setInterval(() => {
      void tableService.heartbeatTable(tableId, waiterId);
    }, 60_000);

    return () => {
      clearInterval(iv);
      if (!orderCreatedRef.current) {
        void tableService.releaseTable(tableId, waiterId);
      }
    };
  }, [isZoneMode, tableId, user?.uid]);

  const loadData = useCallback(async () => {
    try {
      const [cats, prods, waiters] = await Promise.all([
        categoryService.getActiveCategories(),
        productService.getActiveProducts(),
        waiterAssignmentService.getActiveWaiters(),
      ]);
      setCategories(cats);
      setProducts(prods);
      setAvailableWaiters(waiters);
    } catch (err) {
      console.error('Error cargando datos:', err);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredProducts = useMemo(() => {
    let result = products;
    if (selectedCategoryId !== '__all__') {
      result = result.filter((p) => p.categoryId === selectedCategoryId);
    }
    if (searchText.trim()) {
      const q = searchText.toLowerCase().trim();
      result = result.filter((p) => p.name.toLowerCase().includes(q));
    }
    return result;
  }, [products, selectedCategoryId, searchText]);

  const getItemQuantity = (productId: string): number => {
    const item = items.find((i) => i.product.id === productId);
    return item?.quantity ?? 0;
  };

  const handleAddProduct = (product: Product) => {
    addItem(product);
  };

  const handleRemoveProduct = (productId: string) => {
    const qty = getItemQuantity(productId);
    if (qty <= 1) {
      removeItem(productId);
    } else {
      updateQuantity(productId, qty - 1);
    }
  };

  const createOrderAndComanda = async (): Promise<string | null> => {
    if (items.length === 0) {
      Alert.alert('Sin productos', 'Agrega al menos un producto');
      return null;
    }
    if (!user) {
      Alert.alert('Error', 'No se pudo identificar al cajero');
      return null;
    }

    // createCashierOrder reserva la mesa atomicamente en el backend
    // (aceptando un claim previo del mismo waiter/cajero).
    const newOrderId = await orderService.createCashierOrder(user.uid, items, {
      tableId: isZoneMode ? undefined : tableId,
      tableName: isZoneMode ? undefined : tableName,
      notes: notes || undefined,
      sector,
      waiterId: selectedWaiter?.waiterId,
      waiterName: selectedWaiter?.waiterName,
    });
    orderCreatedRef.current = true;

    // Encolar comanda para impresion
    const comandaItems = items.map((ci) => ({
      productId: ci.product.id,
      productName: ci.product.name,
      quantity: ci.quantity,
      unitPrice: ci.product.price,
      totalPrice: ci.product.price * ci.quantity,
      notes: ci.notes ?? null,
      station: ci.product.station ?? null,
    }));
    printQueueService.enqueuePrintComanda(
      { id: newOrderId, tableId, tableName, sector: sector ?? null, notes: notes ?? null },
      comandaItems,
      { waiterName: selectedWaiter?.waiterName ?? undefined, cajaSummary: true },
    ).catch((err) => console.error('[PrintQueue] Error encolando comanda:', err));

    // Log event en sesion de caja activa
    cashRegisterService.getActiveSession(user.uid).then((session) => {
      if (session) {
        const locationLabel = isZoneMode && sector ? sector : tableName ?? 'Para llevar';
        cashRegisterService.logEvent(session.id, {
          type: 'order_created',
          description: `Orden #${newOrderId.slice(-6).toUpperCase()} creada para ${locationLabel}`,
          orderId: newOrderId,
        }).catch(() => {});
      }
    }).catch(() => {});

    return newOrderId;
  };

  const handleSendOrder = async () => {
    setIsSending(true);
    try {
      const orderId = await createOrderAndComanda();
      if (!orderId) { setIsSending(false); return; }

      clearOrder();
      const locationLabel = isZoneMode && sector
        ? SECTOR_LABELS[sector]
        : tableName ?? 'Para llevar';
      Alert.alert('Pedido enviado', `Pedido registrado para ${locationLabel}`, [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch {
      Alert.alert('Error', 'No se pudo enviar el pedido. Intenta de nuevo.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSendAndCharge = async () => {
    setIsSending(true);
    try {
      const orderId = await createOrderAndComanda();
      if (!orderId) { setIsSending(false); return; }

      clearOrder();
      navigation.replace('CashierPayment', {
        orderId,
        tableId: isZoneMode ? undefined : tableId,
      });
    } catch {
      Alert.alert('Error', 'No se pudo enviar el pedido. Intenta de nuevo.');
    } finally {
      setIsSending(false);
    }
  };

  const itemCount = getItemCount();
  const subtotal = getSubtotal();
  const serviceCharge = selectedWaiter ? subtotal * 0.10 : 0;
  const totalWithService = subtotal + serviceCharge;

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <View style={styles.loadingIcon}>
          <Ionicons name="restaurant-outline" size={36} color={COLORS.primary} />
        </View>
        <Text style={styles.loadingText}>Cargando productos...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Encabezado de mesa/zona */}
      <View style={styles.tableHeader}>
        <View style={styles.tableHeaderLeft}>
          <View style={styles.tableIconContainer}>
            <Ionicons
              name={isZoneMode ? 'map-outline' : 'restaurant-outline'}
              size={18}
              color={COLORS.primary}
            />
          </View>
          <Text style={styles.tableHeaderText}>
            {isZoneMode && sector ? SECTOR_LABELS[sector] : tableName ?? 'Para llevar'}
          </Text>
        </View>
        {itemCount > 0 && (
          <View style={styles.itemCountBadge}>
            <Text style={styles.itemCountText}>{itemCount} producto{itemCount !== 1 ? 's' : ''}</Text>
          </View>
        )}
      </View>

      {/* Selector de mesonero */}
      <TouchableOpacity
        style={styles.waiterSelector}
        onPress={() => setShowWaiterPicker(true)}
        activeOpacity={0.8}
      >
        <Ionicons name="person-outline" size={18} color={selectedWaiter ? COLORS.primary : COLORS.textSecondary} />
        <Text style={[styles.waiterSelectorText, selectedWaiter && styles.waiterSelectorTextActive]}>
          {selectedWaiter ? selectedWaiter.waiterName : 'Sin mesonero (sin servicio 10%)'}
        </Text>
        <Ionicons name="chevron-down" size={16} color={COLORS.textSecondary} />
      </TouchableOpacity>

      {/* Busqueda */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color={COLORS.textSecondary} />
        <TextInput
          style={styles.searchInput}
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Buscar productos..."
          placeholderTextColor={COLORS.textSecondary}
        />
        {searchText.length > 0 && (
          <TouchableOpacity onPress={() => setSearchText('')}>
            <Ionicons name="close-circle" size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Filtro de categorias */}
      <View style={styles.pillsWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillsContent}
        >
          <TouchableOpacity
            style={[styles.pill, selectedCategoryId === '__all__' && styles.pillSelected]}
            onPress={() => setSelectedCategoryId('__all__')}
            activeOpacity={0.8}
          >
            <Text style={[styles.pillText, selectedCategoryId === '__all__' && styles.pillTextSelected]}>
              Todas
            </Text>
          </TouchableOpacity>
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat.id}
              style={[styles.pill, selectedCategoryId === cat.id && styles.pillSelected]}
              onPress={() => setSelectedCategoryId(cat.id)}
              activeOpacity={0.8}
            >
              <Text style={[styles.pillText, selectedCategoryId === cat.id && styles.pillTextSelected]}>
                {cat.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Lista de productos */}
      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.productList}
        renderItem={({ item }) => {
          const qty = getItemQuantity(item.id);
          return (
            <View style={[styles.productRow, qty > 0 && styles.productRowSelected]}>
              <View style={styles.productInfo}>
                <Text style={styles.productName} numberOfLines={1}>{item.name}</Text>
                <Text style={styles.productPrice}>${item.price.toFixed(2)}</Text>
              </View>
              <View style={styles.quantityControls}>
                {qty > 0 && (
                  <>
                    <TouchableOpacity
                      style={styles.qtyButton}
                      onPress={() => handleRemoveProduct(item.id)}
                    >
                      <Ionicons name="remove" size={16} color={COLORS.error} />
                    </TouchableOpacity>
                    <Text style={styles.qtyText}>{qty}</Text>
                  </>
                )}
                <TouchableOpacity
                  style={[styles.qtyButton, styles.addButton]}
                  onPress={() => handleAddProduct(item)}
                >
                  <Ionicons name="add" size={16} color={COLORS.background} />
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            {searchText ? 'Sin resultados para tu busqueda' : 'No se encontraron productos'}
          </Text>
        }
      />

      {/* Notas */}
      {itemCount > 0 && (
        <View style={styles.notesContainer}>
          <TextInput
            style={styles.notesInput}
            value={notes}
            onChangeText={setNotes}
            placeholder="Notas del pedido (opcional)..."
            placeholderTextColor={COLORS.textSecondary}
            multiline
          />
        </View>
      )}

      {/* Footer con resumen y botones */}
      {itemCount > 0 && (
        <View style={styles.footer}>
          <View style={styles.summarySection}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotal ({itemCount} item{itemCount !== 1 ? 's' : ''})</Text>
              <Text style={styles.summaryValue}>${subtotal.toFixed(2)}</Text>
            </View>
            {selectedWaiter && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Servicio 10% ({selectedWaiter.waiterName})</Text>
                <Text style={styles.summaryValue}>${serviceCharge.toFixed(2)}</Text>
              </View>
            )}
            <View style={styles.summaryRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>${totalWithService.toFixed(2)}</Text>
            </View>
          </View>

          <View style={styles.buttonsRow}>
            <View style={[styles.sendButtonWrapper, isSending && styles.sendButtonWrapperDisabled, { flex: 1 }]}>
              <TouchableOpacity onPress={handleSendOrder} disabled={isSending} activeOpacity={0.9}>
                <LinearGradient
                  colors={[COLORS.gradientStart, COLORS.gradientEnd]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.sendButton}
                >
                  {isSending ? (
                    <ActivityIndicator size="small" color={COLORS.background} />
                  ) : (
                    <>
                      <Ionicons name="send" size={16} color={COLORS.background} />
                      <Text style={styles.sendButtonText}>Enviar</Text>
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>

            <View style={[styles.sendButtonWrapper, isSending && styles.sendButtonWrapperDisabled, { flex: 1 }]}>
              <TouchableOpacity onPress={handleSendAndCharge} disabled={isSending} activeOpacity={0.9}>
                <LinearGradient
                  colors={[COLORS.success, '#16a34a']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.sendButton}
                >
                  {isSending ? (
                    <ActivityIndicator size="small" color={COLORS.background} />
                  ) : (
                    <>
                      <Ionicons name="cash-outline" size={16} color={COLORS.background} />
                      <Text style={styles.sendButtonText}>Enviar y Cobrar</Text>
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* Modal picker de mesonero */}
      <Modal
        visible={showWaiterPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowWaiterPicker(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowWaiterPicker(false)}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Asignar Mesonero</Text>

            <TouchableOpacity
              style={[styles.waiterOption, !selectedWaiter && styles.waiterOptionSelected]}
              onPress={() => { setSelectedWaiter(null); setShowWaiterPicker(false); }}
            >
              <Ionicons name="close-circle-outline" size={20} color={COLORS.textSecondary} />
              <View style={styles.waiterOptionInfo}>
                <Text style={styles.waiterOptionName}>Sin mesonero</Text>
                <Text style={styles.waiterOptionDetail}>Sin cargo de servicio (10%)</Text>
              </View>
              {!selectedWaiter && (
                <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
              )}
            </TouchableOpacity>

            {availableWaiters.length === 0 ? (
              <Text style={styles.noWaitersText}>No hay mesoneros activos hoy</Text>
            ) : (
              availableWaiters.map((w) => (
                <TouchableOpacity
                  key={w.waiterId}
                  style={[styles.waiterOption, selectedWaiter?.waiterId === w.waiterId && styles.waiterOptionSelected]}
                  onPress={() => { setSelectedWaiter(w); setShowWaiterPicker(false); }}
                >
                  <Ionicons name="person" size={20} color={COLORS.primary} />
                  <View style={styles.waiterOptionInfo}>
                    <Text style={styles.waiterOptionName}>{w.waiterName}</Text>
                    <Text style={styles.waiterOptionDetail}>+10% servicio</Text>
                  </View>
                  {selectedWaiter?.waiterId === w.waiterId && (
                    <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                  )}
                </TouchableOpacity>
              ))
            )}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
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
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primary,
  },
  tableHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  tableIconContainer: {
    width: 34,
    height: 34,
    borderRadius: BORDER_RADIUS.md,
    backgroundColor: `${COLORS.primary}15`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tableHeaderText: {
    fontSize: FONT_SIZE.lg,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.text,
  },
  itemCountBadge: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: BORDER_RADIUS.full,
  },
  itemCountText: {
    color: COLORS.background,
    fontSize: FONT_SIZE.xs,
    fontWeight: FONT_WEIGHT.bold,
  },

  // Waiter selector
  waiterSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  waiterSelectorText: {
    flex: 1,
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
  },
  waiterSelectorTextActive: {
    color: COLORS.primary,
    fontWeight: FONT_WEIGHT.medium,
  },

  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.backgroundSecondary,
    borderRadius: BORDER_RADIUS.full,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    marginHorizontal: SPACING.lg,
    marginVertical: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: FONT_SIZE.md,
    color: COLORS.text,
  },
  pillsWrapper: {
    marginBottom: SPACING.sm,
  },
  pillsContent: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.sm,
  },
  pill: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pillSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  pillText: {
    fontSize: FONT_SIZE.sm,
    fontWeight: FONT_WEIGHT.medium,
    color: COLORS.textSecondary,
  },
  pillTextSelected: {
    color: COLORS.background,
    fontWeight: FONT_WEIGHT.semibold,
  },
  productList: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.small,
  },
  productRowSelected: {
    borderColor: `${COLORS.primary}40`,
    backgroundColor: `${COLORS.primary}05`,
  },
  productInfo: {
    flex: 1,
    marginRight: SPACING.md,
  },
  productName: {
    fontSize: FONT_SIZE.md,
    fontWeight: FONT_WEIGHT.medium,
    color: COLORS.text,
    marginBottom: 2,
  },
  productPrice: {
    fontSize: FONT_SIZE.sm,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.primary,
  },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  qtyButton: {
    width: 32,
    height: 32,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: COLORS.backgroundSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addButton: {
    backgroundColor: COLORS.primary,
  },
  qtyText: {
    fontSize: FONT_SIZE.md,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
    minWidth: 22,
    textAlign: 'center',
  },
  notesContainer: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  notesInput: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md,
    color: COLORS.text,
    fontSize: FONT_SIZE.md,
    maxHeight: 80,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  footer: {
    backgroundColor: COLORS.surface,
    padding: SPACING.lg,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    ...SHADOWS.medium,
    gap: SPACING.md,
  },
  summarySection: {
    gap: SPACING.xs,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryLabel: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
  },
  summaryValue: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.text,
  },
  totalLabel: {
    fontSize: FONT_SIZE.lg,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
  },
  totalValue: {
    fontSize: FONT_SIZE.lg,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.primary,
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  sendButtonWrapper: {
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
    borderRadius: BORDER_RADIUS.xl,
  },
  sendButtonWrapperDisabled: {
    opacity: 0.6,
    shadowOpacity: 0,
    elevation: 0,
  },
  sendButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BORDER_RADIUS.xl,
    paddingVertical: SPACING.md,
    gap: SPACING.xs,
  },
  sendButtonText: {
    fontSize: FONT_SIZE.md,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.background,
  },
  emptyText: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
    textAlign: 'center',
    paddingVertical: SPACING.xxxl,
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: BORDER_RADIUS.xxl,
    borderTopRightRadius: BORDER_RADIUS.xxl,
    padding: SPACING.xl,
    maxHeight: '60%',
  },
  modalTitle: {
    fontSize: FONT_SIZE.xl,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
    marginBottom: SPACING.lg,
  },
  waiterOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    marginBottom: SPACING.sm,
  },
  waiterOptionSelected: {
    backgroundColor: `${COLORS.primary}10`,
  },
  waiterOptionInfo: {
    flex: 1,
  },
  waiterOptionName: {
    fontSize: FONT_SIZE.md,
    fontWeight: FONT_WEIGHT.medium,
    color: COLORS.text,
  },
  waiterOptionDetail: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  noWaitersText: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
    textAlign: 'center',
    paddingVertical: SPACING.lg,
  },
});
