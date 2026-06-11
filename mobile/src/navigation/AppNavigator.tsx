import React, { useRef, useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text, View, StyleSheet, Animated, Easing, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import { useAuthStore } from '../store';
import { UserRoleEnum } from '../types';
import {
  LoginScreen,
  RegisterScreen,
  RegisterStep1Screen,
  RegisterStep2Screen,
  RegisterStep3Screen,
  RegisterStep4Screen,
  RegisterStep5Screen,
  HomeScreen,
  ProductsScreen,
  CartScreen,
  OrdersScreen,
  OrderDetailScreen,
  ProfileScreen,
  TablesScreen,
  WaiterMenuScreen,
  WaiterCreateOrderScreen,
  WaiterOrdersScreen,
  WaiterPaymentScreen,
  WaiterAttendanceScreen,
  WaiterCommissionsScreen,
  WaiterCommissionDetailScreen,
  ZonesScreen,
  ChatScreen,
  CashierOrdersScreen,
  CashierCreateOrderScreen,
  CashierPaymentScreen,
  CashierZonesScreen,
  CashierCloseScreen,
  CashierHistoryScreen,
  KitchenScreen,
  KitchenInventoryScreen,
  BarScreen,
} from '../screens';
import { RootStackParamList, MainTabParamList, WaiterTabParamList, CashierTabParamList, AdminTabParamList } from './types';
import { COLORS, SPACING, FONT_SIZE, FONT_WEIGHT, SHADOWS, BORDER_RADIUS } from '../constants';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();
const WaiterTab = createBottomTabNavigator<WaiterTabParamList>();
const CashierTab = createBottomTabNavigator<CashierTabParamList>();
const AdminTab = createBottomTabNavigator<AdminTabParamList>();

type TabIconName = 'home' | 'home-outline' | 'cart' | 'cart-outline' | 'receipt' | 'receipt-outline' | 'person' | 'person-outline';

const getTabIcon = (routeName: string, focused: boolean): TabIconName => {
  const icons: Record<string, { focused: TabIconName; unfocused: TabIconName }> = {
    Home: { focused: 'home', unfocused: 'home-outline' },
    Cart: { focused: 'cart', unfocused: 'cart-outline' },
    Orders: { focused: 'receipt', unfocused: 'receipt-outline' },
    Profile: { focused: 'person', unfocused: 'person-outline' },
  };
  const icon = icons[routeName];
  return focused ? icon.focused : icon.unfocused;
};

type WaiterTabIconName =
  | 'grid'
  | 'grid-outline'
  | 'map'
  | 'map-outline'
  | 'restaurant'
  | 'restaurant-outline'
  | 'receipt'
  | 'receipt-outline'
  | 'wallet'
  | 'wallet-outline'
  | 'person'
  | 'person-outline'
  | 'finger-print'
  | 'finger-print-outline';

const getWaiterTabIcon = (routeName: string, focused: boolean): WaiterTabIconName => {
  const icons: Record<string, { focused: WaiterTabIconName; unfocused: WaiterTabIconName }> = {
    Tables: { focused: 'grid', unfocused: 'grid-outline' },
    Zones: { focused: 'map', unfocused: 'map-outline' },
    WaiterMenu: { focused: 'restaurant', unfocused: 'restaurant-outline' },
    WaiterOrders: { focused: 'receipt', unfocused: 'receipt-outline' },
    WaiterCommissions: { focused: 'wallet', unfocused: 'wallet-outline' },
    WaiterAttendance: { focused: 'finger-print', unfocused: 'finger-print-outline' },
    Profile: { focused: 'person', unfocused: 'person-outline' },
  };
  const icon = icons[routeName] ?? icons.Profile;
  return focused ? icon.focused : icon.unfocused;
};

const tabBarScreenOptions = {
  tabBarActiveTintColor: COLORS.primary,
  tabBarInactiveTintColor: COLORS.textSecondary,
  tabBarStyle: {
    backgroundColor: COLORS.surface,
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    paddingTop: SPACING.xs,
    ...SHADOWS.small,
  },
  tabBarLabelStyle: {
    fontSize: FONT_SIZE.xs,
    fontWeight: FONT_WEIGHT.medium,
    marginTop: 2,
  },
  headerStyle: {
    backgroundColor: COLORS.background,
    elevation: 0,
    shadowOpacity: 0,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTintColor: COLORS.text,
  headerTitleStyle: {
    fontWeight: FONT_WEIGHT.semibold as '600',
    fontSize: FONT_SIZE.lg,
  },
};

// Loading screen separado con animaciones
const SplashScreen: React.FC = () => {
  const scaleAnim = useRef(new Animated.Value(0.7)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const glowOpacity = useRef(new Animated.Value(0.3)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 55,
          friction: 7,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 500,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(textOpacity, {
        toValue: 1,
        duration: 300,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start();

    // Glow pulse loop
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowOpacity, { toValue: 0.7, duration: 900, useNativeDriver: true }),
        Animated.timing(glowOpacity, { toValue: 0.3, duration: 900, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  return (
    <View style={styles.loadingContainer}>
      {/* Blobs decorativos */}
      <View style={[styles.blob, styles.blobTop]} />
      <View style={[styles.blob, styles.blobBottom]} />

      <Animated.View style={{ opacity: opacityAnim, transform: [{ scale: scaleAnim }] }}>
        {/* Glow detrás del logo */}
        <Animated.View style={[styles.logoGlow, { opacity: glowOpacity }]} />

        <LinearGradient
          colors={[`${COLORS.primary}25`, `${COLORS.primary}08`]}
          style={styles.logoContainer}
        >
          <Ionicons name="restaurant" size={52} color={COLORS.primary} />
        </LinearGradient>
      </Animated.View>

      <Animated.View style={{ opacity: textOpacity, alignItems: 'center' }}>
        <Text style={styles.appName}>Arena Restobar</Text>
        <Text style={styles.loadingText}>Preparando todo para ti...</Text>
      </Animated.View>

      {/* Puntos de carga */}
      <Animated.View style={[styles.dotsRow, { opacity: textOpacity }]}>
        <View style={[styles.dot, styles.dotActive]} />
        <View style={styles.dot} />
        <View style={styles.dot} />
      </Animated.View>
    </View>
  );
};

// Main Tab Navigator (Customer)
const MainTabNavigator: React.FC = () => {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ color }) => (
          <Ionicons name={getTabIcon(route.name, color === COLORS.primary)} size={24} color={color} />
        ),
        ...tabBarScreenOptions,
      })}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{ title: 'Inicio', headerShown: false }}
      />
      <Tab.Screen
        name="Cart"
        component={CartScreen}
        options={{
          title: 'Carrito',
          headerTitle: 'Mi Carrito',
        }}
      />
      <Tab.Screen
        name="Orders"
        component={OrdersScreen}
        options={{
          title: 'Pedidos',
          headerTitle: 'Mis Pedidos',
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'Perfil',
          headerTitle: 'Mi Perfil',
        }}
      />
    </Tab.Navigator>
  );
};

