export type RootStackParamList = {
  // Auth
  Login: undefined;
  Register: undefined;
  RegisterStep1: undefined;
  RegisterStep2: {
    isMember: boolean;
    associateNumber?: string;
  };
  RegisterStep3: {
    isMember: boolean;
    associateNumber?: string;
    incomeRange?: string;
  };
  RegisterStep4: {
    isMember: boolean;
    associateNumber?: string;
    incomeRange?: string;
  };
  RegisterStep5: {
    isMember: boolean;
    hasCredit: boolean;
  };

  // Main tabs
  MainTabs: undefined;

  // Stack screens
  Products: {
    categoryId: string;
    categoryName: string;
  };
  OrderDetail: {
    orderId: string;
  };
  Chat: {
    orderId: string;
  };

  // Waiter stack screens
  WaiterTabs: undefined;
  WaiterCreateOrder: {
    tableId?: string;
    tableName?: string;
    sector?: string;
    orderId?: string;
    existingItems?: string;
  };
  WaiterPayment: {
    orderId: string;
    tableId?: string;
  };
  WaiterCommissionDetail: {
    pagoId: string;
  };

  // Admin stack screens
  AdminTabs: undefined;

  // Cashier stack screens
  CashierTabs: undefined;
  CashierCreateOrder: {
    tableId?: string;
    tableName?: string;
    sector?: string;
  };
  CashierPayment: {
    orderId: string;
    tableId?: string;
  };
  CashierClose: {
    sessionId: string;
  };
  CashierHistory: undefined;

  // Kitchen / Bar (Fase 3 — pantalla unica sin tabs)
  Kitchen: undefined;
  KitchenInventory: undefined;
  Bar: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Cart: undefined;
  Orders: undefined;
  Profile: undefined;
};

export type WaiterTabParamList = {
  Tables: undefined;
  Zones: undefined;
  WaiterMenu: undefined;
  WaiterOrders: undefined;
  WaiterCommissions: undefined;
  WaiterAttendance: undefined;
  Profile: undefined;
};

export type CashierTabParamList = {
  CashierOrders: undefined;
  Tables: undefined;
  Zones: undefined;
  CashierAttendance: undefined;
  Profile: undefined;
};

export type AdminTabParamList = {
  CashierOrders: undefined;
  Tables: undefined;
  Zones: undefined;
  WaiterOrders: undefined;
  AdminAttendance: undefined;
  Profile: undefined;
};
