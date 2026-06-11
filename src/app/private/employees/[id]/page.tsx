'use client';
import { useState, ChangeEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useCustomers } from '@/hooks/useCustomers';
import {
  Employee,
  EmployeeDocument,
  EmployeeDocumentType,
} from '@/modelTypes/employee';
import { useEmployee, useUpdateEmployee } from '@/hooks/useEmployees';
import { uploadFile } from '@/services/firebase/uploadImage';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ArrowLeftIcon,
  EditIcon,
  UserIcon,
  MailIcon,
  PhoneIcon,
  MapPinIcon,
  DollarSignIcon,
  ContactIcon,
  CreditCardIcon,
  ClockIcon,
  CalculatorIcon,
  HeartPulseIcon,
  FileTextIcon,
  UploadIcon,
  ExternalLinkIcon,
  TrashIcon,
  XIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  ClipboardIcon,
  BriefcaseIcon,
  DropletIcon,
  LinkIcon,
  UserSearchIcon,
} from 'lucide-react';

const DOCUMENT_TYPE_LABELS: Record<EmployeeDocumentType, string> = {
  cedula: 'Cedula de Identidad',
  rif: 'RIF',
  permiso_alimentos: 'Permiso Manipulacion de Alimentos',
  certificado_medico: 'Certificado Medico',
  carnet_salud: 'Carnet de Salud',
  antecedentes_penales: 'Antecedentes Penales',
  otro: 'Otro',
};

const DOCUMENT_TYPES = Object.keys(DOCUMENT_TYPE_LABELS) as EmployeeDocumentType[];

function CustomerLinkedName({ customerId }: { customerId: string }) {
  const { data: customers = [] } = useCustomers();
  const customer = customers.find((c: { id: string; name: string }) => c.id === customerId);
  return (
    <p className="text-sm font-medium text-ok">
      {customer ? customer.name : customerId}
    </p>
  );
}

function getDocumentStatus(doc: EmployeeDocument): 'vigente' | 'por_vencer' | 'vencido' | 'sin_vencimiento' {
  if (!doc.expiryDate) return 'sin_vencimiento';
  const expiry = new Date(doc.expiryDate);
  const now = new Date();
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  if (expiry < now) return 'vencido';
  if (expiry.getTime() - now.getTime() < thirtyDays) return 'por_vencer';
  return 'vigente';
}

function getStatusBadge(status: ReturnType<typeof getDocumentStatus>) {
  switch (status) {
    case 'vigente':
      return (
        <Badge variant="success" className="text-xs">
          <CheckCircleIcon className="h-3 w-3 mr-1" />Vigente
        </Badge>
      );
    case 'por_vencer':
      return (
        <Badge variant="warning" className="text-xs">
          <AlertTriangleIcon className="h-3 w-3 mr-1" />Por vencer
        </Badge>
      );
    case 'vencido':
      return (
        <Badge variant="destructive" className="text-xs">
          <AlertTriangleIcon className="h-3 w-3 mr-1" />Vencido
        </Badge>
      );
    case 'sin_vencimiento':
      return null;
  }
}

function getInitials(firstName: string, lastName: string): string {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
}

