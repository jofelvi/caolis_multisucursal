'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { ReactNode, useEffect } from 'react';
import { PUBLIC_ROUTES } from '@/shared';

interface ProtectedRouteProps {
  children: ReactNode;
  requiredRole?: string;
}

export default function ProtectedRoute({
  children,
  requiredRole,
}: ProtectedRouteProps) {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === 'loading') return;

    if (!session) {
      router.push(PUBLIC_ROUTES.LOGIN);
    } else if (requiredRole && session.user.role !== requiredRole) {
      router.push(PUBLIC_ROUTES.LOGIN);
    }
  }, [session, status, router, requiredRole]);

  if (
    status === 'loading' ||
    !session ||
    (requiredRole && session.user.role !== requiredRole)
  ) {
    return <div>Loading...</div>;
  }

  return <>{children}</>;
}
