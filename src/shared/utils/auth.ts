import type { NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import CredentialsProvider from 'next-auth/providers/credentials';
import { AUTH_ROUTES } from '@/shared/constantsRoutes/routes';
import { useUserStore } from '@/shared/store/useUserStore';
import { UserRoleEnum } from '@/shared/types/enumShared';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

// Autenticación contra NestJS backend
async function signInWithNestJS(email: string, password: string) {
  const response = await fetch(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'Authentication failed');
  }

  return response.json();
}

export function isAuthenticated() {
  const { user } = useUserStore.getState();
  return !!user;
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        try {
          const data = await signInWithNestJS(
            credentials.email,
            credentials.password,
          );

          return {
            id: data.user.id,
            email: data.user.email,
            name: data.user.name || credentials.email.split('@')[0],
            image: data.user.image || '',
            role: data.user.role || 'customer',
            accessToken: data.accessToken,
          };
        } catch (error) {
          console.error('Auth error:', error);
          return null;
        }
      },
    }),
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          }),
        ]
      : []),
  ],
  pages: {
    signIn: AUTH_ROUTES.SIGNIN,
  },
  callbacks: {
    async session({ session, token }) {
      if (token.sub) {
        session.user.id = token.sub;
      }
      session.user.role = token.role as UserRoleEnum;
      // Pasar el accessToken de NestJS a la sesión del cliente
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (session as any).accessToken = token.accessToken;
      return session;
    },
    async jwt({ token, account, user }) {
      if (account) {
        token.id = account.providerAccountId;
      }

      if (user) {
        const u = user as { role?: string; name?: string; image?: string; accessToken?: string };
        if (u.role) token.role = u.role;
        if (u.name) token.name = u.name;
        if (u.image) token.picture = u.image;
        if (u.accessToken) token.accessToken = u.accessToken;
      }

      if (!token.role) {
        token.role = UserRoleEnum.CUSTOMER;
      }

      return token;
    },
  },
};
