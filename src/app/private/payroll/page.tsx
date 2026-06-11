'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/shared/ui/button/Button';
import { Badge } from '@/shared/ui/badge/badge';
import { Payroll } from '@/modelTypes/payroll';
import { Employee } from '@/modelTypes/employee';
import { PayrollStatusEnum } from '@/shared';
import { usePayroll, useEmployees } from '@/hooks';
import WeeklyPayrollTable from '@/features/payroll/WeeklyPayrollTable';
import {
  Banknote,
  DollarSign,
  Users,
  Clock,
  Download,
  Eye,
  Plus,
  Search,
  User,
  CalendarDaysIcon,
  ListIcon,
} from 'lucide-react';
import SelectCustom from '@/components/shared/selectCustom/SelectCustom';

export default function PayrollPage() {
  const router = useRouter();
  const { data: payrolls = [], isLoading: payrollLoading } = usePayroll();
  const { data: employees = [], isLoading: employeesLoading } = useEmployees();
  const isLoading = payrollLoading || employeesLoading;

  // Tab switcher
  const [activeTab, setActiveTab] = useState<'weekly' | 'history'>('weekly');

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<string>(
    new Date().getFullYear().toString(),
  );
  const [selectedDepartment, setSelectedDepartment] = useState<string>('all');

  // Map O(1) para evitar find() por cada payroll en el render
  const employeeMap = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );

  const getEmployeeName = (employeeId: string) => {
    const employee = employeeMap.get(employeeId);
    return employee
      ? `${employee.firstName} ${employee.lastName}`
      : 'Desconocido';
  };

  const getEmployeeDepartment = (employeeId: string) => {
    const employee = employeeMap.get(employeeId);
    return employee?.department || 'Sin departamento';
  };

  const getStatusBadge = (status: PayrollStatusEnum) => {
    const statusConfig = {
      [PayrollStatusEnum.DRAFT]: {
        color: 'bg-elevated text-content',
        label: 'Borrador',
      },
      [PayrollStatusEnum.APPROVED]: {
        color: 'bg-brand/15 text-brand',
        label: 'Aprobado',
      },
      [PayrollStatusEnum.PAID]: {
        color: 'bg-ok/15 text-ok',
        label: 'Pagado',
      },
      [PayrollStatusEnum.CANCELLED]: {
        color: 'bg-danger/15 text-danger',
        label: 'Cancelado',
      },
    };

    const config =
      statusConfig[status] || statusConfig[PayrollStatusEnum.DRAFT];

    return <Badge className={`${config.color} border-0`}>{config.label}</Badge>;
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('es-VE', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  const formatMonthYear = (month: number, year: number) => {
    const monthName = new Date(year, month - 1).toLocaleDateString('es-ES', {
      month: 'long',
    });
    return `${monthName} ${year}`;
  };

  // Filter logic (usa employeeMap O(1) en vez de find O(n))
  const filteredPayrolls = payrolls.filter((payroll) => {
    const employee = employeeMap.get(payroll.employeeId);
    const employeeName = employee
      ? `${employee.firstName} ${employee.lastName}`.toLowerCase()
      : '';
    const department = employee?.department || '';

    const matchesSearch =
      searchTerm === '' || employeeName.includes(searchTerm.toLowerCase());
    const matchesStatus =
      selectedStatus === 'all' || payroll.status === selectedStatus;
    const matchesMonth =
      selectedMonth === 'all' ||
      payroll.period.month.toString() === selectedMonth;
    const matchesYear =
      selectedYear === 'all' || payroll.period.year.toString() === selectedYear;
    const matchesDepartment =
      selectedDepartment === 'all' || department === selectedDepartment;

    return (
      matchesSearch &&
      matchesStatus &&
      matchesMonth &&
      matchesYear &&
      matchesDepartment
    );
  });

  // Summary calculations
  const totalGrossPay = filteredPayrolls.reduce(
    (sum, p) => sum + p.grossPay,
    0,
  );
  const totalNetPay = filteredPayrolls.reduce((sum, p) => sum + p.netPay, 0);
  const totalOvertimeHours = filteredPayrolls.reduce(
    (sum, p) => sum + p.overtimeHours,
    0,
  );

  // Get unique departments
  const departments = [...new Set(employees.map((e) => e.department))].filter(
    Boolean,
  );

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated flex justify-center items-center">
        <div className="flex items-center gap-3">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
          <span className="text-dim">Cargando nóminas...</span>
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
              <Banknote className="w-5 h-5 text-brand" />
            </div>
            <div>
              <h1 className="text-lg font-bold">Nóminas</h1>
              <p className="text-xs text-dim">{filteredPayrolls.length} total</p>
            </div>
          </div>
          <Button
            onClick={() => router.push('/private/payroll/new')}
            startIcon={<Plus className="h-4 w-4" />}
          >
            Nueva Nómina
          </Button>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center bg-elevated rounded-xl p-1 gap-1 mb-4">
          <button
            onClick={() => setActiveTab('weekly')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              activeTab === 'weekly'
                ? 'bg-surface text-content shadow-sm'
                : 'text-dim hover:text-content'
            }`}
          >
            <CalendarDaysIcon className="h-4 w-4" />
            Semanal
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              activeTab === 'history'
                ? 'bg-surface text-content shadow-sm'
                : 'text-dim hover:text-content'
            }`}
          >
            <ListIcon className="h-4 w-4" />
            Historial
          </button>
        </div>

        {/* Contenido condicional por tab */}
        {activeTab === 'weekly' ? (
          <WeeklyPayrollTable />
        ) : (
          <>
            {/* Stats Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
          {/* Bruto Total */}
          <div className="bg-surface/90 backdrop-blur-sm rounded-xl p-3.5 shadow-sm border border-line/50">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-dim">Bruto Total</p>
                <p className="text-xl font-bold text-ok mt-1">
                  {formatCurrency(totalGrossPay)}
                </p>
              </div>
              <div className="w-7 h-7 bg-ok/20 rounded-lg flex items-center justify-center flex-shrink-0">
                <DollarSign className="w-4 h-4 text-ok" />
              </div>
            </div>
          </div>

          {/* Neto Total */}
          <div className="bg-surface/90 backdrop-blur-sm rounded-xl p-3.5 shadow-sm border border-line/50">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-dim">Neto Total</p>
                <p className="text-xl font-bold text-brand mt-1">
                  {formatCurrency(totalNetPay)}
                </p>
              </div>
              <div className="w-7 h-7 bg-brand/20 rounded-lg flex items-center justify-center flex-shrink-0">
                <DollarSign className="w-4 h-4 text-brand" />
              </div>
            </div>
          </div>

          {/* Empleados */}
          <div className="bg-surface/90 backdrop-blur-sm rounded-xl p-3.5 shadow-sm border border-line/50">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-dim">Empleados</p>
                <p className="text-xl font-bold text-accent mt-1">
                  {filteredPayrolls.length}
                </p>
              </div>
              <div className="w-7 h-7 bg-accent/20 rounded-lg flex items-center justify-center flex-shrink-0">
                <Users className="w-4 h-4 text-accent" />
              </div>
            </div>
          </div>

          {/* Horas Extra */}
          <div className="bg-surface/90 backdrop-blur-sm rounded-xl p-3.5 shadow-sm border border-line/50">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-dim">Horas Extra</p>
                <p className="text-xl font-bold text-accent mt-1">
                  {totalOvertimeHours.toFixed(1)}h
                </p>
              </div>
              <div className="w-7 h-7 bg-accent/20 rounded-lg flex items-center justify-center flex-shrink-0">
                <Clock className="w-4 h-4 text-accent" />
              </div>
            </div>
          </div>
        </div>

        {/* Filters Card */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-3.5 mb-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            {/* Search */}
            <div>
              <label className="block text-xs font-medium text-dim mb-1.5">
                Buscar
              </label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-dim" />
                <input
                  type="text"
                  placeholder="Nombre..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 border border-line rounded-lg text-xs bg-surface focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
                />
              </div>
            </div>

            {/* Status */}
            <div>
              <label className="block text-xs font-medium text-dim mb-1.5">
                Estado
              </label>
              <SelectCustom
                value={selectedStatus}
                onChange={setSelectedStatus}
                options={[
                  { value: 'all', label: 'Todos' },
                  {
                    value: PayrollStatusEnum.DRAFT,
                    label: 'Borrador',
                  },
                  {
                    value: PayrollStatusEnum.APPROVED,
                    label: 'Aprobado',
                  },
                  { value: PayrollStatusEnum.PAID, label: 'Pagado' },
                  {
                    value: PayrollStatusEnum.CANCELLED,
                    label: 'Cancelado',
                  },
                ]}
              />
            </div>

            {/* Month */}
            <div>
              <label className="block text-xs font-medium text-dim mb-1.5">
                Mes
              </label>
              <SelectCustom
                value={selectedMonth}
                onChange={setSelectedMonth}
                options={[
                  { value: 'all', label: 'Todos' },
                  ...Array.from({ length: 12 }, (_, i) => ({
                    value: (i + 1).toString(),
                    label: new Date(0, i).toLocaleDateString('es-ES', {
                      month: 'long',
                    }),
                  })),
                ]}
              />
            </div>

            {/* Year */}
            <div>
              <label className="block text-xs font-medium text-dim mb-1.5">
                Año
              </label>
              <SelectCustom
                value={selectedYear}
                onChange={setSelectedYear}
                options={[
                  { value: 'all', label: 'Todos' },
                  ...Array.from({ length: 5 }, (_, i) => {
                    const year = new Date().getFullYear() - i;
                    return {
                      value: year.toString(),
                      label: year.toString(),
                    };
                  }),
                ]}
              />
            </div>

            {/* Department */}
            <div>
              <label className="block text-xs font-medium text-dim mb-1.5">
                Departamento
              </label>
              <SelectCustom
                value={selectedDepartment}
                onChange={setSelectedDepartment}
                options={[
                  { value: 'all', label: 'Todos' },
                  ...departments.map((dept) => ({
                    value: dept,
                    label: dept,
                  })),
                ]}
              />
            </div>

            {/* Clear Filters */}
            <div className="flex items-end">
              <Button
                variant="outline"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedStatus('all');
                  setSelectedMonth('all');
                  setSelectedYear(new Date().getFullYear().toString());
                  setSelectedDepartment('all');
                }}
                className="w-full text-xs"
              >
                Limpiar
              </Button>
            </div>
          </div>
        </div>

        {/* Payroll Table */}
        {filteredPayrolls.length === 0 ? (
          <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-8 text-center">
            <Banknote className="h-12 w-12 text-dim mx-auto mb-3 opacity-50" />
            <p className="text-dim text-sm">
              No hay nóminas que coincidan con los filtros
            </p>
          </div>
        ) : (
          <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm overflow-hidden">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-elevated border-b border-line">
                  <tr>
                    <th className="text-left py-3 px-3.5 font-semibold text-dim">
                      Empleado
                    </th>
                    <th className="text-left py-3 px-3.5 font-semibold text-dim">
                      Departamento
                    </th>
                    <th className="text-left py-3 px-3.5 font-semibold text-dim">
                      Período
                    </th>
                    <th className="text-left py-3 px-3.5 font-semibold text-dim">
                      Horas
                    </th>
                    <th className="text-left py-3 px-3.5 font-semibold text-dim">
                      Salario Bruto
                    </th>
                    <th className="text-left py-3 px-3.5 font-semibold text-dim">
                      Salario Neto
                    </th>
                    <th className="text-left py-3 px-3.5 font-semibold text-dim">
                      Estado
                    </th>
                    <th className="text-left py-3 px-3.5 font-semibold text-dim">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredPayrolls.map((payroll) => (
                    <tr key={payroll.id} className="hover:bg-elevated transition-colors">
                      <td className="py-3 px-3.5">
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              router.push(
                                `/private/employees/${payroll.employeeId}`,
                              )
                            }
                            className="p-1 h-6 w-6"
                          >
                            <User className="h-3 w-3" />
                          </Button>
                          <div>
                            <p className="font-medium">
                              {getEmployeeName(payroll.employeeId)}
                            </p>
                            <p className="text-xs text-dim">
                              ID: {payroll.employeeId.slice(0, 8)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3.5">
                        <Badge variant="outline">
                          {getEmployeeDepartment(payroll.employeeId)}
                        </Badge>
                      </td>
                      <td className="py-3 px-3.5">
                        {formatMonthYear(
                          payroll.period.month,
                          payroll.period.year,
                        )}
                      </td>
                      <td className="py-3 px-3.5">
                        <div>
                          <p>{payroll.hoursWorked.toFixed(1)}h</p>
                          {payroll.overtimeHours > 0 && (
                            <p className="text-xs text-accent">
                              +{payroll.overtimeHours.toFixed(1)}h extra
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 font-medium">
                        {formatCurrency(payroll.grossPay)}
                      </td>
                      <td className="py-3 px-3.5 font-medium text-ok">
                        {formatCurrency(payroll.netPay)}
                      </td>
                      <td className="py-3 px-3.5">
                        {getStatusBadge(payroll.status)}
                      </td>
                      <td className="py-3 px-3.5">
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              router.push(`/private/payroll/${payroll.id}`)
                            }
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}
