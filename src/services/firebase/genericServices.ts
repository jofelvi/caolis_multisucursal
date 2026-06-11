/**
 * Generic Firestore Service using REST API
 * No Firebase SDK dependency - works on both client and server
 */

import {
  getAllDocuments,
  getDocumentById,
  createDocument,
  createDocumentWithId,
  updateDocument,
  deleteDocument,
  queryDocuments,
  queryDocumentsMultiple,
} from './firestoreRest';

import { User } from '@/modelTypes/user';
import { Supplier } from '@/modelTypes/supplier';
import { Product } from '@/modelTypes/product';
import { Category } from '@/modelTypes/category';
import { Table } from '@/modelTypes/table';
import { PurchaseOrder } from '@/modelTypes/purchaseOrder';
import { Order } from '@/modelTypes/order';
import { Customer } from '@/modelTypes/customer';
import { Payment } from '@/modelTypes/payment';
import { AccountReceivable } from '@/modelTypes/accountReceivable';
import { InvoiceStatusEnum } from '@/shared';
import { PagoMovil } from '@/modelTypes/pagoMovil';
import { Invoice } from '@/modelTypes/invoice';
import { Employee } from '@/modelTypes/employee';
import { Payroll } from '@/modelTypes/payroll';
import { Attendance } from '@/modelTypes/attendance';
import { Tip } from '@/modelTypes/tip';
import { Budget } from '@/modelTypes/budget';
import { PaymentReport } from '@/modelTypes/paymentReport';
import { PrintLog } from '@/modelTypes/printLog';
import { OrderStatusEnum } from '@/shared/types/enumShared';

const ACTIVE_ORDER_STATUSES: OrderStatusEnum[] = [
  OrderStatusEnum.PENDING,
  OrderStatusEnum.IN_PROGRESS,
  OrderStatusEnum.READY,
];

export class FirestoreService<T extends { id: string }> {
  constructor(private collectionName: string) {}

  async getAll(): Promise<T[]> {
    try {
      return await getAllDocuments<T>(this.collectionName);
    } catch (error) {
      console.error(`[FirestoreService] Error in getAll for ${this.collectionName}:`, error);
      throw error;
    }
  }

  async getById(id: string): Promise<T | null> {
    try {
      return await getDocumentById<T>(this.collectionName, id);
    } catch (error) {
      console.error(`[FirestoreService] Error in getById for ${this.collectionName}:`, error);
      throw error;
    }
  }

  async create(item: Omit<T, 'id'>): Promise<T> {
    try {
      const sanitizedItem = this.sanitizeData(item);
      return await createDocument<T>(this.collectionName, sanitizedItem as Omit<T, 'id'>);
    } catch (error) {
      console.error(`[FirestoreService] Error in create for ${this.collectionName}:`, error);
      throw error;
    }
  }

  async createWithId(id: string, item: Omit<T, 'id'>): Promise<T> {
    try {
      const sanitizedItem = this.sanitizeData(item);
      return await createDocumentWithId<T>(this.collectionName, id, sanitizedItem as Omit<T, 'id'>);
    } catch (error) {
      console.error(`[FirestoreService] Error in createWithId for ${this.collectionName}:`, error);
      throw error;
    }
  }

  async update(id: string, item: Partial<Omit<T, 'id'>>): Promise<void> {
    try {
      if (!id) {
        throw new Error('ID no proporcionado para actualización');
      }

      const sanitizedItem = this.sanitizeData(item);

      if (Object.keys(sanitizedItem).length === 0) {
        return;
      }

      await updateDocument<T>(this.collectionName, id, sanitizedItem as Partial<T>);
    } catch (error) {
      console.error(`[FirestoreService] Error in update for ${this.collectionName}:`, error);
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await deleteDocument(this.collectionName, id);
    } catch (error) {
      console.error(`[FirestoreService] Error in delete for ${this.collectionName}:`, error);
      throw error;
    }
  }