// Waiter Tab Navigator
const WaiterTabNavigator: React.FC = () => {
  return (
    <WaiterTab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ color }) => (
          <Ionicons name={getWaiterTabIcon(route.name, color === COLORS.primary)} size={24} color={color} />
        ),
        ...tabBarScreenOptions,
      })}
    >
      <WaiterTab.Screen
        name="Tables"
        component={TablesScreen}
        options={{ title: 'Mesas', headerTitle: 'Mesas' }}
      />
      <WaiterTab.Screen
        name="Zones"
        component={ZonesScreen}
        options={{ title: 'Zonas', headerTitle: 'Zonas' }}
      />
      <WaiterTab.Screen
        name="WaiterMenu"
        component={WaiterMenuScreen}
        options={{ title: 'Menú', headerTitle: 'Menú' }}
      />
      <WaiterTab.Screen
        name="WaiterOrders"
        component={WaiterOrdersScreen}
        options={{ title: 'Pedidos', headerTitle: 'Mis Pedidos' }}
      />
      <WaiterTab.Screen
        name="WaiterCommissions"
        component={WaiterCommissionsScreen}
        options={{ title: 'Comisiones', headerTitle: 'Mis comisiones' }}
      />
      <WaiterTab.Screen
        name="WaiterAttendance"
        component={WaiterAttendanceScreen}
        options={{ title: 'Asistencia', headerTitle: 'Asistencia' }}
      />
      <WaiterTab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ title: 'Perfil', headerTitle: 'Mi Perfil' }}
      />
    </WaiterTab.Navigator>
  );
};

type CashierTabIconName = 'cash' | 'cash-outline' | 'grid' | 'grid-outline' | 'map' | 'map-outline' | 'person' | 'person-outline' | 'finger-print' | 'finger-print-outline';

