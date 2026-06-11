import CustomerForm from '@/features/customers/CustomerForm';
import { Pencil } from 'lucide-react';
import Link from 'next/link';
import { PRIVATE_ROUTES } from '@/shared/constantsRoutes/routes';
import EditCustomerClientComponent from '@/features/customers/EditCustomerClientComponent';

interface EditCustomerPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditCustomerPage({ params }: EditCustomerPageProps) {
  const { id } = await params;

  return (
    <EditCustomerClientComponent id={id} />
  );
}
