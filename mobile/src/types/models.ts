// Modelos compartidos con el proyecto web
import {
  CurrencyEnum,
  ProductTypeEnum,
  ProductStationEnum,
  OrderStatusEnum,
  PaymentMethodEnum,
  PaymentStatusEnum,
  TableStatusEnum,
  InvoiceStatusEnum,
  OrderTypeEnum,
  UserRoleEnum,
  AttendanceStatusEnum,
  ZoneSectorEnum,
  ChatStatusEnum,
} from './enums';

export interface Category {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  createdAt: Date | null;
  updatedAt?: Date | null;
  imageUrl?: string | null;
  isForSale: boolean;
}

export interface Ingredient {
  productId: string;
  quantity: number;
  unit: string;
  wastePercentage: number;
}

export interface Product {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  currency: CurrencyEnum;
  type: ProductTypeEnum;
  categoryId: string;
  supplierIds?: (string | undefined)[] | null;
  createdAt?: Date | null;
  isActive: boolean;
  isForSale: boolean;
  cost?: number;
  category?: string;
  sku?: string | null;
  barcode?: string | null;
  stock: number;
  minStock?: number | null;
  presentation?: string | null;
  presentationQuantity?: number | null;
  updatedAt?: Date | null;
  imageUrl?: string | null;
  ingredients?: Ingredient[] | null;
  nivel?: number | null;
  station?: ProductStationEnum | null;
}

export interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  notes?: string | null;
  deliveredQty?: number;
  sentQty?: number;          // Cantidad "marcada" como enviada (puede mentir)
  printedQty?: number;       // Cantidad CONFIRMADA impresa
  printedAt?: string;        // ISO timestamp de ultima impresion exitosa
  station?: 'KITCHEN' | 'BAR' | null;
  addedAt?: string;
  addedBy?: string;
  printAttempts?: PrintAttempt[];
  // Pack products (tobos, cajas): unidades totales del pack.
  // Si > 0, el item representa N unidades individuales entregadas en rondas.
  presentationQty?: number;
}

export type PrintAttemptStatus =
  | 'success'
  | 'skipped'
  | 'queued'
  | 'service_down'
  | 'http_500'
  | 'printer_offline'
  | 'printer_paper_out'
  | 'printer_error'
  | 'network_error'
  | 'exception';

export interface PrintAttempt {
  at: string;
  qty: number;
  station: 'KITCHEN' | 'BAR' | 'CAJA';
  status: PrintAttemptStatus;
  errorMessage?: string | null;
  printerName?: string | null;
  attemptId: string;
  userId?: string | null;
  via?: 'local' | 'queue' | null;
}

export interface PendingPaymentEntry {
  method: PaymentMethodEnum;
  amount: number;
  amountBs: number;
  reference?: string | null;
  pagoMovilPhone?: string | null;
  pagoMovilCedula?: string | null;
  pagoMovilBanco?: string | null;
  proofUrls?: string[] | null;
}

export interface AdditionalNote {
  text: string;
  createdAt: Date | string;
  authorId?: string;
  authorName?: string;
}

export interface Order {
  id: string;
  orderNumber?: string | null; // Numero legible: "A001-08-04-2026"
  customerId: string;
  customerName?: string;
  userId?: string;
  orderType?: OrderTypeEnum;
  items: OrderItem[];
  status: OrderStatusEnum;
  paymentStatus: PaymentStatusEnum;
  paymentMethod?: PaymentMethodEnum;
  subtotal: number;
  tax?: number;
  serviceCharge?: number;
  tipAmount?: number;
  total: number;
  tableId?: string | null;
  tableName?: string | null;
  notes?: string | null;
  additionalNotes?: AdditionalNote[] | null;
  isDeleted?: boolean;
  deletedAt?: Date | null;
  deletedBy?: string | null;
  deletedReason?: string | null;
  paymentReference?: string | null;
  bcvRate?: number;
  paymentAmountBs?: number | null;
  paymentProofUrls?: string[] | null;
  pagoMovilPhone?: string | null;
  pagoMovilCedula?: string | null;
  pagoMovilBanco?: string | null;
  pendingPayments?: PendingPaymentEntry[] | null;
  // Rechazo de pago por el cajero
  paymentRejected?: boolean;
  paymentRejectionReason?: string | null;
  paymentRejectedAt?: Date | null;
  paymentRejectedBy?: string | null;
  waiterId?: string | null;
  waiterName?: string | null;
  customerAlias?: string | null;
  sector?: ZoneSectorEnum | null;
  customerLocation?: GpsCoordinates | null;
  createdAt: Date | null;
  updatedAt?: Date | null;
}

