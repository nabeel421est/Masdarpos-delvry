import { trpc } from "@/lib/trpc";
import { useCallback, useEffect, useState } from "react";

const TOKEN_KEY = "driver_token";
const DRIVER_KEY = "driver_info";

export interface DriverInfo {
  id: number;
  name: string;
  phone: string;
  username: string;
}

function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function getStoredDriver(): DriverInfo | null {
  try {
    const raw = localStorage.getItem(DRIVER_KEY);
    return raw ? (JSON.parse(raw) as DriverInfo) : null;
  } catch {
    return null;
  }
}

export function useDriverAuth() {
  const [token, setToken] = useState<string | null>(getStoredToken);
  const [driver, setDriver] = useState<DriverInfo | null>(getStoredDriver);

  // التحقق من صلاحية الجلسة عند التحميل
  const verifyQuery = trpc.auth.verifyToken.useQuery(
    { token: token ?? "" },
    { enabled: !!token, retry: false }
  );

  useEffect(() => {
    if (!token) return;
    if (verifyQuery.isSuccess) {
      if (!verifyQuery.data || verifyQuery.data.type !== "driver") {
        // جلسة غير صالحة
        try {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(DRIVER_KEY);
        } catch {}
        setToken(null);
        setDriver(null);
      }
    }
  }, [token, verifyQuery.isSuccess, verifyQuery.data]);

  const saveSession = useCallback((newToken: string, info: DriverInfo) => {
    try {
      localStorage.setItem(TOKEN_KEY, newToken);
      localStorage.setItem(DRIVER_KEY, JSON.stringify(info));
    } catch {}
    setToken(newToken);
    setDriver(info);
  }, []);

  const clearSession = useCallback(() => {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(DRIVER_KEY);
    } catch {}
    setToken(null);
    setDriver(null);
  }, []);

  return {
    token,
    driver,
    isAuthenticated: !!token && !!driver,
    loading: !!token && verifyQuery.isLoading,
    saveSession,
    clearSession,
  };
}
