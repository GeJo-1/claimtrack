/**
 * ============================================================
 * FILE: client/src/auth/AuthContext.tsx
 * PURPOSE: Remembers who is signed in, for the whole website.
 * USED BY: the route guards, the app shell and the login and register pages.
 * HOW IT WORKS (plain English): 1) when the website opens it asks the server "who am I?"
 *   (the cookie answers) 2) it offers signIn, register and signOut 3) it passes the server's CSRF
 *   token to the API client 4) if the server later says the session ended, it signs the person
 *   out here too and shows a message. Nothing about the session is stored in the browser except
 *   the server's own httpOnly cookie, which the website's code can never read.
 * RELATED REQUIREMENT: Section 5.1 (sessions); Section 4 (roles)
 * ============================================================
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AuthUser, LoginInput, RegisterInput, SessionPayload } from '@claimtrack/shared';
import { useToast } from '@/components/Toast';
import { api, setCsrfToken, setSessionExpiredHandler } from '@/lib/api';

// ------------------------------------------------------------
// SECTION 1: Types
// ------------------------------------------------------------
type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthApi {
  status: Status;
  user: AuthUser | null;
  signIn: (input: LoginInput) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  signOut: () => Promise<void>;
  /** Replaces the signed-in person's details after they correct them (the session itself is unchanged). */
  updateUser: (next: AuthUser) => void;
}

const AuthContext = createContext<AuthApi | null>(null);

type Me = SessionPayload | { user: null };
const isSession = (payload: Me | undefined): payload is SessionPayload =>
  !!payload && payload.user !== null && 'csrfToken' in payload;

// ------------------------------------------------------------
// SECTION 2: The provider
// ------------------------------------------------------------

/** Wrap the app in this (inside the ToastProvider). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);

  const begin = useCallback((payload: SessionPayload): AuthUser => {
    setCsrfToken(payload.csrfToken);
    setUser(payload.user);
    setStatus('signedIn');
    return payload.user;
  }, []);

  const end = useCallback((): void => {
    setCsrfToken(null);
    setUser(null);
    setStatus('signedOut');
  }, []);

  // 1) "Who am I?" when the website opens.
  useEffect(() => {
    const controller = new AbortController();
    api
      .get<Me>('/auth/me', controller.signal)
      .then((payload) => (isSession(payload) ? begin(payload) : end()))
      .catch(() => {
        if (!controller.signal.aborted) end(); // no valid session (or the server is down): show sign-in
      });
    return () => controller.abort();
  }, [begin, end]);

  // 2) If the server later says the session has ended, sign out here too.
  useEffect(() => {
    setSessionExpiredHandler(() => {
      end();
      toast.info('Your session ended. Please sign in again.');
    });
    return () => setSessionExpiredHandler(null);
  }, [end, toast]);

  const signIn = useCallback(
    async (input: LoginInput) => begin(await api.post<SessionPayload>('/auth/login', input)),
    [begin],
  );
  const register = useCallback(
    async (input: RegisterInput) => begin(await api.post<SessionPayload>('/auth/register', input)),
    [begin],
  );
  const signOut = useCallback(async () => {
    await api.post('/auth/logout');
    end();
  }, [end]);

  // 3) After the profile page saves, show the new name everywhere without signing in again.
  const updateUser = useCallback((next: AuthUser): void => setUser(next), []);

  const value = useMemo<AuthApi>(
    () => ({ status, user, signIn, register, signOut, updateUser }),
    [status, user, signIn, register, signOut, updateUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ------------------------------------------------------------
// SECTION 3: The hook
// ------------------------------------------------------------

/** Returns { status, user, signIn, register, signOut, updateUser }. Must be used inside <AuthProvider>. */
export function useAuth(): AuthApi {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
