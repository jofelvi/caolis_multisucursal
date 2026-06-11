'use client';

import { SessionProvider } from 'next-auth/react';
import { ThemeProvider } from 'next-themes';
import { ToastContainer } from 'react-toastify';
import { QueryProvider } from '@/providers/QueryProvider';
import VersionBanner from '@/components/versionBanner/VersionBanner';
import ErrorBoundary from '@/components/errorBoundary/ErrorBoundary';
import 'react-toastify/dist/ReactToastify.css';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="data-theme" defaultTheme="dark" disableTransitionOnChange>
      <SessionProvider refetchOnWindowFocus={false} refetchInterval={0}>
        <QueryProvider>
        <ErrorBoundary>
          {children}
          <VersionBanner />
        </ErrorBoundary>
        </QueryProvider>
        <ToastContainer
          position="top-right"
          autoClose={5000}
          hideProgressBar={false}
          newestOnTop={false}
          closeOnClick
          rtl={false}
          pauseOnFocusLoss
          draggable
          pauseOnHover
          style={{ zIndex: 9999 }}
        />
      </SessionProvider>
    </ThemeProvider>
  );
}
