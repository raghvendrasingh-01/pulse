"use client";

import * as React from "react";
import { useUser, useAuth as useClerkAuth } from "@clerk/nextjs";
import { DEMO_USER, type AuthUser, authMode } from "@/lib/auth";
import type { TokenGetter } from "@/lib/api-client";

interface AuthSessionState {
  user: AuthUser;
  isDemo: boolean;
  isSignedIn: boolean;
  isLoaded: boolean;
  sessionExpired: boolean;
  markSessionExpired: () => void;
  clearSessionExpired: () => void;
}

const AuthContext = React.createContext<AuthUser>(DEMO_USER);
const AuthStateContext = React.createContext<AuthSessionState>({
  user: DEMO_USER,
  isDemo: true,
  isSignedIn: false,
  isLoaded: true,
  sessionExpired: false,
  markSessionExpired: () => {},
  clearSessionExpired: () => {},
});

const TokenContext = React.createContext<TokenGetter | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const mode = authMode();
  if (mode === "clerk") {
    return <ClerkAuthProvider>{children}</ClerkAuthProvider>;
  }
  return <DemoAuthProvider>{children}</DemoAuthProvider>;
}

function DemoAuthProvider({ children }: { children: React.ReactNode }) {
  const state = React.useMemo<AuthSessionState>(
    () => ({
      user: DEMO_USER,
      isDemo: true,
      isSignedIn: false,
      isLoaded: true,
      sessionExpired: false,
      markSessionExpired: () => {},
      clearSessionExpired: () => {},
    }),
    []
  );

  return (
    <AuthStateContext.Provider value={state}>
      <AuthContext.Provider value={DEMO_USER}>{children}</AuthContext.Provider>
    </AuthStateContext.Provider>
  );
}

function ClerkAuthProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoaded, isSignedIn } = useUser();
  const { getToken } = useClerkAuth();
  const [sessionExpired, setSessionExpired] = React.useState(false);

  const signedIn = Boolean(isLoaded && isSignedIn && user);

  const authUser: AuthUser = React.useMemo(() => {
    if (!signedIn || !user) return DEMO_USER;
    return {
      id: user.id,
      name: user.fullName || user.firstName || "Executive",
      email: user.primaryEmailAddress?.emailAddress || "",
      initials: ((user.firstName?.[0] || "P") + (user.lastName?.[0] || "")).toUpperCase(),
      avatarUrl: user.imageUrl,
    };
  }, [user, signedIn]);

  const tokenGetter = React.useCallback<TokenGetter>(
    async (opts) => {
      if (!signedIn) return null;
      try {
        const token = await getToken(opts);
        if (token) setSessionExpired(false);
        return token;
      } catch {
        setSessionExpired(true);
        return null;
      }
    },
    [getToken, signedIn]
  );

  const markSessionExpired = React.useCallback(() => setSessionExpired(true), []);
  const clearSessionExpired = React.useCallback(() => setSessionExpired(false), []);

  const state = React.useMemo<AuthSessionState>(
    () => ({
      user: authUser,
      isDemo: !signedIn,
      isSignedIn: signedIn,
      isLoaded,
      sessionExpired,
      markSessionExpired,
      clearSessionExpired,
    }),
    [authUser, signedIn, isLoaded, sessionExpired, markSessionExpired, clearSessionExpired]
  );

  return (
    <TokenContext.Provider value={tokenGetter}>
      <AuthStateContext.Provider value={state}>
        <AuthContext.Provider value={authUser}>{children}</AuthContext.Provider>
      </AuthStateContext.Provider>
    </TokenContext.Provider>
  );
}

export function useAuth(): AuthUser {
  return React.useContext(AuthContext);
}

export function useAuthSession(): AuthSessionState {
  return React.useContext(AuthStateContext);
}

export function useAuthToken(): TokenGetter {
  const getter = React.useContext(TokenContext);
  return React.useCallback(
    (opts?: { skipCache?: boolean }) => (getter ? getter(opts) : Promise.resolve(null)),
    [getter]
  );
}
