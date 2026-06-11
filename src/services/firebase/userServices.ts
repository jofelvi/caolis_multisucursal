/**
 * User Services using REST API
 */

import { queryDocuments } from './firestoreRest';
import { User } from '@/modelTypes/user';

export const getUserByEmail = async (email: string): Promise<User | null> => {
  const users = await queryDocuments<User>(
    'users',
    'email',
    'EQUAL',
    email
  );
  return users.length > 0 ? users[0] : null;
};
