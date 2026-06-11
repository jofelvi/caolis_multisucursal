'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function ZonasRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/private/waiter'); }, [router]);
  return null;
}
