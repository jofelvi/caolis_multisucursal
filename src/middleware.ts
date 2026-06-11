import { withAuth } from 'next-auth/middleware';
import { NextResponse } from 'next/server';

export default withAuth(
  function middleware(req) {
    const { pathname } = req.nextUrl;
    const role = req.nextauth.token?.role as string | undefined;

    // Si es mesonero y trata de entrar al POS principal (grid general de
    // cajero/admin), redirigir a su vista dedicada estilo mobile.
    // Las subrutas /private/pos/order, /private/pos/payment/* SI se usan
    // compartidas para crear ordenes, ver detalle y cobrar.
    if (role === 'waiter' && pathname === '/private/pos') {
      const url = req.nextUrl.clone();
      url.pathname = '/private/waiter';
      return NextResponse.redirect(url);
    }

    return NextResponse.next();
  },
  {
    pages: {
      signIn: '/public/login',
    },
  },
);

export const config = {
  matcher: ['/private/:path*', '/customer/:path*'],
};
