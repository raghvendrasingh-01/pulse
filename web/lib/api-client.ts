import { DEMO_USER } from "@/lib/auth";

export type TokenGetter = (opts?: { skipCache?: boolean }) => Promise<string | null>;

export class ApiAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch(
  path: string,
  init: RequestInit = {},
  options: {
    getToken?: TokenGetter | null;
    userId?: string;
    onUnauthorized?: () => void;
  } = {}
): Promise<Response> {
  const base = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (!base) {
    throw new Error("API URL is not configured.");
  }

  const buildHeaders = async (skipCache = false): Promise<Headers> => {
    const headers = new Headers(init.headers);
    if (options.getToken) {
      const token = await options.getToken(skipCache ? { skipCache: true } : undefined);
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      } else if (options.userId) {
        headers.set("X-User-Id", options.userId);
      }
    } else {
      headers.set("X-User-Id", options.userId ?? DEMO_USER.id);
    }
    return headers;
  };

  let res = await fetch(`${base}${path}`, {
    ...init,
    headers: await buildHeaders(false),
  });

  if (res.status === 401 && options.getToken) {
    res = await fetch(`${base}${path}`, {
      ...init,
      headers: await buildHeaders(true),
    });
    if (res.status === 401) {
      options.onUnauthorized?.();
      throw new ApiAuthError("Your session has expired. Please sign in again.", 401);
    }
  }

  return res;
}
