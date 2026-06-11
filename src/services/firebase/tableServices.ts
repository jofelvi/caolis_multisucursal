/**
 * Table Services using REST API
 */

import { queryDocuments } from './firestoreRest';
import { Table } from '@/modelTypes/table';
import { TableStatusEnum } from '@/shared';

export const getAvailableTables = async (): Promise<Table[]> => {
  return await queryDocuments<Table>(
    'tables',
    'isAvailable',
    'EQUAL',
    true
  );
};

export const getTablesByStatus = async (
  status: TableStatusEnum,
): Promise<Table[]> => {
  return await queryDocuments<Table>(
    'tables',
    'status',
    'EQUAL',
    status
  );
};