  // Método auxiliar para sanitizar datos
  private sanitizeData<D extends Record<string, unknown>>(
    data: D | null | undefined,
  ): Record<string, unknown> {
    if (data === null || data === undefined) {
      return {};
    }

    const sanitized: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined && typeof value !== 'function') {
        if (value instanceof Date) {
          sanitized[key] = value;
        } else if (
          value !== null &&
          typeof value === 'object' &&
          !Array.isArray(value)
        ) {
          sanitized[key] = this.sanitizeData(value as Record<string, unknown>);
        } else if (Array.isArray(value)) {
          sanitized[key] = value.map((item) => {
            if (
              item !== null &&
              typeof item === 'object' &&
              !(item instanceof Date)
            ) {
              return this.sanitizeData(item as Record<string, unknown>);
            }
            return item;
          });
        } else {
          sanitized[key] = value;
        }
      }
    }

    return sanitized;
  }
}

// Service instances
export const userService = new FirestoreService<User>('users');
export const supplierService = new FirestoreService<Supplier>('suppliers');
export const productService = new FirestoreService<Product>('products');
export const categoryService = new FirestoreService<Category>('categories');
export const tableService = new FirestoreService<Table>('tables');
export const purchaseOrderService = new FirestoreService<PurchaseOrder>('purchaseOrders');
export const orderService = new FirestoreService<Order>('orders');
export const customerService = new FirestoreService<Customer>('customers');
export const paymentService = new FirestoreService<Payment>('payments');
export const accountReceivableService = new FirestoreService<AccountReceivable>('accountReceivables');
export const pagoMovilService = new FirestoreService<PagoMovil>('pagoMoviles');
export const invoiceService = new FirestoreService<Invoice>('invoices');
export const employeeService = new FirestoreService<Employee>('employees');
export const payrollService = new FirestoreService<Payroll>('payrolls');
export const attendanceService = new FirestoreService<Attendance>('attendances');
export const tipService = new FirestoreService<Tip>('tips');
export const budgetService = new FirestoreService<Budget>('budgets');
export const paymentReportService = new FirestoreService<PaymentReport>('paymentReports');
export const printLogService = new FirestoreService<PrintLog>('printLogs');

// ============================================
// Unificacion de cuentas por cobrar
// ============================================

export async function mergeAccountsReceivable(accountIds: string[]): Promise<string> {
  if (accountIds.length < 2) throw new Error('Se requieren al menos 2 cuentas');

  const accounts: AccountReceivable[] = [];
  for (const aid of accountIds) {
    const acc = await accountReceivableService.getById(aid);
    if (!acc) throw new Error(`Cuenta ${aid} no encontrada`);
    if (acc.isMerged) throw new Error(`Cuenta ${acc.invoiceNumber} ya esta unificada`);
    if (acc.isConsolidated) throw new Error(`Cuenta ${acc.invoiceNumber} es una cuenta consolidada`);
    accounts.push(acc);
  }

  const totalAmount = accounts.reduce((sum, a) => sum + a.amount, 0);
  const totalPaid = accounts.reduce((sum, a) => sum + a.paidAmount, 0);
  const latestDueDate = accounts.reduce((latest, a) => {
    const d = new Date(a.dueDate);
    return d > latest ? d : latest;
  }, new Date(accounts[0].dueDate));
  const orderIds = accounts.map(a => a.orderId).filter((oid): oid is string => !!oid);
  const customerNames = [...new Set(accounts.map(a => a.customerName))];
  const invoiceNumber = `UNI-${Date.now().toString(16).slice(-8).toUpperCase()}`;

  const pendingAmount = totalAmount - totalPaid;
  const status = pendingAmount <= 0
    ? InvoiceStatusEnum.PAID
    : totalPaid > 0
      ? InvoiceStatusEnum.PARTIALLY_PAID
      : InvoiceStatusEnum.PENDING;

  const consolidated: Omit<AccountReceivable, 'id'> = {
    customerId: accounts[0].customerId,
    customerName: customerNames.join(' + '),
    invoiceNumber,
    amount: totalAmount,
    paidAmount: totalPaid,
    dueDate: latestDueDate,
    status,
    description: `Cuenta unificada de: ${accounts.map(a => a.invoiceNumber).join(', ')}`,
    createdAt: new Date(),
    updatedAt: new Date(),
    isConsolidated: true,
    mergedAccountIds: accountIds,
    mergedOrderIds: orderIds,
  };

  const createdDoc = await accountReceivableService.create(consolidated);
  const newId = createdDoc.id;

  for (const acc of accounts) {
    await accountReceivableService.update(acc.id, {
      isMerged: true,
      mergedIntoId: newId,
      updatedAt: new Date(),
    });
  }

  return newId;
}

