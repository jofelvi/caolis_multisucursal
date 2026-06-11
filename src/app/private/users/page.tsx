'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from '@/shared/ui/AppLink/AppLink';
import { Shield, UserPlus, Search, Eye, Edit, Loader2 } from 'lucide-react';
import { Badge } from '@/shared/ui/badge/badge';
import { Button } from '@/shared/ui/button/Button';
import { Switch } from '@/components/ui/switch';
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '@/shared/ui/tabs/tabs';
import { useToast } from '@/components/hooks/useToast';
import { useUserStore } from '@/shared/store/useUserStore';
import { PRIVATE_ROUTES } from '@/shared/constantsRoutes/routes';
import { UserRoleEnum } from '@/shared/types/enumShared';
import { User } from '@/modelTypes/user';
import { Customer } from '@/modelTypes/customer';
import { useUsers, useUpdateUser } from '@/hooks/useUsers';
import { useCustomers, useUpdateCustomer } from '@/hooks/useCustomers';
import { ROLE_LABELS, ROLE_BADGE_VARIANTS, STAFF_ROLES } from '@/features/users/userConstants';

export default function UsersPage() {
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  const toast = useToast();
  const currentUser = useUserStore((state) => state.user);

  const { data: usersData = [], isLoading: usersLoading } = useUsers();
  const { data: customersData = [], isLoading: customersLoading } = useCustomers();
  const updateUser = useUpdateUser();
  const updateCustomer = useUpdateCustomer();

  const loading = usersLoading || customersLoading;

  const filteredStaff = useMemo(() => {
    let result = usersData;

    if (roleFilter !== 'all') {
      result = result.filter((u) => u.role === roleFilter);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (u) =>
          u.name.toLowerCase().includes(query) ||
          u.email.toLowerCase().includes(query),
      );
    }

    return result;
  }, [usersData, roleFilter, searchQuery]);

  const filteredCustomers = useMemo(() => {
    if (!searchQuery.trim()) return customersData;

    const query = searchQuery.toLowerCase();
    return customersData.filter(
      (c) =>
        c.name.toLowerCase().includes(query) ||
        (c.email && c.email.toLowerCase().includes(query)) ||
        (c.phone && c.phone.toLowerCase().includes(query)),
    );
  }, [customersData, searchQuery]);

  // Count by role
  const roleCountsForSubtitle = useMemo(() => {
    const counts: Record<string, number> = {};
    STAFF_ROLES.forEach((role) => {
      counts[role] = usersData.filter((u) => u.role === role).length;
    });
    return counts;
  }, [usersData]);

  const roleCountsText = STAFF_ROLES
    .filter((role) => roleCountsForSubtitle[role] > 0)
    .map((role) => `${roleCountsForSubtitle[role]} ${ROLE_LABELS[role]}`)
    .join(', ');

  const handleRoleChange = async (userId: string, newRole: UserRoleEnum) => {
    setUpdatingId(userId);
    try {
      await updateUser.mutateAsync({ id: userId, data: { role: newRole } });
      toast.success({
        description: `Rol actualizado a ${ROLE_LABELS[newRole]}`,
      });
    } catch {
      toast.error({ description: 'Error al actualizar el rol' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleStaffToggleActive = async (userId: string, isActive: boolean) => {
    setUpdatingId(userId);
    try {
      await updateUser.mutateAsync({ id: userId, data: { isActive } });
      toast.success({
        description: `Usuario ${isActive ? 'activado' : 'desactivado'} correctamente`,
      });
    } catch {
      toast.error({ description: 'Error al cambiar el estado del usuario' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCustomerToggleActive = async (
    customerId: string,
    isActive: boolean,
  ) => {
    setUpdatingId(customerId);
    try {
      await updateCustomer.mutateAsync({ id: customerId, data: { isActive } });
      toast.success({
        description: `Cliente ${isActive ? 'activado' : 'desactivado'} correctamente`,
      });
    } catch {
      toast.error({ description: 'Error al cambiar el estado del cliente' });
    } finally {
      setUpdatingId(null);
    }
  };

  const isCurrentUser = (userId: string) => currentUser?.id === userId;

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated flex justify-center items-center">
        <div className="flex items-center gap-3">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
          <span className="text-dim">Cargando usuarios...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated">
      <div className="w-full px-3 sm:px-4 lg:px-6 xl:px-8 py-4">
        {/* Header Card */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-3.5 mb-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-brand/20 rounded-xl flex items-center justify-center">
              <Shield className="w-5 h-5 text-brand" />
            </div>
            <div>
              <h1 className="text-lg font-bold">Usuarios</h1>
              <p className="text-xs text-dim">
                {usersData.length} total • {roleCountsText}
              </p>
            </div>
          </div>
          <Link href={PRIVATE_ROUTES.USERS_NEW}>
            <Button startIcon={<UserPlus className="h-4 w-4" />}>
              Nuevo Usuario
            </Button>
          </Link>
        </div>

        {/* Search & Filter Card */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-3.5 mb-3 space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-dim" />
            <input
              type="text"
              placeholder="Buscar por nombre o email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-line rounded-lg text-sm bg-surface focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
            />
          </div>

          {/* Role Filter Pills */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setRoleFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                roleFilter === 'all'
                  ? 'bg-brand text-white'
                  : 'bg-elevated text-content border border-line hover:bg-surface'
              }`}
            >
              Todos
            </button>
            {STAFF_ROLES.map((role) => (
              <button
                key={role}
                onClick={() => setRoleFilter(role)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  roleFilter === role
                    ? 'bg-brand text-white'
                    : 'bg-elevated text-content border border-line hover:bg-surface'
                }`}
              >
                {ROLE_LABELS[role]}
              </button>
            ))}
          </div>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="staff">
          <TabsList className="mb-4 ml-0">
            <TabsTrigger value="staff">Staff ({filteredStaff.length})</TabsTrigger>
            <TabsTrigger value="customers">
              Clientes ({filteredCustomers.length})
            </TabsTrigger>
          </TabsList>

          {/* Tab Staff */}
          <TabsContent value="staff" className="space-y-3">
            {filteredStaff.length === 0 ? (
              <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-8 text-center">
                <Shield className="h-12 w-12 text-dim mx-auto mb-3 opacity-50" />
                <p className="text-dim text-sm">
                  {searchQuery || roleFilter !== 'all'
                    ? 'No se encontraron usuarios con esos filtros'
                    : 'No hay usuarios registrados'}
                </p>
              </div>
            ) : (
              // Desktop Table
              <div className="hidden md:block bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-elevated border-b border-line">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold text-dim">
                          Nombre
                        </th>
                        <th className="text-left px-4 py-3 font-semibold text-dim">
                          Email
                        </th>
                        <th className="text-left px-4 py-3 font-semibold text-dim">
                          Rol
                        </th>
                        <th className="text-left px-4 py-3 font-semibold text-dim">
                          Estado
                        </th>
                        <th className="text-left px-4 py-3 font-semibold text-dim">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {filteredStaff.map((user) => {
                        const isSelf = isCurrentUser(user.id);
                        const isUpdating = updatingId === user.id;

                        return (
                          <tr
                            key={user.id}
                            className="hover:bg-elevated transition-colors"
                          >
                            <td className="px-4 py-3 font-medium">
                              <div className="flex items-center gap-2">
                                {user.name}
                                {isSelf && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] px-1.5 py-0.5"
                                  >
                                    Tu
                                  </Badge>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-dim">
                              {user.email}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                {isUpdating ? (
                                  <Loader2 className="h-4 w-4 animate-spin text-brand" />
                                ) : null}
                                <select
                                  value={user.role}
                                  disabled={isSelf || isUpdating}
                                  onChange={(e) =>
                                    handleRoleChange(
                                      user.id,
                                      e.target.value as UserRoleEnum,
                                    )
                                  }
                                  className="border border-line rounded-md px-2 py-1 text-sm bg-surface focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {STAFF_ROLES.map((role) => (
                                    <option key={role} value={role}>
                                      {ROLE_LABELS[role]}
                                    </option>
                                  ))}
                                </select>
                                <Badge variant={ROLE_BADGE_VARIANTS[user.role]}>
                                  {ROLE_LABELS[user.role]}
                                </Badge>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <Switch
                                checked={user.isActive ?? true}
                                disabled={isSelf || isUpdating}
                                onCheckedChange={(checked) =>
                                  handleStaffToggleActive(user.id, checked)
                                }
                              />
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <Link href={PRIVATE_ROUTES.USERS_DETAILS(user.id)}>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    startIcon={<Eye className="h-4 w-4" />}
                                  >
                                    Ver
                                  </Button>
                                </Link>
                                <Link href={PRIVATE_ROUTES.USERS_EDIT(user.id)}>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    startIcon={<Edit className="h-4 w-4" />}
                                  >
                                    Editar
                                  </Button>
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </TabsContent>

          {/* Tab Customers */}
          <TabsContent value="customers" className="space-y-3">
            {filteredCustomers.length === 0 ? (
              <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-8 text-center">
                <Shield className="h-12 w-12 text-dim mx-auto mb-3 opacity-50" />
                <p className="text-dim text-sm">
                  {searchQuery
                    ? 'No se encontraron clientes con esa búsqueda'
                    : 'No hay clientes registrados'}
                </p>
              </div>
            ) : (
              // Desktop Table
              <div className="hidden md:block bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-elevated border-b border-line">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold text-dim">
                          Nombre
                        </th>
                        <th className="text-left px-4 py-3 font-semibold text-dim">
                          Email
                        </th>
                        <th className="text-left px-4 py-3 font-semibold text-dim">
                          Teléfono
                        </th>
                        <th className="text-left px-4 py-3 font-semibold text-dim">
                          Estado
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {filteredCustomers.map((customer) => {
                        const isUpdating = updatingId === customer.id;

                        return (
                          <tr
                            key={customer.id}
                            className="hover:bg-elevated transition-colors"
                          >
                            <td className="px-4 py-3 font-medium">
                              {customer.name}
                            </td>
                            <td className="px-4 py-3 text-dim">
                              {customer.email || '-'}
                            </td>
                            <td className="px-4 py-3 text-dim">
                              {customer.phone || '-'}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                {isUpdating ? (
                                  <Loader2 className="h-4 w-4 animate-spin text-brand" />
                                ) : null}
                                <Switch
                                  checked={customer.isActive}
                                  disabled={isUpdating}
                                  onCheckedChange={(checked) =>
                                    handleCustomerToggleActive(customer.id, checked)
                                  }
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