const getCashierTabIcon = (routeName: string, focused: boolean): CashierTabIconName => {
  const icons: Record<string, { focused: CashierTabIconName; unfocused: CashierTabIconName }> = {
    CashierOrders: { focused: 'cash', unfocused: 'cash-outline' },
    Tables: { focused: 'grid', unfocused: 'grid-outline' },
    Zones: { focused: 'map', unfocused: 'map-outline' },
    CashierAttendance: { focused: 'finger-print', unfocused: 'finger-print-outline' },
    Profile: { focused: 'person', unfocused: 'person-outline' },
  };
  const icon = icons[routeName];
  return focused ? icon.focused : icon.unfocused;
};

// Cashier Tab Navigator
const CashierTabNavigator: React.FC = () => {
  return (
    <CashierTab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ color }) => (
          <Ionicons name={getCashierTabIcon(route.name, color === COLORS.primary)} size={24} color={color} />
        ),
        ...tabBarScreenOptions,
      })}
    >
      <CashierTab.Screen
        name="CashierOrders"
        component={CashierOrdersScreen}
        options={{ title: 'Caja', headerTitle: 'Caja' }}
      />
      <CashierTab.Screen
        name="Tables"
        component={TablesScreen}
        options={{ title: 'Mesas', headerTitle: 'Mesas' }}
      />
      <CashierTab.Screen
        name="Zones"
        component={CashierZonesScreen}
        options={{ title: 'Zonas', headerTitle: 'Zonas' }}
      />
      <CashierTab.Screen
        name="CashierAttendance"
        component={WaiterAttendanceScreen}
        options={{ title: 'Asistencia', headerTitle: 'Asistencia' }}
      />
      <CashierTab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ title: 'Perfil', headerTitle: 'Mi Perfil' }}
      />
    </CashierTab.Navigator>
  );
};

// Cashier Stack Navigator
const CashierStackNavigator: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: {
          backgroundColor: COLORS.background,
        },
        headerTintColor: COLORS.text,
        headerTitleStyle: {
          fontWeight: FONT_WEIGHT.semibold,
          fontSize: FONT_SIZE.lg,
        },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: COLORS.backgroundSecondary },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen
        name="CashierTabs"
        component={CashierTabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="CashierCreateOrder"
        component={CashierCreateOrderScreen}
        options={{ title: 'Crear Pedido' }}
      />
      <Stack.Screen
        name="CashierPayment"
        component={CashierPaymentScreen}
        options={{ title: 'Cobrar Orden' }}
      />
      <Stack.Screen
        name="CashierClose"
        component={CashierCloseScreen}
        options={{ title: 'Cerrar Caja' }}
      />
      <Stack.Screen
        name="CashierHistory"
        component={CashierHistoryScreen}
        options={{ title: 'Historial de Caja' }}
      />
      <Stack.Screen
        name="OrderDetail"
        component={OrderDetailScreen}
        options={{ title: 'Detalle del Pedido' }}
      />
      <Stack.Screen
        name="WaiterCreateOrder"
        component={WaiterCreateOrderScreen}
        options={{ title: 'Agregar Productos' }}
      />
      <Stack.Screen
        name="Products"
        component={ProductsScreen}
        options={{ title: 'Productos' }}
      />
      <Stack.Screen
        name="Chat"
        component={ChatScreen}
        options={{ title: 'Chat' }}
      />
    </Stack.Navigator>
  );
};

// Admin Tab Icons
type AdminTabIconName = 'cash' | 'cash-outline' | 'grid' | 'grid-outline' | 'map' | 'map-outline' | 'receipt' | 'receipt-outline' | 'person' | 'person-outline' | 'finger-print' | 'finger-print-outline';

const getAdminTabIcon = (routeName: string, focused: boolean): AdminTabIconName => {
  const icons: Record<string, { focused: AdminTabIconName; unfocused: AdminTabIconName }> = {
    CashierOrders: { focused: 'cash', unfocused: 'cash-outline' },
    Tables: { focused: 'grid', unfocused: 'grid-outline' },
    Zones: { focused: 'map', unfocused: 'map-outline' },
    WaiterOrders: { focused: 'receipt', unfocused: 'receipt-outline' },
    AdminAttendance: { focused: 'finger-print', unfocused: 'finger-print-outline' },
    Profile: { focused: 'person', unfocused: 'person-outline' },
  };
  const icon = icons[routeName];
  return focused ? icon.focused : icon.unfocused;
};

