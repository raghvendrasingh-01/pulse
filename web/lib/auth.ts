export interface AuthUser {
  id: string;
  name: string;
  email: string;
  initials: string;
  avatarUrl?: string;
}

export const DEMO_USER: AuthUser = {
  id: "demo-user",
  name: "Alex Mercer",
  email: "demo@pulse.app",
  initials: "AM",
};

export const DEMO_MODE_STORAGE_KEY = "pulse-demo-mode";

export function authMode(): "clerk" | "demo" {
  return process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? "clerk" : "demo";
}

export function enterDemoMode(): void {
  if (typeof window !== "undefined") {
    localStorage.setItem(DEMO_MODE_STORAGE_KEY, "1");
  }
}

export function clearDemoMode(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
  }
}
