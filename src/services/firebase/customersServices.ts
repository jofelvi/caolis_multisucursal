import { Customer } from '@/modelTypes/customer';
import { customerService } from '@/services/firebase/genericServices';

export const searchCustomers = async (
  queryText: string,
): Promise<Customer[]> => {
  const customers = await customerService.getAll();
  const q = queryText.toLowerCase().trim();
  // Normalizar si parece número de acción: "590" -> "00590"
  const paddedQ = /^\d{1,5}$/.test(q) ? q.padStart(5, '0') : null;
  return customers.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.phone?.includes(q) ||
      c.identificationId?.includes(q) ||
      (c.memberAction && (c.memberAction.includes(q) || (paddedQ && c.memberAction === paddedQ))),
  );
};

/**
 * Busca un cliente por su número de acción de socio (memberAction).
 * Acepta con o sin padding: "590" o "00590".
 */
export const findCustomerByMemberAction = async (
  action: string,
): Promise<Customer | null> => {
  const paddedAction = action.padStart(5, '0');
  const customers = await customerService.getAll();
  return customers.find((c) => c.memberAction === paddedAction) ?? null;
};