export async function unmergeAccountReceivable(consolidatedId: string): Promise<void> {
  const consolidated = await accountReceivableService.getById(consolidatedId);
  if (!consolidated) throw new Error('Cuenta no encontrada');
  if (!consolidated.isConsolidated || !consolidated.mergedAccountIds?.length) {
    throw new Error('Esta cuenta no es una cuenta unificada');
  }

  for (const childId of consolidated.mergedAccountIds) {
    await accountReceivableService.update(childId, {
      isMerged: false,
      mergedIntoId: null,
      updatedAt: new Date(),
    });
  }

  await accountReceivableService.delete(consolidatedId);
}

// ============================================
// Ordenes activas — una sola query server-side
// Reemplaza 3 getAllDocuments('orders') por 1 query con IN
// ============================================

/** Trae SOLO ordenes activas (PENDING, IN_PROGRESS, READY) del servidor */
export const getAllActiveOrders = async (): Promise<Order[]> => {
  try {
    return await queryDocuments<Order>(
      'orders',
      'status',
      'IN',
      [OrderStatusEnum.PENDING, OrderStatusEnum.IN_PROGRESS, OrderStatusEnum.READY]
    );
  } catch (error) {
    console.error('[FirestoreService] Error in getAllActiveOrders:', error);
    throw error;
  }
};

/** Trae ordenes con paymentStatus pending_verification (marcadas por mesoneros) */
export const getPendingVerificationOrders = async (): Promise<Order[]> => {
  try {
    return await queryDocuments<Order>(
      'orders',
      'paymentStatus',
      'EQUAL',
      'pending_verification'
    );
  } catch (error) {
    console.error('[FirestoreService] Error in getPendingVerificationOrders:', error);
    throw error;
  }
};

/** Datos completos del POS en una sola carga optimizada */
export const loadPOSData = async (): Promise<{
  activeOrders: Order[];
  tables: Table[];
  users: User[];
}> => {
  const [activeOrders, tables, users] = await Promise.all([
    getAllActiveOrders(),
    tableService.getAll(),
    userService.getAll(),
  ]);
  return { activeOrders, tables, users };
};

// Helper functions using REST API

export const getCustomerReceivables = async (
  customerId: string,
): Promise<AccountReceivable[]> => {
  try {
    // Get by customerId and filter by status in memory
    const all = await queryDocuments<AccountReceivable>(
      'accountReceivables',
      'customerId',
      'EQUAL',
      customerId
    );
    return all.filter(ar => ar.status === 'pending' || ar.status === 'partially_paid');
  } catch (error) {
    console.error('[FirestoreService] Error in getCustomerReceivables:', error);
    throw error;
  }
};

export const getPagoMovilByReference = async (
  referenceNumber: string,
): Promise<PagoMovil | null> => {
  try {
    const results = await queryDocuments<PagoMovil>(
      'pagoMoviles',
      'referenceNumber',
      'EQUAL',
      referenceNumber
    );
    return results.length > 0 ? results[0] : null;
  } catch (error) {
    console.error('[FirestoreService] Error in getPagoMovilByReference:', error);
    throw error;
  }
};