// Admin Tab Navigator
const AdminTabNavigator: React.FC = () => {
  return (
    <AdminTab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ color }) => (
          <Ionicons name={getAdminTabIcon(route.name, color === COLORS.primary)} size={24} color={color} />
        ),
        ...tabBarScreenOptions,
      })}
    >
      <AdminTab.Screen
        name="CashierOrders"
        component={CashierOrdersScreen}
        options={{ title: 'Caja', headerTitle: 'Caja' }}
      />
      <AdminTab.Screen
        name="Tables"
        component={TablesScreen}
        options={{ title: 'Mesas', headerTitle: 'Mesas' }}
      />
      <AdminTab.Screen
        name="Zones"
        component={CashierZonesScreen}
        options={{ title: 'Zonas', headerTitle: 'Zonas' }}
      />
      <AdminTab.Screen
        name="WaiterOrders"
        component={WaiterOrdersScreen}
        options={{ title: 'Pedidos', headerTitle: 'Todos los Pedidos' }}
      />
      <AdminTab.Screen
        name="AdminAttendance"
        component={WaiterAttendanceScreen}
        options={{ title: 'Asistencia', headerTitle: 'Asistencia' }}
      />
      <AdminTab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ title: 'Perfil', headerTitle: 'Mi Perfil' }}
      />
    </AdminTab.Navigator>
  );
};

// Admin Stack Navigator (all cashier + waiter screens)
const AdminStackNavigator: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: {
          backgroundColor: COLORS.background,
        },
        headerTintColor: COLORS.text,
        headerTitleStyle: {
          fontWeight: FONT_WEIGHT.semibold,
          fontSize: FONT_SIZE.lg,
        },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: COLORS.backgroundSecondary },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen
        name="AdminTabs"
        component={AdminTabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="CashierCreateOrder"
        component={CashierCreateOrderScreen}
        options={{ title: 'Crear Pedido' }}
      />
      <Stack.Screen
        name="CashierPayment"
        component={CashierPaymentScreen}
        options={{ title: 'Cobrar Orden' }}
      />
      <Stack.Screen
        name="CashierClose"
        component={CashierCloseScreen}
        options={{ title: 'Cerrar Caja' }}
      />
      <Stack.Screen
        name="CashierHistory"
        component={CashierHistoryScreen}
        options={{ title: 'Historial de Caja' }}
      />
      <Stack.Screen
        name="WaiterCreateOrder"
        component={WaiterCreateOrderScreen}
        options={({ route }) => ({
          title: route.params?.orderId ? 'Agregar Productos' : 'Crear Pedido',
        })}
      />
      <Stack.Screen
        name="WaiterPayment"
        component={WaiterPaymentScreen}
        options={{ title: 'Cobrar Mesa' }}
      />
      <Stack.Screen
        name="OrderDetail"
        component={OrderDetailScreen}
        options={{ title: 'Detalle del Pedido' }}
      />
      <Stack.Screen
        name="Products"
        component={ProductsScreen}
        options={{ title: 'Productos' }}
      />
      <Stack.Screen
        name="Chat"
        component={ChatScreen}
        options={{ title: 'Chat' }}
      />
    </Stack.Navigator>
  );
};

// Kitchen Stack Navigator (rol KITCHEN — pantalla de órdenes + inventario)
const KitchenStackNavigator: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: {
          backgroundColor: COLORS.background,
        },
        headerTintColor: COLORS.text,
        headerTitleStyle: {
          fontWeight: FONT_WEIGHT.semibold,
          fontSize: FONT_SIZE.lg,
        },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: COLORS.backgroundSecondary },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen
        name="Kitchen"
        component={KitchenScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="KitchenInventory"
        component={KitchenInventoryScreen}
        options={{ title: 'Inventario' }}
      />
    </Stack.Navigator>
  );
};

// Bar Stack Navigator (rol BAR — solo una pantalla, sin tabs)
const BarStackNavigator: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: COLORS.background },
      }}
    >
      <Stack.Screen name="Bar" component={BarScreen} />
    </Stack.Navigator>
  );
};