export interface Customer {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  memberNumber?: string | null;
  role?: UserRoleEnum;
  createdAt: Date | null;
  updatedAt?: Date | null;
  isActive: boolean;

  // Identificación
  identificationId?: string | null;
  identificationType?: string | null;
  associateNumber?: string | null;

  // Perfil
  profession?: string | null;
  incomeRange?: string | null;

  // Conocimiento de marca
  knowsArena?: string | null;
  howFoundUs?: string | null;

  // Preferencias de consumo
  spendingCategories?: string[] | null;
  visitFrequency?: string | null;
  consumePreferences?: string[] | null;

  // Crédito y membresía
  creditLimit?: number | null;
  isMember?: boolean | null;
  profileComplete?: boolean | null;
  linkedUserId?: string | null;
}

// Tipos para el carrito local
export interface CartItem {
  product: Product;
  quantity: number;
  notes?: string;
  // Pack products (tobos, cajas): unidades por pack. Cuando es > 0 la
  // cantidad visible en el carrito es "packs" pero en la orden se expande
  // a quantity * presentationQty unidades individuales.
  presentationQty?: number;
}

export interface Cart {
  items: CartItem[];
  subtotal: number;
  total: number;
}

// Modelo de mesa (compartido con POS web)
export interface Table {
  id: string;
  name: string;
  capacity: number;
  status: TableStatusEnum;
  orderId?: string | null;
  claimedBy?: string | null;
  claimedByName?: string | null;
  claimedAt?: Date | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

// Modelo de factura (compartido con POS web)
export interface InvoiceItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  orderId: string;
  customerId?: string | null;
  customerName?: string | null;
  userId?: string;
  items: InvoiceItem[];
  subtotal: number;
  tax: number;
  total: number;
  status: InvoiceStatusEnum;
  paymentMethod?: PaymentMethodEnum;
  notes?: string | null;
  createdAt: Date | null;
  updatedAt?: Date | null;
}

// Modelo de pago (compartido con POS web)
export interface Payment {
  id: string;
  invoiceId: string;
  orderId: string;
  userId?: string;
  amount: number;
  paymentMethod: PaymentMethodEnum;
  reference?: string | null;
  notes?: string | null;
  createdAt: Date | null;
}

// GPS
export interface GpsCoordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
}

// Asistencia (compatible con web POS)
export interface Attendance {
  id: string;
  employeeId: string;
  userId?: string;
  date: Date;
  checkIn?: Date;
  checkOut?: Date;
  totalHours: number;
  overtimeHours: number;
  hoursWorked?: number;
  status: AttendanceStatusEnum;
  notes?: string;
  photoUrl?: string;
  checkOutPhotoUrl?: string;
  location?: {
    checkIn?: GpsCoordinates | null;
    checkOut?: GpsCoordinates | null;
  };
  createdAt: Date;
  updatedAt: Date;
}

// Chat
export interface ChatMessage {
  senderId: string;
  senderName: string;
  senderRole: 'customer' | 'waiter';
  text: string;
  location?: GpsCoordinates;
  timestamp: Date;
}

export interface Chat {
  id: string;
  orderId: string;
  customerId: string;
  customerName: string;
  waiterId: string;
  waiterName: string;
  messages: ChatMessage[];
  status: ChatStatusEnum;
  createdAt: Date;
}

// Kitchen Inventory (Stock Management)
export interface KitchenStockItem {
  productId: string;
  productName: string;
  unit: string;
  initial?: number;
  pulled?: number;
  consumed?: number;
  remaining?: number;
  quantity?: number;
}

export interface KitchenMidPull extends KitchenStockItem {
  at: string;
  by: string;
}

export interface KitchenWasteItem {
  productId: string;
  productName: string;
  expected: number;
  actual: number;
  difference: number;
}

export interface KitchenSession {
  id: string;
  openedAt: string;
  openedBy: string;
  closedAt?: string;
  status: 'open' | 'closed';
  initialStock: KitchenStockItem[];
  midPulls: KitchenMidPull[];
  physicalCount?: KitchenStockItem[];
  waste?: KitchenWasteItem[];
}

export interface KitchenLiveStockItem extends KitchenStockItem {
  initial: number;
  pulled: number;
  consumed: number;
  remaining: number;
}

export interface KitchenLiveStock {
  session: KitchenSession | null;
  stock: KitchenLiveStockItem[];
}