export const isReferenceAlreadyVerified = async (
  referenceNumber: string,
): Promise<{ isVerified: boolean; existingPayment: PagoMovil | null }> => {
  try {
    const results = await queryDocumentsMultiple<PagoMovil>(
      'pagoMoviles',
      [
        { fieldPath: 'referenceNumber', operator: 'EQUAL', value: referenceNumber },
        { fieldPath: 'status', operator: 'EQUAL', value: 'verified' },
      ]
    );

    if (results.length === 0) {
      return { isVerified: false, existingPayment: null };
    }

    return { isVerified: true, existingPayment: results[0] };
  } catch (error) {
    console.error('[FirestoreService] Error in isReferenceAlreadyVerified:', error);
    throw error;
  }
};

/**
 * Resultado de validar si una referencia ya existe en el sistema.
 */
export interface ReferenceConflict {
  source: 'payments' | 'pagoMoviles';
  paymentId: string;
  orderId?: string;
  amount: number;
  method?: string;
  createdAt?: Date;
}

/**
 * Verifica si una referencia ya fue usada en otro pago.
 *
 * Busca en:
 * - Coleccion `payments` por `transactionId`
 * - Coleccion `pagoMoviles` por `referenceNumber`
 *
 * Si `excludeOrderId` se proporciona, ignora pagos de esa orden (util al
 * editar/reprocesar la misma orden).
 *
 * Retorna el conflicto si existe, o null si la referencia es unica.
 */
export const isPaymentReferenceUsed = async (
  reference: string,
  excludeOrderId?: string,
): Promise<ReferenceConflict | null> => {
  const trimmed = reference.trim();
  if (!trimmed) return null;

  try {
    // 1. Buscar en payments por transactionId
    const paymentResults = await queryDocuments<Payment>(
      'payments',
      'transactionId',
      'EQUAL',
      trimmed,
    );
    for (const p of paymentResults) {
      if (excludeOrderId && p.orderId === excludeOrderId) continue;
      return {
        source: 'payments',
        paymentId: p.id,
        orderId: p.orderId,
        amount: p.amount,
        method: p.method,
        createdAt: p.createdAt,
      };
    }

    // 2. Buscar en pagoMoviles por referenceNumber
    const pagoMovilResults = await queryDocuments<PagoMovil>(
      'pagoMoviles',
      'referenceNumber',
      'EQUAL',
      trimmed,
    );
    for (const pm of pagoMovilResults) {
      if (excludeOrderId && pm.orderId === excludeOrderId) continue;
      return {
        source: 'pagoMoviles',
        paymentId: pm.id,
        orderId: pm.orderId,
        amount: pm.expectedAmount ?? pm.expectedAmountUSD ?? 0,
        method: 'PAGO_MOVIL',
        createdAt: pm.createdAt,
      };
    }

    return null;
  } catch (error) {
    console.error('[FirestoreService] Error in isPaymentReferenceUsed:', error);
    throw error;
  }
};

export const getActiveOrderByTable = async (
  tableId: string,
): Promise<Order | null> => {
  try {
    const results = await queryDocuments<Order>(
      'orders',
      'tableId',
      'EQUAL',
      tableId
    );
    // Filter by status in memory
    const activeOrders = results.filter(
      order => ACTIVE_ORDER_STATUSES.includes(order.status)
    );
    return activeOrders.length > 0 ? activeOrders[0] : null;
  } catch (error) {
    console.error('[FirestoreService] Error in getActiveOrderByTable:', error);
    throw error;
  }
};

export const getActiveTakeawayOrders = async (): Promise<Order[]> => {
  try {
    const activeOrders = await getAllActiveOrders();
    return activeOrders.filter(
      order => !order.tableId && !order.sector
    );
  } catch (error) {
    console.error('[FirestoreService] Error in getActiveTakeawayOrders:', error);
    throw error;
  }
};

export const getActiveZoneOrders = async (): Promise<Order[]> => {
  try {
    const activeOrders = await getAllActiveOrders();
    return activeOrders.filter(order => !!order.sector);
  } catch (error) {
    console.error('[FirestoreService] Error en getActiveZoneOrders:', error);
    throw error;
  }
};

export const getActiveOrdersWithTables = async (): Promise<
  (Order & { tableNumber?: number })[]