export default function EmployeeDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { id: employeeId } = params;
  const { data: employee = null, isLoading } = useEmployee(employeeId);
  const updateEmployee = useUpdateEmployee();
  const [error, setError] = useState<string | null>(null);

  // Customer linking state
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const { data: customers = [] } = useCustomers();

  // Document upload state
  const [showDocUpload, setShowDocUpload] = useState(false);
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docType, setDocType] = useState<EmployeeDocumentType>('cedula');
  const [docName, setDocName] = useState('');
  const [docExpiry, setDocExpiry] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [docUploading, setDocUploading] = useState(false);

  const handleBack = () => {
    router.push('/private/employees');
  };

  const handleEdit = () => {
    router.push(`/private/employees/${employee?.id}/edit`);
  };

  const formatDate = (date: Date | string) => {
    if (!date) return 'No especificado';
    const d = new Date(date);
    return d.toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  const handleDocFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setDocFile(e.target.files[0]);
      if (!docName) {
        setDocName(e.target.files[0].name.replace(/\.[^/.]+$/, ''));
      }
    }
  };

  const handleUploadDocument = async () => {
    if (!docFile || !employee) return;

    try {
      setDocUploading(true);
      const url = await uploadFile(docFile, 'employees/docs');

      const newDoc: EmployeeDocument = {
        id: crypto.randomUUID(),
        type: docType,
        name: docName || DOCUMENT_TYPE_LABELS[docType],
        url,
        expiryDate: docExpiry || null,
        uploadedAt: new Date().toISOString(),
        notes: docNotes || null,
      };

      const currentDocs = employee.documents ?? [];
      const updatedDocs = [...currentDocs, newDoc];

      await updateEmployee.mutateAsync({
        id: employee.id,
        data: {
          documents: updatedDocs,
          updatedAt: new Date(),
        },
      });

      resetDocForm();
    } catch {
      setError('Error al subir documento');
    } finally {
      setDocUploading(false);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    if (!employee) return;
    if (!window.confirm('¿Seguro que desea eliminar este documento?')) return;

    try {
      const updatedDocs = (employee.documents ?? []).filter((d) => d.id !== docId);
      await updateEmployee.mutateAsync({
        id: employee.id,
        data: {
          documents: updatedDocs,
          updatedAt: new Date(),
        },
      });
    } catch {
      setError('Error al eliminar documento');
    }
  };

  const resetDocForm = () => {
    setShowDocUpload(false);
    setDocFile(null);
    setDocType('cedula');
    setDocName('');
    setDocExpiry('');
    setDocNotes('');
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand"></div>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="text-center py-8">
        <p className="text-danger">{error || 'Empleado no encontrado'}</p>
        <Button onClick={handleBack} className="mt-4">
          <ArrowLeftIcon className="h-4 w-4 mr-2" />
          Volver a Empleados
        </Button>
      </div>
    );
  }

  const documents = employee.documents ?? [];
  const hasMedicalInfo = employee.medicalInfo &&
    (employee.medicalInfo.bloodType || employee.medicalInfo.allergies ||
     employee.medicalInfo.conditions || employee.medicalInfo.notes);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={handleBack}>
            <ArrowLeftIcon className="h-4 w-4 mr-2" />
            Volver
          </Button>
          <h1 className="text-2xl font-bold text-content">Ficha del Empleado</h1>
        </div>
        <Button onClick={handleEdit} className="flex items-center gap-2">
          <EditIcon className="h-4 w-4" />
          Editar
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Columna izquierda */}
        <div className="lg:col-span-2 space-y-6">
          {/* Info Personal */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserIcon className="h-5 w-5 text-brand" />
                Informacion Personal
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-content">
                  {employee.firstName} {employee.lastName}
                </h2>
                <Badge variant={employee.isActive ? 'success' : 'secondary'}>
                  {employee.isActive ? 'Activo' : 'Inactivo'}
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="flex items-center gap-2.5 p-2.5 rounded-lg bg-elevated/50">
                  <MailIcon className="h-4 w-4 text-brand shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-brand/70">Email</p>
                    <p className="text-sm font-medium text-content truncate">{employee.email}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 p-2.5 rounded-lg bg-elevated/50">
                  <PhoneIcon className="h-4 w-4 text-brand shrink-0" />
                  <div>
                    <p className="text-xs text-brand/70">Telefono</p>
                    <p className="text-sm font-medium text-content">{employee.phone}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-elevated/50 md:col-span-2">
                  <MapPinIcon className="h-4 w-4 text-brand mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs text-brand/70">Direccion</p>
                    <p className="text-sm font-medium text-content">{employee.address}</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Info Laboral */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BriefcaseIcon className="h-5 w-5 text-brand" />
                Informacion Laboral
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-2.5 rounded-lg bg-elevated/50">
                  <p className="text-xs text-brand/70">Cargo</p>
                  <p className="text-sm font-medium text-content">{employee.position}</p>
                </div>

                <div className="p-2.5 rounded-lg bg-elevated/50">
                  <p className="text-xs text-brand/70">Departamento</p>
                  <p className="text-sm font-medium text-content">{employee.department}</p>
                </div>

                <div className="p-2.5 rounded-lg bg-elevated/50">
                  <p className="text-xs text-brand/70">Fecha de Contratacion</p>
                  <p className="text-sm font-medium text-content">{formatDate(employee.hireDate)}</p>
                </div>

                <div className="flex items-center gap-2.5 p-2.5 rounded-lg bg-gradient-to-r from-page to-elevated">
                  <DollarSignIcon className="h-4 w-4 text-brand" />
                  <div>
                    <p className="text-xs text-brand/70">Salario</p>
                    <p className="text-sm font-semibold text-content">
                      {formatCurrency(employee.salary)}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Contacto de Emergencia */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ContactIcon className="h-5 w-5 text-brand" />
                Contacto de Emergencia
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-2.5 rounded-lg bg-elevated/50">
                  <p className="text-xs text-brand/70">Nombre</p>
                  <p className="text-sm font-medium text-content">
                    {employee.emergencyContact.name}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-elevated/50">
                  <p className="text-xs text-brand/70">Telefono</p>
                  <p className="text-sm font-medium text-content">
                    {employee.emergencyContact.phone}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-elevated/50">
                  <p className="text-xs text-brand/70">Relacion</p>
                  <p className="text-sm font-medium text-content">
                    {employee.emergencyContact.relationship}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Info Bancaria */}
          {employee.bankAccount && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCardIcon className="h-5 w-5 text-brand" />
                  Informacion Bancaria
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-2.5 rounded-lg bg-elevated/50">
                    <p className="text-xs text-brand/70">Numero de Cuenta</p>
                    <p className="text-sm font-medium text-content">
                      {employee.bankAccount.accountNumber}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-elevated/50">
                    <p className="text-xs text-brand/70">Banco</p>
                    <p className="text-sm font-medium text-content">
                      {employee.bankAccount.bankName}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-elevated/50">
                    <p className="text-xs text-brand/70">Tipo de Cuenta</p>
                    <p className="text-sm font-medium text-content">
                      {employee.bankAccount.accountType}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Observaciones */}
          {employee.observations && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ClipboardIcon className="h-5 w-5 text-brand" />
                  Observaciones
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="p-3 rounded-lg bg-elevated/50">
                  <p className="text-sm text-content whitespace-pre-wrap leading-relaxed">
                    {employee.observations}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Informacion Medica */}
          {hasMedicalInfo && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HeartPulseIcon className="h-5 w-5 text-brand" />
                  Informacion Medica
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {employee.medicalInfo?.bloodType && (
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-danger/10 border border-danger/20">
                      <div className="w-10 h-10 rounded-full bg-danger/15 flex items-center justify-center shrink-0">
                        <DropletIcon className="h-5 w-5 text-danger" />
                      </div>
                      <div>
                        <p className="text-xs text-danger/70">Grupo Sanguineo</p>
                        <p className="text-lg font-bold text-danger">{employee.medicalInfo.bloodType}</p>
                      </div>
                    </div>
                  )}

                  {employee.medicalInfo?.allergies && (
                    <div className="p-2.5 rounded-lg bg-accent/10 border border-accent/20">
                      <p className="text-xs text-accent/70 flex items-center gap-1">
                        <AlertTriangleIcon className="h-3 w-3" />
                        Alergias
                      </p>
                      <p className="text-sm font-medium text-accent mt-0.5">{employee.medicalInfo.allergies}</p>
                    </div>
                  )}

                  {employee.medicalInfo?.conditions && (
                    <div className="p-2.5 rounded-lg bg-elevated/50">
                      <p className="text-xs text-brand/70">Condiciones Cronicas</p>
                      <p className="text-sm font-medium text-content mt-0.5">{employee.medicalInfo.conditions}</p>
                    </div>
                  )}

                  {employee.medicalInfo?.notes && (
                    <div className="p-2.5 rounded-lg bg-elevated/50">
                      <p className="text-xs text-brand/70">Notas Medicas</p>
                      <p className="text-sm font-medium text-content mt-0.5">{employee.medicalInfo.notes}</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Documentos */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <FileTextIcon className="h-5 w-5 text-brand" />
                  Documentos
                </CardTitle>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowDocUpload(!showDocUpload)}
                >
                  <UploadIcon className="h-4 w-4 mr-2" />
                  Subir documento
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Upload form */}
              {showDocUpload && (
                <div className="border border-line bg-gradient-to-r from-page/50 to-elevated/50 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-content flex items-center gap-2">
                      <UploadIcon className="h-4 w-4 text-brand" />
                      Subir nuevo documento
                    </h4>
                    <button
                      type="button"
                      onClick={resetDocForm}
                      className="text-brand/60 hover:text-content transition-colors"
                    >
                      <XIcon className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label>Tipo de documento</Label>
                      <Select
                        value={docType}
                        onValueChange={(val) => setDocType(val as EmployeeDocumentType)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {DOCUMENT_TYPES.map((dt) => (
                            <SelectItem key={dt} value={dt}>
                              {DOCUMENT_TYPE_LABELS[dt]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label>Nombre descriptivo</Label>
                      <Input
                        value={docName}
                        onChange={(e) => setDocName(e.target.value)}
                        placeholder="Ej: Cedula V-12345678"
                      />
                    </div>

                    <div>
                      <Label>Archivo</Label>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        onChange={handleDocFileChange}
                        className="block w-full text-sm text-dim bg-surface/90 backdrop-blur-sm
                          border border-line rounded-xl shadow-sm transition-all duration-200
                          file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0
                          file:text-sm file:font-semibold
                          file:bg-gradient-to-r file:from-page file:to-elevated file:text-dim
                          hover:file:from-surface hover:file:to-elevated
                          focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
                      />
                    </div>

                    <div>
                      <Label>Fecha de vencimiento (opcional)</Label>
                      <Input
                        type="date"
                        value={docExpiry}
                        onChange={(e) => setDocExpiry(e.target.value)}
                      />
                    </div>
                  </div>

                  <div>
                    <Label>Notas (opcional)</Label>
                    <Textarea
                      value={docNotes}
                      onChange={(e) => setDocNotes(e.target.value)}
                      placeholder="Notas adicionales sobre el documento"
                      rows={2}
                    />
                  </div>

                  <div className="flex gap-2">
                    <Button
                      onClick={handleUploadDocument}
                      disabled={!docFile || docUploading}
                      size="sm"
                    >
                      <UploadIcon className="h-4 w-4 mr-2" />
                      {docUploading ? 'Subiendo...' : 'Subir documento'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={resetDocForm}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              )}

              {/* Document list */}
              {documents.length === 0 ? (
                <div className="text-center py-8">
                  <FileTextIcon className="h-10 w-10 text-brand-light mx-auto mb-2" />
                  <p className="text-sm text-brand/60">No hay documentos cargados</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {documents.map((doc) => {
                    const status = getDocumentStatus(doc);
                    return (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-elevated/30 border border-line/50 hover:bg-elevated/60 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-brand/15 flex items-center justify-center shrink-0">
                            <FileTextIcon className="h-4 w-4 text-brand" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-medium text-sm text-content truncate">{doc.name}</p>
                              <Badge variant="outline" className="text-xs shrink-0">
                                {DOCUMENT_TYPE_LABELS[doc.type]}
                              </Badge>
                              {getStatusBadge(status)}
                            </div>
                            <div className="flex items-center gap-3 mt-0.5">
                              {doc.expiryDate && (
                                <p className="text-xs text-brand/60">
                                  Vence: {formatDate(doc.expiryDate)}
                                </p>
                              )}
                              {doc.notes && (
                                <p className="text-xs text-brand/50 truncate">{doc.notes}</p>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0 ml-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => window.open(doc.url, '_blank')}
                            title="Ver/Descargar"
                            className="text-brand hover:text-content hover:bg-elevated"
                          >
                            <ExternalLinkIcon className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteDocument(doc.id)}
                            title="Eliminar"
                            className="text-danger/60 hover:text-danger hover:bg-danger/10"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Columna derecha - sidebar */}
        <div className="space-y-6">
          {/* Perfil con foto */}
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                {employee.photoUrl ? (
                  <img
                    src={employee.photoUrl}
                    alt={`${employee.firstName} ${employee.lastName}`}
                    className="w-28 h-28 rounded-full object-cover mx-auto mb-4 border-4 border-white shadow-lg ring-2 ring-brand/20"
                  />
                ) : (
                  <div className="w-28 h-28 rounded-full bg-brand/15 flex items-center justify-center mx-auto mb-4 border-4 border-white shadow-lg ring-2 ring-brand/20">
                    <span className="text-3xl font-bold text-dim">
                      {getInitials(employee.firstName, employee.lastName)}
                    </span>
                  </div>
                )}
                <h3 className="font-semibold text-lg text-content">
                  {employee.firstName} {employee.lastName}
                </h3>
                <p className="text-dim font-medium">{employee.position}</p>
                <p className="text-sm text-brand/70">{employee.department}</p>
              </div>

              <Separator className="my-4" />

              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-brand/70">Estado</span>
                  <Badge variant={employee.isActive ? 'success' : 'secondary'}>
                    {employee.isActive ? 'Activo' : 'Inactivo'}
                  </Badge>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-sm text-brand/70">Salario</span>
                  <span className="font-semibold text-content">
                    {formatCurrency(employee.salary)}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-sm text-brand/70">Ingreso</span>
                  <span className="text-sm text-content">
                    {formatDate(employee.hireDate)}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-sm text-brand/70">Registro</span>
                  <span className="text-sm text-content">
                    {formatDate(employee.createdAt)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Acciones rapidas */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Acciones Rapidas</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() =>
                  router.push(`/private/employees/${employee.id}/attendance`)
                }
              >
                <ClockIcon className="h-4 w-4 mr-2" />
                Ver Asistencias
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() =>
                  router.push(`/private/employees/${employee.id}/payroll`)
                }
              >
                <CalculatorIcon className="h-4 w-4 mr-2" />
                Ver Nomina
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={handleEdit}
              >
                <EditIcon className="h-4 w-4 mr-2" />
                Editar Empleado
              </Button>
            </CardContent>
          </Card>

          {/* Cuenta de cliente vinculada */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <LinkIcon className="h-4 w-4 text-brand" />
                Cuenta de Cliente
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {employee.customerId ? (
                <div className="p-2.5 rounded-lg bg-ok/10 border border-ok/20">
                  <p className="text-xs text-ok/70">Cliente vinculado</p>
                  <CustomerLinkedName customerId={employee.customerId} />
                </div>
              ) : (
                <p className="text-xs text-dim">Sin cuenta vinculada</p>
              )}
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={() => setShowLinkModal(true)}
              >
                <UserSearchIcon className="h-4 w-4 mr-2" />
                {employee.customerId ? 'Cambiar cliente' : 'Vincular cliente'}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {showLinkModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-md border border-line">
            <div className="flex items-center justify-between p-5 border-b border-line">
              <h2 className="font-semibold text-content">Vincular Cuenta de Cliente</h2>
              <button onClick={() => { setShowLinkModal(false); setCustomerSearch(''); }}
                className="text-dim hover:text-content">
                <XIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <input
                type="text"
                placeholder="Buscar por nombre..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-content focus:outline-none focus:ring-2 focus:ring-brand/30 text-sm"
                autoFocus
              />
              <div className="max-h-64 overflow-y-auto space-y-1">
                {customers
                  .filter((c: { id: string; name: string; phone?: string }) =>
                    c.name.toLowerCase().includes(customerSearch.toLowerCase())
                  )
                  .slice(0, 20)
                  .map((c: { id: string; name: string; phone?: string }) => (
                    <button
                      key={c.id}
                      onClick={async () => {
                        await updateEmployee.mutateAsync({
                          id: employee.id,
                          data: { customerId: c.id },
                        });
                        setShowLinkModal(false);
                        setCustomerSearch('');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-elevated transition-colors text-sm"
                    >
                      <span className="font-medium text-content">{c.name}</span>
                      {c.phone && <span className="text-dim ml-2">{c.phone}</span>}
                    </button>
                  ))}
                {customers.filter((c: { id: string; name: string }) =>
                  c.name.toLowerCase().includes(customerSearch.toLowerCase())
                ).length === 0 && (
                  <p className="text-center text-dim text-sm py-4">Sin resultados</p>
                )}
              </div>
              {employee.customerId && (
                <button
                  onClick={async () => {
                    await updateEmployee.mutateAsync({
                      id: employee.id,
                      data: { customerId: null },
                    });
                    setShowLinkModal(false);
                  }}
                  className="w-full text-center text-xs text-danger hover:underline py-1"
                >
                  Quitar vinculación
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