// Auth Stack Navigator
const AuthStackNavigator: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: COLORS.background },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="RegisterStep1" component={RegisterStep1Screen} />
      <Stack.Screen name="RegisterStep2" component={RegisterStep2Screen} />
      <Stack.Screen name="RegisterStep3" component={RegisterStep3Screen} />
      <Stack.Screen name="RegisterStep4" component={RegisterStep4Screen} />
      <Stack.Screen name="RegisterStep5" component={RegisterStep5Screen} />
    </Stack.Navigator>
  );
};

// Main Stack Navigator (Customer)
const MainStackNavigator: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: {
          backgroundColor: COLORS.background,
        },
        headerTintColor: COLORS.text,
        headerTitleStyle: {
          fontWeight: FONT_WEIGHT.semibold,
          fontSize: FONT_SIZE.lg,
        },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: COLORS.backgroundSecondary },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen
        name="MainTabs"
        component={MainTabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Products"
        component={ProductsScreen}
        options={{ title: 'Productos' }}
      />
      <Stack.Screen
        name="OrderDetail"
        component={OrderDetailScreen}
        options={{ title: 'Detalle del Pedido' }}
      />
      <Stack.Screen
        name="Chat"
        component={ChatScreen}
        options={{ title: 'Chat' }}
      />
    </Stack.Navigator>
  );
};

// Waiter Stack Navigator
const WaiterStackNavigator: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: {
          backgroundColor: COLORS.background,
        },
        headerTintColor: COLORS.text,
        headerTitleStyle: {
          fontWeight: FONT_WEIGHT.semibold,
          fontSize: FONT_SIZE.lg,
        },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: COLORS.backgroundSecondary },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen
        name="WaiterTabs"
        component={WaiterTabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="WaiterCreateOrder"
        component={WaiterCreateOrderScreen}
        options={({ route }) => ({
          title: route.params?.orderId ? 'Agregar Productos' : 'Crear Pedido',
        })}
      />
      <Stack.Screen
        name="WaiterPayment"
        component={WaiterPaymentScreen}
        options={{ title: 'Cobrar Mesa' }}
      />
      <Stack.Screen
        name="WaiterCommissionDetail"
        component={WaiterCommissionDetailScreen}
        options={{ title: 'Detalle de liquidación' }}
      />
      <Stack.Screen
        name="Products"
        component={ProductsScreen}
        options={{ title: 'Productos' }}
      />
      <Stack.Screen
        name="OrderDetail"
        component={OrderDetailScreen}
        options={{ title: 'Detalle del Pedido' }}
      />
      <Stack.Screen
        name="Chat"
        component={ChatScreen}
        options={{ title: 'Chat' }}
      />
    </Stack.Navigator>
  );
};

// Root Navigator
export const AppNavigator: React.FC = () => {
  const isInitializing = useAuthStore((state) => state.isInitializing);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const role = useAuthStore((state) => state.role);

  if (isInitializing) {
    return <SplashScreen />;
  }

  const isAdmin = role === UserRoleEnum.ADMIN;

  const isWaiter = role === UserRoleEnum.WAITER ||
    role === UserRoleEnum.MANAGER;

  const isCashier = role === UserRoleEnum.CASHIER;

  const isKitchen = role === UserRoleEnum.KITCHEN;
  const isBar = role === UserRoleEnum.BAR;

  return (
    <NavigationContainer>
      {!isAuthenticated ? (
        <AuthStackNavigator />
      ) : isAdmin ? (
        <AdminStackNavigator />
      ) : isCashier ? (
        <CashierStackNavigator />
      ) : isKitchen ? (
        <KitchenStackNavigator />
      ) : isBar ? (
        <BarStackNavigator />
      ) : isWaiter ? (
        <WaiterStackNavigator />
      ) : (
        <MainStackNavigator />
      )}
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    gap: SPACING.xl,
  },
  blob: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: COLORS.primary,
    opacity: 0.05,
  },
  blobTop: {
    width: 300,
    height: 300,
    top: -80,
    right: -80,
  },
  blobBottom: {
    width: 250,
    height: 250,
    bottom: -60,
    left: -80,
  },
  logoGlow: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: COLORS.primary,
    alignSelf: 'center',
    top: -20,
  },
  logoContainer: {
    width: 120,
    height: 120,
    borderRadius: BORDER_RADIUS.xxl,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: `${COLORS.primary}30`,
  },
  appName: {
    fontSize: FONT_SIZE.xxl,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
    letterSpacing: 0.5,
  },
  loadingText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.border,
  },
  dotActive: {
    backgroundColor: COLORS.primary,
    width: 18,
    borderRadius: 3,
  },
});
