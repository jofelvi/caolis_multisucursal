import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../services/api/apiClient';
import { orderService, adminPinService } from '../../services';
import { useAuthStore } from '../../store';
import { Order, OrderStatusEnum, OrderTypeEnum, UserRoleEnum, ZoneSectorEnum } from '../../types';
import { RootStackParamList } from '../../navigation/types';
import { COLORS, SPACING, FONT_SIZE, FONT_WEIGHT, BORDER_RADIUS, SHADOWS } from '../../constants';

interface WaiterOption {
  id: string;
  name: string;
}

interface OrderDetailScreenProps {
  route: {
    params: {
      orderId: string;
    };
  };
}

const getStatusColor = (status: OrderStatusEnum): string => {
  const colors: Record<OrderStatusEnum, string> = {
    [OrderStatusEnum.PENDING]: COLORS.warning,
    [OrderStatusEnum.IN_PROGRESS]: COLORS.info,
    [OrderStatusEnum.READY]: COLORS.success,
    [OrderStatusEnum.DELIVERED]: COLORS.success,
    [OrderStatusEnum.CREDIT]: '#0891b2',
    [OrderStatusEnum.CANCELLED]: COLORS.error,
    [OrderStatusEnum.PAID]: COLORS.success,
  };
  return colors[status] ?? COLORS.textSecondary;
};

const getStatusIcon = (status: OrderStatusEnum): keyof typeof Ionicons.glyphMap => {
  const icons: Record<OrderStatusEnum, keyof typeof Ionicons.glyphMap> = {
    [OrderStatusEnum.PENDING]: 'time',
    [OrderStatusEnum.IN_PROGRESS]: 'flame',
    [OrderStatusEnum.READY]: 'checkmark-circle',
    [OrderStatusEnum.DELIVERED]: 'checkmark-done-circle',
    [OrderStatusEnum.CREDIT]: 'card',
    [OrderStatusEnum.CANCELLED]: 'close-circle',
    [OrderStatusEnum.PAID]: 'card',
  };
  return icons[status] ?? 'ellipse';
};

const getStatusLabel = (status: OrderStatusEnum): string => {
  const labels: Record<OrderStatusEnum, string> = {
    [OrderStatusEnum.PENDING]: 'Pendiente',
    [OrderStatusEnum.IN_PROGRESS]: 'En preparación',
    [OrderStatusEnum.READY]: 'Listo para recoger',
    [OrderStatusEnum.DELIVERED]: 'Entregado',
    [OrderStatusEnum.CREDIT]: 'Crédito',
    [OrderStatusEnum.CANCELLED]: 'Cancelado',
    [OrderStatusEnum.PAID]: 'Pagado',
  };
  return labels[status] ?? status;
};

const getStatusDescription = (status: OrderStatusEnum): string => {
  const descriptions: Record<OrderStatusEnum, string> = {
    [OrderStatusEnum.PENDING]: 'Tu pedido fue recibido y está esperando confirmación',
    [OrderStatusEnum.IN_PROGRESS]: 'Nuestros chefs están preparando tu pedido con cariño',
    [OrderStatusEnum.READY]: '¡Listo! Tu pedido está esperando por ti',
    [OrderStatusEnum.DELIVERED]: '¡Buen provecho! Tu pedido ha sido entregado',
    [OrderStatusEnum.CREDIT]: 'Orden entregada - Pago pendiente por crédito',
    [OrderStatusEnum.CANCELLED]: 'Este pedido fue cancelado',
    [OrderStatusEnum.PAID]: 'Pedido completado y pagado. ¡Gracias!',
  };
  return descriptions[status] ?? '';
};