> => {
  try {
    // Cargar ordenes activas y mesas en paralelo (2 requests server-side)
    const [activeOrders, allTables] = await Promise.all([
      getAllActiveOrders(),
      tableService.getAll(),
    ]);

    // Crear mapa de mesas para lookup O(1)
    const tableMap = new Map(allTables.map(t => [t.id, t]));

    return activeOrders.map((order) => {
      if (order.tableId) {
        const table = tableMap.get(order.tableId);
        return { ...order, tableNumber: table?.number };
      }
      return order;
    });
  } catch (error) {
    console.error('[FirestoreService] Error in getActiveOrdersWithTables:', error);
    throw error;
  }
};

export const getActiveEmployees = async (): Promise<Employee[]> => {
  try {
    return await queryDocuments<Employee>(
      'employees',
      'isActive',
      'EQUAL',
      true
    );
  } catch (error) {
    console.error('[FirestoreService] Error in getActiveEmployees:', error);
    throw error;
  }
};

export const getEmployeeByEmail = async (
  email: string,
): Promise<Employee | null> => {
  try {
    const results = await queryDocuments<Employee>(
      'employees',
      'email',
      'EQUAL',
      email.toLowerCase().trim()
    );
    return results.length > 0 ? results[0] : null;
  } catch (error) {
    console.error('[FirestoreService] Error in getEmployeeByEmail:', error);
    throw error;
  }
};

export const getEmployeeAttendanceByDate = async (
  employeeId: string,
  date: Date,
): Promise<Attendance | null> => {
  try {
    const results = await queryDocuments<Attendance>(
      'attendances',
      'employeeId',
      'EQUAL',
      employeeId
    );

    const targetDate = new Date(date);
    targetDate.setHours(0, 0, 0, 0);

    const todayAttendance = results.find((attendance) => {
      const attendanceDate = new Date(attendance.date as unknown as string);
      attendanceDate.setHours(0, 0, 0, 0);
      return attendanceDate.getTime() === targetDate.getTime();
    });

    return todayAttendance || null;
  } catch (error) {
    console.error('[FirestoreService] Error in getEmployeeAttendanceByDate:', error);
    throw error;
  }
};

export const getEmployeeAttendanceByPeriod = async (
  employeeId: string,
  startDate: Date,
  endDate: Date,
): Promise<Attendance[]> => {
  try {
    const results = await queryDocuments<Attendance>(
      'attendances',
      'employeeId',
      'EQUAL',
      employeeId
    );

    // Filter by date range in memory
    return results.filter(attendance => {
      const attendanceDate = new Date(attendance.date as unknown as string);
      return attendanceDate >= startDate && attendanceDate <= endDate;
    });
  } catch (error) {
    console.error('[FirestoreService] Error in getEmployeeAttendanceByPeriod:', error);
    throw error;
  }
};

export const getEmployeePayrollByPeriod = async (
  employeeId: string,
  month: number,
  year: number,
): Promise<Payroll | null> => {
  try {
    const results = await queryDocuments<Payroll>(
      'payrolls',
      'employeeId',
      'EQUAL',
      employeeId
    );

    // Filter by period in memory
    const payroll = results.find(
      p => p.period?.month === month && p.period?.year === year
    );

    return payroll || null;
  } catch (error) {
    console.error('[FirestoreService] Error in getEmployeePayrollByPeriod:', error);
    throw error;
  }
};

export const fetchAllAttendancesByUserId = async (
  employeeId: string,
): Promise<Attendance[]> => {
  try {
    const results = await queryDocuments<Attendance>(
      'attendances',
      'employeeId',
      'EQUAL',
      employeeId
    );

    // Sort by date descending
    return results.sort((a, b) => {
      const dateA = new Date(a.date as unknown as string).getTime();
      const dateB = new Date(b.date as unknown as string).getTime();
      return dateB - dateA;
    });
  } catch (error) {
    console.error('[FirestoreService] Error in fetchAllAttendancesByUserId:', error);
    throw error;
  }
};
