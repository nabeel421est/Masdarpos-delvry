import { trpc } from "@/lib/trpc";
import { useCallback } from "react";

// hook مصادقة الإدارة المخصص (username/password) - بديل عن Manus OAuth
export function useAdminAuth() {
  const utils = trpc.useUtils();

  const meQuery = trpc.auth.adminMe.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });

  const logoutMutation = trpc.auth.adminLogout.useMutation({
    onSuccess: async () => {
      try {
        localStorage.removeItem("admin_token");
        localStorage.removeItem("masdarpos-offline-session");
      } catch {}
      utils.auth.adminMe.setData(undefined, null);
      await utils.invalidate();
    },
  });

  const logout = useCallback(async () => {
    try {
      await logoutMutation.mutateAsync(undefined);
    } catch {
      // تجاهل أخطاء الخروج
    }
  }, [logoutMutation]);

  return {
    admin: meQuery.data ?? null,
    loading: meQuery.isLoading,
    isAuthenticated: Boolean(meQuery.data),
    refresh: () => meQuery.refetch(),
    logout,
  };
}
