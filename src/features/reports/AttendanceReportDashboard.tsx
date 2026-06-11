'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Employee } from '@/modelTypes/employee';
import { AttendanceSummary, DailyAttendance } from '@/modelTypes/attendance';
import { useActiveEmployees } from '@/hooks/useEmployees';
import { attendanceReportService } from '@/services/attendanceService';
import {
  AlertCircleIcon,
  BarChart3Icon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  DownloadIcon,
  TrendingUpIcon,
  UsersIcon,
  XCircleIcon,
} from 'lucide-react';
import { AttendanceStatusEnum } from '@/shared';
import type { ColumnDef } from '@tanstack/react-table';
import Table from '@/components/shared/Table';

export default function AttendanceReportDashboard() {
  const { data: employeesData = [] } = useActiveEmployees();
  const [attendanceSummaries, setAttendanceSummaries] = useState<
    AttendanceSummary[]
  >([]);
  const [dailyCalendar, setDailyCalendar] = useState<DailyAttendance[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedEmployee, setSelectedEmployee] = useState<string>('all');
  const [selectedDepartment, setSelectedDepartment] = useState<string>('all');

  useEffect(() => {
    if (employeesData.length > 0) {
      generateReports();
    }
  }, [
    employeesData,
    selectedMonth,
    selectedYear,
    selectedEmployee,
    selectedDepartment,
  ]);

  const generateReports = async () => {
    setLoading(true);
    setError(null);

    try {
      const filteredEmployees = getFilteredEmployees();

      // Generate attendance summaries
      const summaries: AttendanceSummary[] = [];
      for (const employee of filteredEmployees) {
        const summary =
          await attendanceReportService.generateEmployeeAttendanceSummary(
            employee.id,
            selectedMonth,
            selectedYear,
          );
        if (summary) {
          summaries.push(summary);
        }
      }

      setAttendanceSummaries(summaries);

      // Generate daily calendar if single employee selected
      if (selectedEmployee !== 'all') {
        const calendar =
          await attendanceReportService.getDailyAttendanceCalendar(
            selectedEmployee,
            selectedMonth,
            selectedYear,
          );
        setDailyCalendar(calendar);
      } else {
        setDailyCalendar([]);
      }
    } catch (err) {
      console.error('Error generating reports:', err);
      setError('Error al generar reportes');
    } finally {
      setLoading(false);
    }
  };

  const getFilteredEmployees = () => {
    let filtered = employeesData;

    if (selectedEmployee !== 'all') {
      filtered = filtered.filter((emp) => emp.id === selectedEmployee);
    }

    if (selectedDepartment !== 'all') {
      filtered = filtered.filter(
        (emp) => emp.department === selectedDepartment,
      );
    }

    return filtered;
  };

  const getDepartments = () => {
    return [...new Set(employeesData.map((emp) => emp.department))].filter(Boolean);
  };

  const getOverallStats = () => {
    if (attendanceSummaries.length === 0) {
      return {
        totalEmployees: 0,
        averageAttendanceRate: 0,
        totalPresentDays: 0,
        totalAbsentDays: 0,
        totalOvertimeHours: 0,
      };
    }

    const totalEmployees = attendanceSummaries.length;
    const averageAttendanceRate =
      attendanceSummaries.reduce((sum, s) => sum + s.attendanceRate, 0) /
      totalEmployees;
    const totalPresentDays = attendanceSummaries.reduce(
      (sum, s) => sum + s.presentDays,
      0,
    );
    const totalAbsentDays = attendanceSummaries.reduce(
      (sum, s) => sum + s.absentDays,
      0,
    );
    const totalOvertimeHours = attendanceSummaries.reduce(
      (sum, s) => sum + s.overtimeHours,
      0,
    );

    return {
      totalEmployees,
      averageAttendanceRate,
      totalPresentDays,
      totalAbsentDays,
      totalOvertimeHours,
    };
  };

  const getAttendanceRateColor = (rate: number) => {
    if (rate >= 95) return 'text-ok';
    if (rate >= 85) return 'text-accent';
    return 'text-danger';
  };

  const getAttendanceRateBadge = (rate: number) => {
    if (rate >= 95) return 'bg-ok/10 text-ok';
    if (rate >= 85) return 'bg-accent/10 text-accent';
    return 'bg-danger/10 text-danger';
  };

  const getStatusIcon = (status: AttendanceStatusEnum) => {
    switch (status) {
      case AttendanceStatusEnum.PRESENT:
        return <CheckCircleIcon className="h-4 w-4 text-ok" />;
      case AttendanceStatusEnum.ABSENT:
        return <XCircleIcon className="h-4 w-4 text-danger" />;
      case AttendanceStatusEnum.LATE:
        return <AlertCircleIcon className="h-4 w-4 text-accent" />;
      case AttendanceStatusEnum.HOLIDAY:
        return <CalendarIcon className="h-4 w-4 text-brand" />;
      default:
        return <ClockIcon className="h-4 w-4 text-dim" />;
    }
  };

  const formatPercentage = (value: number) => `${value.toFixed(1)}%`;

  const overallStats = getOverallStats();

  const columns: ColumnDef<AttendanceSummary>[] = [
    {
      accessorKey: 'employeeName',
      header: 'Empleado',
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-content">{row.original.employeeName}</p>
          <p className="text-xs text-dim mt-0.5">{row.original.position}</p>
        </div>
      ),
    },
    {
      accessorKey: 'department',
      header: 'Departamento',
      cell: ({ row }) => <Badge variant="outline">{row.original.department}</Badge>,
    },
    {
      accessorKey: 'presentDays',
      header: 'Días Trabajados',
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <span className="font-medium text-ok block w-5 md:w-auto text-right">{row.original.presentDays}</span>
          <span className="text-dim">/ {row.original.workingDays}</span>
        </div>
      ),
    },
    {
      accessorKey: 'absentDays',
      header: 'Faltas',
      cell: ({ row }) => (
        <div>
          <span className="font-medium text-danger">{row.original.absentDays}</span>
        </div>
      ),
    },
    {
      accessorKey: 'lateDays',
      header: 'Tardanzas',
      cell: ({ row }) => (
        <div>
          <span className="font-medium text-accent">{row.original.lateDays}</span>
        </div>
      ),
    },
    {
      accessorKey: 'totalHours',
      header: 'Horas Totales',
      cell: ({ row }) => (
        <div className="font-medium">
          {row.original.totalHours.toFixed(1)}h
        </div>
      ),
    },
    {
      accessorKey: 'overtimeHours',
      header: 'Horas Extra',
      cell: ({ row }) => (
        <div className="font-medium text-brand">
          {row.original.overtimeHours.toFixed(1)}h
        </div>
      ),
    },
    {
      accessorKey: 'attendanceRate',
      header: '% Asistencia',
      cell: ({ row }) => (
        <div>
          <Badge className={getAttendanceRateBadge(row.original.attendanceRate)}>
             {formatPercentage(row.original.attendanceRate)}
          </Badge>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">Reportes de Asistencia</h1>
          <p className="text-dim">
            Análisis detallado de asistencia de empleados
          </p>
        </div>
        <Button className="flex items-center gap-2">
          <DownloadIcon className="h-4 w-4" />
          Exportar Reporte
        </Button>
      </div>

      {error && (
        <div className="bg-danger/10 border border-danger rounded-md p-4">
          <p className="text-danger">{error}</p>
        </div>
      )}

      {/* Filters */}
      <Card className="bg-surface border-line shadow-sm mb-6">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg">Filtros de Búsqueda</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <Label htmlFor="month">Mes</Label>
              <Select
                value={selectedMonth.toString()}
                onValueChange={(value) => setSelectedMonth(parseInt(value))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 12 }, (_, i) => (
                    <SelectItem key={i + 1} value={(i + 1).toString()}>
                      {new Date(0, i).toLocaleDateString('es-ES', {
                        month: 'long',
                      })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="year">Año</Label>
              <Input
                type="number"
                value={selectedYear}
                onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                min="2020"
                max="2030"
              />
            </div>

            <div>
              <Label htmlFor="employee">Empleado</Label>
              <Select
                value={selectedEmployee}
                onValueChange={setSelectedEmployee}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los empleados</SelectItem>
                  {employeesData.map((employee) => (
                    <SelectItem key={employee.id} value={employee.id}>
                      {employee.firstName} {employee.lastName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="department">Departamento</Label>
              <Select
                value={selectedDepartment}
                onValueChange={setSelectedDepartment}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los departamentos</SelectItem>
                  {getDepartments().map((dept) => (
                    <SelectItem key={dept} value={dept}>
                      {dept}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand"></div>
        </div>
      ) : (
        <>
          {/* Overall Statistics */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <Card className="bg-surface border-line shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="p-6">
                <div className="flex items-center">
                  <div className="w-10 h-10 rounded-full bg-brand/10 flex items-center justify-center">
                    <UsersIcon className="h-5 w-5 text-brand" />
                  </div>
                  <div className="ml-4">
                    <p className="text-sm font-medium text-dim">
                      Empleados
                    </p>
                    <p className="text-2xl font-bold text-brand">
                      {overallStats.totalEmployees}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-surface border-line shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="p-6">
                <div className="flex items-center">
                  <div className="w-10 h-10 rounded-full bg-ok/10 flex items-center justify-center">
                    <TrendingUpIcon className="h-5 w-5 text-ok" />
                  </div>
                  <div className="ml-4">
                    <p className="text-sm font-medium text-dim">
                      Asistencia Promedio
                    </p>
                    <p
                      className={`text-2xl font-bold ${getAttendanceRateColor(overallStats.averageAttendanceRate)}`}
                    >
                      {formatPercentage(overallStats.averageAttendanceRate)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-surface border-line shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="p-6">
                <div className="flex items-center">
                  <div className="w-10 h-10 rounded-full bg-ok/10 flex items-center justify-center">
                    <CheckCircleIcon className="h-5 w-5 text-ok" />
                  </div>
                  <div className="ml-4">
                    <p className="text-sm font-medium text-dim">
                      Días Presente
                    </p>
                    <p className="text-2xl font-bold text-ok">
                      {overallStats.totalPresentDays}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-surface border-line shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="p-6">
                <div className="flex items-center">
                  <div className="w-10 h-10 rounded-full bg-danger/10 flex items-center justify-center">
                    <XCircleIcon className="h-5 w-5 text-danger" />
                  </div>
                  <div className="ml-4">
                    <p className="text-sm font-medium text-dim">
                      Días Ausente
                    </p>
                    <p className="text-2xl font-bold text-danger">
                      {overallStats.totalAbsentDays}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-surface border-line shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="p-6">
                <div className="flex items-center">
                  <div className="w-10 h-10 rounded-full bg-brand/10 flex items-center justify-center">
                    <ClockIcon className="h-5 w-5 text-brand" />
                  </div>
                  <div className="ml-4">
                    <p className="text-sm font-medium text-dim">
                      Horas Extra
                    </p>
                    <p className="text-2xl font-bold text-brand">
                      {overallStats.totalOvertimeHours.toFixed(1)}h
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Tabs defaultValue="summary" className="space-y-4">
            <TabsList className="bg-elevated border border-line p-1 pb-1 flex max-w-md rounded-xl">
              <TabsTrigger value="summary" className="flex-1 rounded-lg text-dim hover:text-content data-[state=active]:bg-surface data-[state=active]:text-brand data-[state=active]:shadow-sm transition-colors">Resumen</TabsTrigger>
              {selectedEmployee !== 'all' && (
                <TabsTrigger value="calendar" className="flex-1 rounded-lg text-dim hover:text-content data-[state=active]:bg-surface data-[state=active]:text-brand data-[state=active]:shadow-sm transition-colors">Calendario</TabsTrigger>
              )}
              <TabsTrigger value="analytics" className="flex-1 rounded-lg text-dim hover:text-content data-[state=active]:bg-surface data-[state=active]:text-brand data-[state=active]:shadow-sm transition-colors">Análisis</TabsTrigger>
            </TabsList>

            <TabsContent value="summary">
              <Card className="bg-surface border-line shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3Icon className="h-5 w-5" />
                    Resumen de Asistencia por Empleado
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {attendanceSummaries.length === 0 ? (
                    <div className="text-center py-8 text-dim">
                      <UsersIcon className="h-12 w-12 mx-auto mb-4 text-dim" />
                      <p>
                        No hay datos de asistencia para el período seleccionado
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Desktop Table View */}
                      <div className="hidden md:block">
                        <Table data={attendanceSummaries} columns={columns} />
                      </div>

                      {/* Mobile Cards View */}
                      <div className="grid grid-cols-1 gap-4 md:hidden">
                        {attendanceSummaries.map((summary) => (
                          <div key={summary.employeeId} className="bg-elevated border border-line rounded-xl p-4 shadow-sm relative">
                            <div className="flex justify-between items-start mb-4">
                              <div>
                                <p className="font-bold text-content text-base leading-tight">{summary.employeeName}</p>
                                <p className="text-[11px] text-dim mb-2 uppercase tracking-wide">{summary.position} • {summary.department}</p>
                              </div>
                              <Badge className={getAttendanceRateBadge(summary.attendanceRate)}>
                                {formatPercentage(summary.attendanceRate)}
                              </Badge>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm mt-1 border-t border-line/50 pt-3">
                              <div className="flex flex-col">
                                <span className="text-dim text-[11px] uppercase mb-1">Días Trabajados</span>
                                <div>
                                  <span className="font-medium text-ok">{summary.presentDays}</span>
                                  <span className="text-dim text-xs"> / {summary.workingDays}</span>
                                </div>
                              </div>
                              <div className="flex flex-col">
                                <span className="text-dim text-[11px] uppercase mb-1">Faltas / Tarde</span>
                                <div>
                                  <span className="font-bold text-danger">{summary.absentDays}</span>
                                  <span className="text-dim text-xs mx-1">/</span>
                                  <span className="font-medium text-accent">{summary.lateDays}</span>
                                </div>
                              </div>
                              <div className="flex flex-col bg-surface p-2 rounded-lg border border-line">
                                <span className="text-dim text-[11px] uppercase mb-1">Horas Totales</span>
                                <span className="font-medium text-content">{summary.totalHours.toFixed(1)}h</span>
                              </div>
                              <div className="flex flex-col bg-brand/5 p-2 rounded-lg border border-brand/20">
                                <span className="text-dim text-[11px] uppercase mb-1">Horas Extra</span>
                                <span className="font-medium text-brand">{summary.overtimeHours.toFixed(1)}h</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {selectedEmployee !== 'all' && (
              <TabsContent value="calendar">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <CalendarIcon className="h-5 w-5" />
                      Calendario de Asistencia Diaria
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {dailyCalendar.length === 0 ? (
                      <div className="text-center py-8 text-dim">
                        <CalendarIcon className="h-12 w-12 mx-auto mb-4 text-dim" />
                        <p>
                          No hay datos de calendario para el período
                          seleccionado
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-7 gap-2">
                        {/* Header */}
                        {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(
                          (day) => (
                            <div
                              key={day}
                              className="p-2 text-center font-medium text-dim text-sm"
                            >
                              {day}
                            </div>
                          ),
                        )}

                        {/* Calendar days */}
                        {dailyCalendar.map((day, index) => (
                          <div
                            key={index}
                            className={`
                              p-2 text-center text-sm border rounded-lg h-16 flex flex-col justify-center
                              ${day.isWorkingDay ? 'bg-surface' : 'bg-elevated'}
                              ${day.status === AttendanceStatusEnum.PRESENT ? 'border-ok bg-ok/10' : ''}
                              ${day.status === AttendanceStatusEnum.ABSENT ? 'border-danger bg-danger/10' : ''}
                              ${day.status === AttendanceStatusEnum.LATE ? 'border-accent bg-accent/10' : ''}
                              ${day.status === AttendanceStatusEnum.HOLIDAY ? 'border-brand bg-elevated' : ''}
                            `}
                          >
                            <div className="flex items-center justify-center gap-1">
                              <span className="font-medium">
                                {day.date.getDate()}
                              </span>
                              {getStatusIcon(day.status)}
                            </div>
                            {day.attendance && (
                              <div className="text-xs text-dim">
                                {day.attendance.totalHours.toFixed(1)}h
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            )}

            <TabsContent value="analytics">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Análisis de Tendencias</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex justify-between items-center">
                        <span className="text-sm">
                          Empleados con asistencia perfecta (95%+):
                        </span>
                        <Badge className="bg-ok/10 text-ok">
                          {
                            attendanceSummaries.filter(
                              (s) => s.attendanceRate >= 95,
                            ).length
                          }
                        </Badge>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm">
                          Empleados con asistencia regular (85-94%):
                        </span>
                        <Badge className="bg-accent/10 text-accent">
                          {
                            attendanceSummaries.filter(
                              (s) =>
                                s.attendanceRate >= 85 && s.attendanceRate < 95,
                            ).length
                          }
                        </Badge>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm">
                          Empleados con baja asistencia (&lt;85%):
                        </span>
                        <Badge className="bg-danger/10 text-danger">
                          {
                            attendanceSummaries.filter(
                              (s) => s.attendanceRate < 85,
                            ).length
                          }
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Estadísticas Adicionales</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex justify-between items-center">
                        <span className="text-sm">
                          Total días de vacaciones:
                        </span>
                        <span className="font-medium">
                          {attendanceSummaries.reduce(
                            (sum, s) => sum + s.vacationDays,
                            0,
                          )}{' '}
                          días
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm">
                          Total días de permiso médico:
                        </span>
                        <span className="font-medium">
                          {attendanceSummaries.reduce(
                            (sum, s) => sum + s.sickLeaveDays,
                            0,
                          )}{' '}
                          días
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm">
                          Promedio horas por empleado:
                        </span>
                        <span className="font-medium">
                          {attendanceSummaries.length > 0
                            ? (
                                attendanceSummaries.reduce(
                                  (sum, s) => sum + s.totalHours,
                                  0,
                                ) / attendanceSummaries.length
                              ).toFixed(1)
                            : '0'}
                          h
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
