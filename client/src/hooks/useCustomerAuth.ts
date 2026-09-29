import { trpc } from "@/lib/trpc";
import { useCallback, useEffect, useState } from "react";

const TOKEN_KEY = "customer_token";
const CUSTOMER_KEY = "customer_info";

export interface CustomerInfo {
  id: number;
  name: string;
  phone: string;
  rewardPoints?: number;
}

function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function getStoredCustomer(): CustomerInfo | null {
  try {
    const raw = localStorage.getItem(CUSTOMER_KEY);
    return raw ? (JSON.parse(raw) as CustomerInfo) : null;
  } catch {
    return null;
  }
}

export function useCustomerAuth() {
  const [token, setToken] = useState<string | null>(getStoredToken);
  const [customer, setCustomer] = useState<CustomerInfo | null>(getStoredCustomer);

  // التحقق من صلاحية الجلسة عند التحميل
  const verifyQuery = trpc.auth.verifyToken.useQuery(
    { token: token ?? "" },
    { enabled: !!token, retry: false }
  );

  useEffect(() => {
    if (!token) return;
    if (verifyQuery.isSuccess) {
      if (!verifyQuery.data || verifyQuery.data.type !== "customer") {
        try {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(CUSTOMER_KEY);
        } catch {}
        setToken(null);
        setCustomer(null);
      }
    }
  }, [token, verifyQuery.isSuccess, verifyQuery.data]);

  const saveSession = useCallback((newToken: string, info: CustomerInfo) => {
    try {
      localStorage.setItem(TOKEN_KEY, newToken);
      localStorage.setItem(CUSTOMER_KEY, JSON.stringify(info));
    } catch {}
    setToken(newToken);
    setCustomer(info);
  }, []);

  const clearSession = useCallback(() => {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(CUSTOMER_KEY);
    } catch {}
    setToken(null);
    setCustomer(null);
  }, []);

  return {
    token,
    customer,
    isAuthenticated: !!token && !!customer,
    loading: !!token && verifyQuery.isLoading,
    saveSession,
    clearSession,
  };
}
