"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { DEMO_USER, type AuthUser, authMode } from "@/lib/auth";
import type { TokenGetter } from "@/lib/api-client";

export interface AuthSessionState {
  user: AuthUser;
  isDemo: boolean;
  isSignedIn: boolean;
  isLoaded: boolean;
  sessionExpired: boolean;
  markSessionExpired: () => void;
  clearSessionExpired: () => void;
}

export const AuthContext = React.createContext<AuthUser>(DEMO_USER);
export const AuthStateContext = React.createContext<AuthSessionState>({
  user: DEMO_USER,
  isDemo: true,
  isSignedIn: false,
  isLoaded: true,
  sessionExpired: false,
  markSessionExpired: () => {},
  clearSessionExpired: () => {},
});

export const TokenContext = React.createContext<TokenGetter | null>(null);

const ClerkAuthProvider = dynamic(() =>
  import("./clerk-auth-provider").then((m) => m.ClerkAuthProvider)
);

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