const formatDate = (date: Date | null): string => {
  if (!date) return '';
  return date.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export const OrderDetailScreen: React.FC<OrderDetailScreenProps> = ({ route }) => {
  const { orderId } = route.params;
  const navigation = useNavigation<NavigationProp>();
  const user = useAuthStore((s) => s.user);
  const role = useAuthStore((s) => s.role);
  const [order, setOrder] = useState<Order | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinValue, setPinValue] = useState('');
  const [pinError, setPinError] = useState('');
  const [isValidatingPin, setIsValidatingPin] = useState(false);
  const [revertTarget, setRevertTarget] = useState<{ productId: string; itemIndex: number; deliveredQty: number } | null>(null);
  const [showWaiterModal, setShowWaiterModal] = useState(false);
  const [waiterOptions, setWaiterOptions] = useState<WaiterOption[]>([]);
  const [isLoadingWaiters, setIsLoadingWaiters] = useState(false);
  const [isUpdatingWaiter, setIsUpdatingWaiter] = useState(false);

  // Notas adicionales
  const [showAddNoteModal, setShowAddNoteModal] = useState(false);
  const [newNoteText, setNewNoteText] = useState('');
  const [isAddingNote, setIsAddingNote] = useState(false);

  // Eliminar orden con PIN (soft delete)
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePinValue, setDeletePinValue] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deletePinError, setDeletePinError] = useState('');
  const [isDeletingOrder, setIsDeletingOrder] = useState(false);

  const isAdmin = role === UserRoleEnum.ADMIN;

  const isWaiter = role === UserRoleEnum.WAITER ||
    role === UserRoleEnum.ADMIN ||
    role === UserRoleEnum.MANAGER;

  const isCashier = role === UserRoleEnum.CASHIER;

  // El mesonero es "dueño" de la orden si es creador (userId) o asignado (waiterId).
  // Las ordenes creadas por admin/cajero asignandole al mesonero solo tienen
  // waiterId === uid, no userId. Sin este OR, la APK le escondia el boton.
  const isOrderOwnedByMe =
    order !== null &&
    !!user?.uid &&
    (order.userId === user.uid || order.waiterId === user.uid);

  const canAddItems = order !== null &&
    (order.status === OrderStatusEnum.PENDING || order.status === OrderStatusEnum.IN_PROGRESS) &&
    ((isWaiter && isOrderOwnedByMe) || isCashier);

  const canManageDelivery = isWaiter &&
    isOrderOwnedByMe &&
    (order?.status === OrderStatusEnum.PENDING ||
     order?.status === OrderStatusEnum.IN_PROGRESS ||
     order?.status === OrderStatusEnum.READY);

  const handleDeliveryChange = useCallback((itemIndex: number, newQty: number) => {
    if (!order) return;
    const safeQty = Math.max(0, newQty);
    const updatedItems = order.items.map((item, i) =>
      i === itemIndex ? { ...item, deliveredQty: safeQty } : item,
    );
    setOrder({ ...order, items: updatedItems });
    orderService.updateOrderItems(orderId, updatedItems).catch(() => {
      Alert.alert('Error', 'No se pudo actualizar la entrega');
    });
  }, [order, orderId]);

  const handleRevertRequest = (itemIndex: number) => {
    if (!order) return;
    const item = order.items[itemIndex];
    setRevertTarget({
      productId: item.productId,
      itemIndex,
      deliveredQty: item.deliveredQty ?? 0,
    });
    setPinValue('');
    setPinError('');
    setShowPinModal(true);
  };

  const handlePinSubmit = async () => {
    if (!pinValue.trim()) {
      setPinError('Ingresa el PIN de autorizacion');
      return;
    }

    setIsValidatingPin(true);
    setPinError('');

    try {
      const result = await adminPinService.validatePin(pinValue.trim());

      if (!result.valid) {
        setPinError('PIN incorrecto o no autorizado');
        setIsValidatingPin(false);
        return;
      }

      // Buscar el item actual por productId (puede haber cambiado de indice)
      if (revertTarget && order) {
        const currentIndex = order.items.findIndex(
          (item, i) => item.productId === revertTarget.productId &&
            (i === revertTarget.itemIndex || (item.deliveredQty ?? 0) > 0),
        );

        if (currentIndex === -1) {
          setPinError('El item ya no existe en el pedido');
          setIsValidatingPin(false);
          return;
        }

        const currentDelivered = order.items[currentIndex].deliveredQty ?? 0;
        if (currentDelivered <= 0) {
          setPinError('El item ya no tiene entregas para revertir');
          setIsValidatingPin(false);
          return;
        }

        handleDeliveryChange(currentIndex, currentDelivered - 1);
      }

      setShowPinModal(false);
      Alert.alert(
        'Entrega revertida',
        `Autorizado por ${result.adminName}`,
      );
    } catch {
      setPinError('Error validando PIN. Intenta de nuevo.');
    } finally {
      setIsValidatingPin(false);
    }
  };

  const loadWaiters = useCallback(async () => {
    setIsLoadingWaiters(true);
    try {
      interface RawUser {
        id?: string;
        _id?: string;
        name?: string;
        role?: string;
        isActive?: boolean;
      }
      const users = await api.get<RawUser[]>('/api/users', { role: 'waiter' });
      const list: WaiterOption[] = users
        .filter((u) => (u.isActive ?? true) && u.role === 'waiter')
        .map((u) => ({
          id: String(u.id ?? u._id ?? ''),
          name: u.name || 'Sin nombre',
        }));
      setWaiterOptions(list.sort((a, b) => a.name.localeCompare(b.name)));
    } catch {
      Alert.alert('Error', 'No se pudieron cargar los mesoneros');
    } finally {
      setIsLoadingWaiters(false);
    }
  }, []);

  const handleOpenWaiterSelector = useCallback(() => {
    setShowWaiterModal(true);
    if (waiterOptions.length === 0) {
      void loadWaiters();
    }
  }, [waiterOptions.length, loadWaiters]);

  const handleSelectWaiter = useCallback(async (waiter: WaiterOption | null) => {
    if (!order) return;
    setIsUpdatingWaiter(true);
    try {
      const updateData: Record<string, unknown> = {
        waiterId: waiter?.id ?? null,
        waiterName: waiter?.name ?? null,
        updatedAt: new Date(),
      };

      // Recalcular servicio: 10% si hay mesonero, 0 si no
      const newServiceCharge = waiter ? (order.subtotal ?? 0) * 0.10 : 0;
      const newTotal = (order.subtotal ?? 0) + newServiceCharge;
      updateData.serviceCharge = newServiceCharge;
      updateData.total = newTotal;

      await orderService.updateOrder(order.id, updateData);
      setShowWaiterModal(false);
    } catch {
      Alert.alert('Error', 'No se pudo actualizar el mesonero');
    } finally {
      setIsUpdatingWaiter(false);
    }
  }, [order]);

  const handleRemoveItem = useCallback((itemIndex: number) => {
    if (!order) return;
    const item = order.items[itemIndex];
    const itemName = item.productName || `Producto #${item.productId.slice(-5)}`;

    Alert.alert(
      'Eliminar producto',
      `¿Seguro que deseas eliminar "${itemName}" de esta orden?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            const updatedItems = order.items.filter((_, i) => i !== itemIndex);
            const newSubtotal = updatedItems.reduce(
              (sum, it) => sum + (it.totalPrice ?? it.unitPrice * it.quantity),
              0,
            );
            const hasWaiter = !!order.waiterId;
            const newServiceCharge = hasWaiter ? newSubtotal * 0.10 : 0;
            const newTotal = newSubtotal + newServiceCharge;

            try {
              await orderService.updateOrder(orderId, {
                items: updatedItems,
                subtotal: newSubtotal,
                serviceCharge: newServiceCharge,
                total: newTotal,
                updatedAt: new Date(),
              });
            } catch {
              Alert.alert('Error', 'No se pudo eliminar el producto');
            }
          },
        },
      ],
    );
  }, [order, orderId]);

  const handleAddItems = () => {
    if (!order) return;
    navigation.navigate('WaiterCreateOrder', {
      orderId: order.id,
      existingItems: JSON.stringify(order.items),
      tableId: order.tableId ?? undefined,
      tableName: order.tableName ?? undefined,
      sector: order.sector ?? undefined,
    });
  };

  const handleToggleTakeaway = () => {
    if (!order) return;
    const newType = order.orderType === OrderTypeEnum.Takeaway
      ? (order.sector ? OrderTypeEnum.Zone : OrderTypeEnum.DineIn)
      : OrderTypeEnum.Takeaway;
    orderService.updateOrder(orderId, { orderType: newType });
  };

  const handleAddAdditionalNote = async () => {
    const text = newNoteText.trim();
    if (!text) {
      Alert.alert('Atencion', 'Escribe el contenido de la nota');
      return;
    }
    setIsAddingNote(true);
    try {
      await orderService.addAdditionalNote(
        orderId,
        text,
        user?.uid,
        user?.displayName ?? undefined,
      );
      setNewNoteText('');
      setShowAddNoteModal(false);
    } catch {
      Alert.alert('Error', 'No se pudo agregar la nota');
    } finally {
      setIsAddingNote(false);
    }
  };

  const handleDeleteOrder = async () => {
    const pin = deletePinValue.trim();
    if (!pin) {
      setDeletePinError('Ingresa el PIN de admin');
      return;
    }
    setIsDeletingOrder(true);
    setDeletePinError('');
    try {
      const res = await orderService.cancelOrderWithPin(
        orderId,
        pin,
        deleteReason.trim() || undefined,
        user?.uid,
        user?.displayName ?? undefined,
      );
      if (!res.success) {
        setDeletePinError('PIN invalido');
        setIsDeletingOrder(false);
        return;
      }
      setShowDeleteModal(false);
      setDeletePinValue('');
      setDeleteReason('');
      Alert.alert(
        'Orden eliminada',
        `Autorizado por ${res.validatedBy ?? 'admin'}`,
        [{ text: 'OK', onPress: () => navigation.goBack() }],
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      if (msg.includes('PIN invalido') || msg.includes('400')) {
        setDeletePinError('PIN invalido');
      } else {
        setDeletePinError('No se pudo eliminar la orden');
      }
      setIsDeletingOrder(false);
    }
  };

  const canDeleteOrder = order !== null &&
    order.status !== OrderStatusEnum.PAID &&
    order.status !== OrderStatusEnum.CANCELLED &&
    (isWaiter || isCashier);

  useEffect(() => {
    const unsubscribe = orderService.subscribeToOrder(orderId, (updatedOrder) => {
      setOrder(updatedOrder);
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [orderId]);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <View style={styles.loadingIcon}>
          <Ionicons name="receipt-outline" size={36} color={COLORS.primary} />
        </View>
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: SPACING.lg }} />
        <Text style={styles.loadingText}>Cargando pedido...</Text>
      </View>
    );
  }

  if (!order) {
    return (
      <View style={styles.errorContainer}>
        <View style={styles.errorIconContainer}>
          <Ionicons name="alert-circle-outline" size={56} color={COLORS.error} />
        </View>
        <Text style={styles.errorTitle}>Pedido no encontrado</Text>
        <Text style={styles.errorSubtitle}>No pudimos encontrar la información de este pedido</Text>
      </View>
    );
  }

  const statusColor = getStatusColor(order.status);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Status Card con gradiente */}
        <View style={styles.statusCard}>
          <LinearGradient
            colors={[`${statusColor}20`, `${statusColor}08`]}
            style={styles.statusCardGradient}
          >
            <View style={[styles.statusIconContainer, { backgroundColor: `${statusColor}25` }]}>
              <Ionicons name={getStatusIcon(order.status)} size={34} color={statusColor} />
            </View>
            <View style={styles.statusInfo}>
              <Text style={[styles.statusLabel, { color: statusColor }]}>
                {getStatusLabel(order.status)}
              </Text>
              <Text style={styles.statusDescription}>{getStatusDescription(order.status)}</Text>
            </View>
          </LinearGradient>
        </View>

        {/* Información del Pedido */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="information-circle-outline" size={18} color={COLORS.primary} />
            <Text style={styles.sectionTitle}>Información del Pedido</Text>
          </View>

          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoLabelContainer}>
                <Ionicons name="receipt-outline" size={15} color={COLORS.textSecondary} />
                <Text style={styles.infoLabel}>Número de pedido</Text>
              </View>
              <Text style={styles.infoValue}>#{order.id.slice(-6).toUpperCase()}</Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <View style={styles.infoLabelContainer}>
                <Ionicons name="calendar-outline" size={15} color={COLORS.textSecondary} />
                <Text style={styles.infoLabel}>Fecha</Text>
              </View>
              <Text style={styles.infoValue}>{formatDate(order.createdAt)}</Text>
            </View>

            {order.tableName && (
              <>
                <View style={styles.divider} />
                <View style={styles.infoRow}>
                  <View style={styles.infoLabelContainer}>
                    <Ionicons name="grid-outline" size={15} color={COLORS.textSecondary} />
                    <Text style={styles.infoLabel}>Mesa</Text>
                  </View>
                  <Text style={styles.infoValue}>{order.tableName}</Text>
                </View>
              </>
            )}

            {(order.waiterName || isAdmin) && (
              <>
                <View style={styles.divider} />
                {isAdmin ? (
                  <TouchableOpacity
                    style={styles.infoRow}
                    onPress={handleOpenWaiterSelector}
                    activeOpacity={0.7}
                  >
                    <View style={styles.infoLabelContainer}>
                      <Ionicons name="person-outline" size={15} color={COLORS.textSecondary} />
                      <Text style={styles.infoLabel}>Mesonero</Text>
                    </View>
                    <View style={styles.waiterSelectorValue}>
                      <Text style={[styles.infoValue, order.waiterName ? {} : { color: COLORS.textLight }]}>
                        {order.waiterName ?? 'Sin asignar'}
                      </Text>
                      <Ionicons name="chevron-down" size={14} color={COLORS.textSecondary} />
                    </View>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.infoRow}>
                    <View style={styles.infoLabelContainer}>
                      <Ionicons name="person-outline" size={15} color={COLORS.textSecondary} />
                      <Text style={styles.infoLabel}>Mesonero</Text>
                    </View>
                    <Text style={styles.infoValue}>{order.waiterName}</Text>
                  </View>
                )}
              </>
            )}

            {/* Toggle Para llevar - solo mesoneros con pedido activo */}
            {canAddItems && (
              <>
                <View style={styles.divider} />
                <View style={styles.infoRow}>
                  <View style={styles.infoLabelContainer}>
                    <Ionicons name="bag-outline" size={15} color={COLORS.textSecondary} />
                    <Text style={styles.infoLabel}>Tipo de servicio</Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.takeawayChip,
                      order.orderType === OrderTypeEnum.Takeaway && styles.takeawayChipActive,
                    ]}
                    onPress={handleToggleTakeaway}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name={order.orderType === OrderTypeEnum.Takeaway ? 'bag-check' : 'bag-outline'}
                      size={13}
                      color={order.orderType === OrderTypeEnum.Takeaway ? COLORS.background : COLORS.textSecondary}
                    />
                    <Text style={[
                      styles.takeawayChipText,
                      order.orderType === OrderTypeEnum.Takeaway && styles.takeawayChipTextActive,
                    ]}>
                      {order.orderType === OrderTypeEnum.Takeaway ? 'Para llevar' : 'En local'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>

          {/* Botón de chat */}
          {order.waiterId && order.status !== OrderStatusEnum.CANCELLED && order.status !== OrderStatusEnum.PAID && (
            <TouchableOpacity
              style={styles.chatButton}
              onPress={() => navigation.navigate('Chat', { orderId: order.id })}
              activeOpacity={0.8}
            >
              <View style={styles.chatButtonIcon}>
                <Ionicons name="chatbubbles-outline" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.chatButtonText}>Chatear con el mesonero</Text>
              <Ionicons name="chevron-forward" size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        {/* Productos */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="fast-food-outline" size={18} color={COLORS.primary} />
            <Text style={styles.sectionTitle}>Productos ({order.items.length})</Text>
          </View>

          <View style={styles.itemsCard}>
            {order.items.map((item, index) => {
              const delivered = item.deliveredQty ?? 0;
              const qty = item.quantity;
              return (
                <View key={index}>
                  <View style={styles.itemRow}>
                    <View style={styles.itemQuantityBadge}>
                      <Text style={styles.itemQuantityText}>{qty}</Text>
                    </View>
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemName} numberOfLines={2}>
                        {item.productName || `Producto #${item.productId.slice(-5)}`}
                      </Text>
                      <Text style={styles.itemUnitPrice}>
                        ${(item.unitPrice ?? 0).toFixed(2)} c/u
                      </Text>
                    </View>
                    <Text style={styles.itemPrice}>${(item.totalPrice ?? 0).toFixed(2)}</Text>
                    {isAdmin && order.status !== OrderStatusEnum.PAID && order.status !== OrderStatusEnum.CANCELLED && (
                      <TouchableOpacity
                        style={styles.removeItemButton}
                        onPress={() => handleRemoveItem(index)}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="trash-outline" size={14} color={COLORS.error} />
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Controles de entrega - solo mesoneros */}
                  {canManageDelivery && (
                    <View style={styles.deliveryRow}>
                      {delivered >= qty ? (
                        <View style={styles.deliveryStatusRow}>
                          <View style={[styles.deliveryBadge, styles.deliveryBadgeGreen]}>
                            <Ionicons name="checkmark-circle" size={12} color={COLORS.success} />
                            <Text style={[styles.deliveryBadgeText, { color: COLORS.success }]}>
                              Entregado
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={styles.revertButton}
                            onPress={() => handleRevertRequest(index)}
                            activeOpacity={0.7}
                          >
                            <Ionicons name="arrow-undo" size={12} color={COLORS.error} />
                            <Text style={styles.revertButtonText}>Revertir</Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <>
                          <View style={styles.deliveryStatusRow}>
                            {delivered > 0 && (
                              <>
                                <View style={[styles.deliveryBadge, styles.deliveryBadgeGreen]}>
                                  <Ionicons name="checkmark-circle" size={12} color={COLORS.success} />
                                  <Text style={[styles.deliveryBadgeText, { color: COLORS.success }]}>
                                    {delivered} entregado{delivered !== 1 ? 's' : ''}
                                  </Text>
                                </View>
                                <TouchableOpacity
                                  style={styles.revertButton}
                                  onPress={() => handleRevertRequest(index)}
                                  activeOpacity={0.7}
                                >
                                  <Ionicons name="arrow-undo" size={12} color={COLORS.error} />
                                  <Text style={styles.revertButtonText}>Revertir</Text>
                                </TouchableOpacity>
                              </>
                            )}
                            <View style={[styles.deliveryBadge, delivered > 0 ? styles.deliveryBadgeOrange : styles.deliveryBadgeGray]}>
                              <Ionicons name="time-outline" size={12} color={delivered > 0 ? COLORS.warning : COLORS.textSecondary} />
                              <Text style={[styles.deliveryBadgeText, { color: delivered > 0 ? COLORS.warning : COLORS.textSecondary }]}>
                                {qty - delivered} pendiente{(qty - delivered) !== 1 ? 's' : ''}
                              </Text>
                            </View>
                          </View>

                          <TouchableOpacity
                            style={styles.deliveryMarkButton}
                            onPress={() => handleDeliveryChange(index, delivered + 1)}
                            activeOpacity={0.7}
                          >
                            <Ionicons name="checkmark" size={14} color={COLORS.success} />
                            <Text style={styles.deliveryMarkText}>Entregar</Text>
                          </TouchableOpacity>
                        </>
                      )}
                    </View>
                  )}

                  {index < order.items.length - 1 && <View style={styles.itemDivider} />}
                </View>
              );
            })}
          </View>

          {/* Boton agregar productos - solo mesoneros con pedido activo */}
          {canAddItems && (
            <TouchableOpacity
              style={styles.addItemsButton}
              onPress={handleAddItems}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={[COLORS.gradientStart, COLORS.gradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.addItemsButtonGradient}
              >
                <Ionicons name="add-circle-outline" size={20} color={COLORS.background} />
                <Text style={styles.addItemsButtonText}>Agregar productos</Text>
              </LinearGradient>
            </TouchableOpacity>
          )}
        </View>

        {/* Resumen de pago */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="wallet-outline" size={18} color={COLORS.primary} />
            <Text style={styles.sectionTitle}>Resumen de pago</Text>
          </View>

          <View style={styles.totalCard}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Subtotal</Text>
              <Text style={styles.totalValue}>${(order.subtotal ?? 0).toFixed(2)}</Text>
            </View>

            {order.tax != null && order.tax > 0 && (
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Impuesto</Text>
                <Text style={styles.totalValue}>${order.tax.toFixed(2)}</Text>
              </View>
            )}

            {order.serviceCharge != null && order.serviceCharge > 0 && (
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Servicio (10%)</Text>
                <Text style={styles.totalValue}>${order.serviceCharge.toFixed(2)}</Text>
              </View>
            )}

            <View style={styles.divider} />

            <View style={styles.grandTotalRow}>
              <Text style={styles.grandTotalLabel}>Total</Text>
              <Text style={styles.grandTotalValue}>${(order.total ?? 0).toFixed(2)}</Text>
            </View>
          </View>
        </View>

        {/* Notas (original + adicionales) */}
        <View style={styles.section}>
          <View style={[styles.sectionHeader, { justifyContent: 'space-between' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="chatbubble-outline" size={18} color={COLORS.primary} />
              <Text style={styles.sectionTitle}>Notas</Text>
            </View>
            <TouchableOpacity
              onPress={() => { setNewNoteText(''); setShowAddNoteModal(true); }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: COLORS.primary,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: BORDER_RADIUS.md,
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="add" size={16} color="white" />
              <Text style={{ color: 'white', fontSize: FONT_SIZE.xs, fontWeight: FONT_WEIGHT.bold }}>
                Agregar nota
              </Text>
            </TouchableOpacity>
          </View>

          {order.notes && (
            <View style={styles.notesCard}>
              <Text style={[styles.notesText, { fontWeight: FONT_WEIGHT.bold, marginBottom: 4 }]}>
                Nota original:
              </Text>
              <Text style={styles.notesText}>{order.notes}</Text>
            </View>
          )}

          {(order.additionalNotes ?? []).map((n, idx) => (
            <View key={idx} style={[styles.notesCard, { marginTop: 8 }]}>
              <Text style={[styles.notesText, { fontWeight: FONT_WEIGHT.bold, marginBottom: 4 }]}>
                Nota {idx + 1}{n.authorName ? ` - ${n.authorName}` : ''}:
              </Text>
              <Text style={styles.notesText}>{n.text}</Text>
            </View>
          ))}

          {!order.notes && (!order.additionalNotes || order.additionalNotes.length === 0) && (
            <Text style={[styles.notesText, { fontStyle: 'italic', opacity: 0.6 }]}>
              Sin notas. Toca &quot;Agregar nota&quot; para anexar una.
            </Text>
          )}
        </View>

        {/* Eliminar orden (con PIN admin) */}
        {canDeleteOrder && (
          <View style={styles.section}>
            <TouchableOpacity
              onPress={() => {
                setDeletePinValue('');
                setDeleteReason('');
                setDeletePinError('');
                setShowDeleteModal(true);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                backgroundColor: COLORS.error,
                paddingVertical: 14,
                borderRadius: BORDER_RADIUS.md,
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="trash-outline" size={18} color="white" />
              <Text style={{ color: 'white', fontWeight: FONT_WEIGHT.bold }}>
                Eliminar orden (requiere PIN admin)
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Modal: Agregar nota adicional */}
      <Modal
        visible={showAddNoteModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAddNoteModal(false)}
      >
        <View style={styles.waiterModalOverlay}>
          <View style={styles.waiterModalContent}>
            <View style={styles.waiterModalHeader}>
              <Text style={styles.waiterModalTitle}>Agregar nota adicional</Text>
              <TouchableOpacity onPress={() => setShowAddNoteModal(false)} activeOpacity={0.7}>
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={{ padding: SPACING.md }}>
              <Text style={{ color: COLORS.textSecondary, fontSize: FONT_SIZE.sm, marginBottom: 8 }}>
                La nota original se conserva. Esta nueva nota se anexara como &quot;Nota {(order.additionalNotes?.length ?? 0) + 1}&quot;.
              </Text>
              <TextInput
                value={newNoteText}
                onChangeText={setNewNoteText}
                placeholder="Escribe la nota..."
                placeholderTextColor={COLORS.textSecondary}
                multiline
                numberOfLines={4}
                style={{
                  backgroundColor: COLORS.surface,
                  color: COLORS.text,
                  borderRadius: BORDER_RADIUS.md,
                  padding: SPACING.md,
                  fontSize: FONT_SIZE.md,
                  textAlignVertical: 'top',
                  minHeight: 100,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                }}
                editable={!isAddingNote}
              />
              <TouchableOpacity
                onPress={() => void handleAddAdditionalNote()}
                disabled={isAddingNote}
                style={{
                  backgroundColor: COLORS.primary,
                  paddingVertical: 14,
                  borderRadius: BORDER_RADIUS.md,
                  alignItems: 'center',
                  marginTop: 12,
                  opacity: isAddingNote ? 0.6 : 1,
                }}
                activeOpacity={0.8}
              >
                {isAddingNote ? (
                  <ActivityIndicator color="white" size="small" />
                ) : (
                  <Text style={{ color: 'white', fontWeight: FONT_WEIGHT.bold }}>
                    Guardar nota
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal: Eliminar orden con PIN admin */}
      <Modal
        visible={showDeleteModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowDeleteModal(false)}
      >
        <View style={styles.waiterModalOverlay}>
          <View style={styles.waiterModalContent}>
            <View style={styles.waiterModalHeader}>
              <Text style={styles.waiterModalTitle}>Eliminar orden</Text>
              <TouchableOpacity onPress={() => setShowDeleteModal(false)} activeOpacity={0.7}>
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={{ padding: SPACING.md }}>
              <Text style={{ color: COLORS.textSecondary, fontSize: FONT_SIZE.sm, marginBottom: 12 }}>
                La orden se marcara como cancelada y la mesa quedara libre. Se requiere PIN de admin.
              </Text>

              <Text style={{ color: COLORS.text, fontSize: FONT_SIZE.sm, marginBottom: 4, fontWeight: FONT_WEIGHT.bold }}>
                PIN de admin:
              </Text>
              <TextInput
                value={deletePinValue}
                onChangeText={setDeletePinValue}
                placeholder="••••"
                placeholderTextColor={COLORS.textSecondary}
                secureTextEntry
                keyboardType="number-pad"
                style={{
                  backgroundColor: COLORS.surface,
                  color: COLORS.text,
                  borderRadius: BORDER_RADIUS.md,
                  padding: SPACING.md,
                  fontSize: FONT_SIZE.lg,
                  textAlign: 'center',
                  letterSpacing: 4,
                  borderWidth: 1,
                  borderColor: deletePinError ? COLORS.error : COLORS.border,
                }}
                editable={!isDeletingOrder}
              />

              <Text style={{ color: COLORS.text, fontSize: FONT_SIZE.sm, marginTop: 12, marginBottom: 4, fontWeight: FONT_WEIGHT.bold }}>
                Motivo (opcional):
              </Text>
              <TextInput
                value={deleteReason}
                onChangeText={setDeleteReason}
                placeholder="Ej: cliente cancelo"
                placeholderTextColor={COLORS.textSecondary}
                style={{
                  backgroundColor: COLORS.surface,
                  color: COLORS.text,
                  borderRadius: BORDER_RADIUS.md,
                  padding: SPACING.md,
                  fontSize: FONT_SIZE.md,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                }}
                editable={!isDeletingOrder}
              />

              {deletePinError ? (
                <Text style={{ color: COLORS.error, fontSize: FONT_SIZE.sm, marginTop: 8 }}>
                  {deletePinError}
                </Text>
              ) : null}

              <TouchableOpacity
                onPress={() => void handleDeleteOrder()}
                disabled={isDeletingOrder}
                style={{
                  backgroundColor: COLORS.error,
                  paddingVertical: 14,
                  borderRadius: BORDER_RADIUS.md,
                  alignItems: 'center',
                  marginTop: 16,
                  opacity: isDeletingOrder ? 0.6 : 1,
                }}
                activeOpacity={0.8}
              >
                {isDeletingOrder ? (
                  <ActivityIndicator color="white" size="small" />
                ) : (
                  <Text style={{ color: 'white', fontWeight: FONT_WEIGHT.bold }}>
                    Confirmar eliminacion
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Selector de Mesonero (Admin) */}
      <Modal
        visible={showWaiterModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowWaiterModal(false)}
      >
        <View style={styles.waiterModalOverlay}>
          <View style={styles.waiterModalContent}>
            <View style={styles.waiterModalHeader}>
              <Text style={styles.waiterModalTitle}>Asignar mesonero</Text>
              <TouchableOpacity onPress={() => setShowWaiterModal(false)} activeOpacity={0.7}>
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            {isLoadingWaiters ? (
              <View style={styles.waiterModalLoading}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={styles.waiterModalLoadingText}>Cargando mesoneros...</Text>
              </View>
            ) : (
              <ScrollView style={styles.waiterModalList} bounces={false}>
                {waiterOptions.map((w) => (
                  <TouchableOpacity
                    key={w.id}
                    style={[
                      styles.waiterModalOption,
                      order?.waiterId === w.id && styles.waiterModalOptionActive,
                    ]}
                    onPress={() => void handleSelectWaiter(w)}
                    activeOpacity={0.7}
                    disabled={isUpdatingWaiter}
                  >
                    <View style={[
                      styles.waiterModalOptionIcon,
                      order?.waiterId === w.id && styles.waiterModalOptionIconActive,
                    ]}>
                      <Ionicons
                        name={order?.waiterId === w.id ? 'checkmark-circle' : 'person-outline'}
                        size={18}
                        color={order?.waiterId === w.id ? COLORS.success : COLORS.textSecondary}
                      />
                    </View>
                    <Text style={[
                      styles.waiterModalOptionText,
                      order?.waiterId === w.id && styles.waiterModalOptionTextActive,
                    ]}>
                      {w.name}
                    </Text>
                  </TouchableOpacity>
                ))}

                {order?.waiterId && (
                  <>
                    <View style={styles.waiterModalDivider} />
                    <TouchableOpacity
                      style={styles.waiterModalRemoveOption}
                      onPress={() => void handleSelectWaiter(null)}
                      activeOpacity={0.7}
                      disabled={isUpdatingWaiter}
                    >
                      <View style={styles.waiterModalRemoveIcon}>
                        <Ionicons name="close-circle-outline" size={18} color={COLORS.error} />
                      </View>
                      <Text style={styles.waiterModalRemoveText}>Quitar mesonero</Text>
                    </TouchableOpacity>
                  </>
                )}
              </ScrollView>
            )}

            {isUpdatingWaiter && (
              <View style={styles.waiterModalUpdating}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={styles.waiterModalLoadingText}>Actualizando...</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Modal PIN de autorización */}
      <Modal
        visible={showPinModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPinModal(false)}
      >
        <View style={styles.pinModalOverlay}>
          <View style={styles.pinModalContent}>
            <View style={styles.pinModalIcon}>
              <Ionicons name="shield-checkmark" size={32} color={COLORS.primary} />
            </View>
            <Text style={styles.pinModalTitle}>Autorización requerida</Text>
            <Text style={styles.pinModalSubtitle}>
              Ingresa el PIN de un administrador para revertir la entrega
            </Text>

            <TextInput
              style={styles.pinInput}
              value={pinValue}
              onChangeText={(text) => {
                setPinValue(text);
                setPinError('');
              }}
              placeholder="PIN de autorización"
              placeholderTextColor={COLORS.textSecondary}
              keyboardType="number-pad"
              secureTextEntry
              autoFocus
              maxLength={6}
            />

            {pinError !== '' && (
              <Text style={styles.pinErrorText}>{pinError}</Text>
            )}

            <View style={styles.pinModalButtons}>
              <TouchableOpacity
                style={styles.pinCancelButton}
                onPress={() => setShowPinModal(false)}
                activeOpacity={0.7}
              >
                <Text style={styles.pinCancelText}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.pinConfirmButton, isValidatingPin && styles.pinButtonDisabled]}
                onPress={handlePinSubmit}
                activeOpacity={0.7}
                disabled={isValidatingPin}
              >
                {isValidatingPin ? (
                  <ActivityIndicator size="small" color={COLORS.background} />
                ) : (
                  <Text style={styles.pinConfirmText}>Confirmar</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.backgroundSecondary,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxxl,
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
    marginTop: SPACING.md,
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  errorIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: `${COLORS.error}12`,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  errorTitle: {
    fontSize: FONT_SIZE.xl,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
  },
  errorSubtitle: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  // Status Card
  statusCard: {
    borderRadius: BORDER_RADIUS.xl,
    marginBottom: SPACING.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.small,
  },
  statusCardGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  statusIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: SPACING.md,
    flexShrink: 0,
  },
  statusInfo: {
    flex: 1,
    flexShrink: 1,
  },
  statusLabel: {
    fontSize: FONT_SIZE.lg,
    fontWeight: FONT_WEIGHT.bold,
    marginBottom: SPACING.xs,
  },
  statusDescription: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  section: {
    marginBottom: SPACING.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: FONT_SIZE.lg,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.text,
  },
  infoCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.xl,
    padding: SPACING.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.small,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    paddingVertical: SPACING.xs,
  },
  infoLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexShrink: 0,
  },
  infoLabel: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
  },
  infoValue: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.text,
    fontWeight: FONT_WEIGHT.medium,
    flexShrink: 1,
    textAlign: 'right',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.sm,
  },
  chatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.xl,
    padding: SPACING.md,
    marginTop: SPACING.md,
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: `${COLORS.primary}25`,
    ...SHADOWS.small,
  },
  chatButtonIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: `${COLORS.primary}12`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chatButtonText: {
    flex: 1,
    fontSize: FONT_SIZE.md,
    color: COLORS.primary,
    fontWeight: FONT_WEIGHT.semibold,
  },
  itemsCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.xl,
    padding: SPACING.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.small,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  itemQuantityBadge: {
    width: 34,
    height: 34,
    borderRadius: BORDER_RADIUS.md,
    backgroundColor: `${COLORS.primary}15`,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: SPACING.md,
    flexShrink: 0,
  },
  itemQuantityText: {
    fontSize: FONT_SIZE.sm,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.primary,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: FONT_SIZE.md,
    color: COLORS.text,
    fontWeight: FONT_WEIGHT.medium,
    flexShrink: 1,
  },
  itemUnitPrice: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  itemPrice: {
    fontSize: FONT_SIZE.md,
    color: COLORS.text,
    fontWeight: FONT_WEIGHT.semibold,
    flexShrink: 0,
    marginLeft: SPACING.sm,
  },
  removeItemButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: `${COLORS.error}12`,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: SPACING.sm,
    flexShrink: 0,
  },
  itemDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.sm,
  },
  totalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.xl,
    padding: SPACING.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.small,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  totalLabel: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
  },
  totalValue: {
    fontSize: FONT_SIZE.md,
    color: COLORS.text,
  },
  grandTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: SPACING.sm,
  },
  grandTotalLabel: {
    fontSize: FONT_SIZE.lg,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
  },
  grandTotalValue: {
    fontSize: FONT_SIZE.xl,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.primary,
  },
  deliveryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.sm,
    marginLeft: 34 + SPACING.md,
  },
  deliveryStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    flexWrap: 'wrap',
    flex: 1,
  },
  deliveryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: BORDER_RADIUS.full,
    gap: 4,
  },
  deliveryBadgeGreen: {
    backgroundColor: `${COLORS.success}15`,
  },
  deliveryBadgeOrange: {
    backgroundColor: `${COLORS.warning}15`,
  },
  deliveryBadgeGray: {
    backgroundColor: `${COLORS.textSecondary}15`,
  },
  deliveryBadgeText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: FONT_WEIGHT.semibold,
  },
  deliveryMarkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${COLORS.success}15`,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: BORDER_RADIUS.full,
    borderWidth: 1,
    borderColor: `${COLORS.success}30`,
  },
  deliveryMarkText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.success,
  },
  addItemsButton: {
    marginTop: SPACING.md,
    borderRadius: BORDER_RADIUS.xl,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  addItemsButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.md,
    gap: SPACING.sm,
  },
  addItemsButtonText: {
    fontSize: FONT_SIZE.md,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.background,
  },
  notesCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.small,
  },
  notesText: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
    lineHeight: 22,
  },
  // Takeaway chip
  takeawayChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: COLORS.backgroundSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  takeawayChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  takeawayChipText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.textSecondary,
  },
  takeawayChipTextActive: {
    color: COLORS.background,
  },
  // Revert button
  revertButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: `${COLORS.error}12`,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: BORDER_RADIUS.full,
  },
  revertButtonText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.error,
  },
  // Waiter selector
  waiterSelectorValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  waiterModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  waiterModalContent: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: BORDER_RADIUS.xxl,
    borderTopRightRadius: BORDER_RADIUS.xxl,
    maxHeight: '60%',
    paddingBottom: SPACING.xl,
  },
  waiterModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  waiterModalTitle: {
    fontSize: FONT_SIZE.lg,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
  },
  waiterModalLoading: {
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  waiterModalLoadingText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
  },
  waiterModalList: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
  },
  waiterModalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    gap: SPACING.md,
  },
  waiterModalOptionActive: {
    backgroundColor: `${COLORS.success}10`,
  },
  waiterModalOptionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: `${COLORS.textSecondary}12`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  waiterModalOptionIconActive: {
    backgroundColor: `${COLORS.success}15`,
  },
  waiterModalOptionText: {
    fontSize: FONT_SIZE.md,
    color: COLORS.text,
    fontWeight: FONT_WEIGHT.medium,
  },
  waiterModalOptionTextActive: {
    color: COLORS.success,
    fontWeight: FONT_WEIGHT.bold,
  },
  waiterModalDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.sm,
    marginHorizontal: SPACING.md,
  },
  waiterModalRemoveOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    gap: SPACING.md,
  },
  waiterModalRemoveIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: `${COLORS.error}12`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  waiterModalRemoveText: {
    fontSize: FONT_SIZE.md,
    color: COLORS.error,
    fontWeight: FONT_WEIGHT.semibold,
  },
  waiterModalUpdating: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
    gap: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  // PIN Modal
  pinModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  pinModalContent: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.xl,
    padding: SPACING.xl,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
  },
  pinModalIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: `${COLORS.primary}15`,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  pinModalTitle: {
    fontSize: FONT_SIZE.lg,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
    marginBottom: SPACING.xs,
  },
  pinModalSubtitle: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: SPACING.lg,
    lineHeight: 20,
  },
  pinInput: {
    width: '100%',
    backgroundColor: COLORS.backgroundSecondary,
    borderRadius: BORDER_RADIUS.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    fontSize: FONT_SIZE.lg,
    color: COLORS.text,
    textAlign: 'center',
    letterSpacing: 8,
    fontWeight: FONT_WEIGHT.bold,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pinErrorText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.error,
    marginTop: SPACING.sm,
    textAlign: 'center',
  },
  pinModalButtons: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.lg,
    width: '100%',
  },
  pinCancelButton: {
    flex: 1,
    paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: COLORS.backgroundSecondary,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pinCancelText: {
    fontSize: FONT_SIZE.md,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.textSecondary,
  },
  pinConfirmButton: {
    flex: 1,
    paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
  },
  pinButtonDisabled: {
    opacity: 0.6,
  },
  pinConfirmText: {
    fontSize: FONT_SIZE.md,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.background,
  },
});
