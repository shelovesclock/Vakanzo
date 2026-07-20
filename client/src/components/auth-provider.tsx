import { useState, useCallback, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AuthContext } from "@/lib/auth";
import { apiRequest, getQueryFn } from "@/lib/queryClient";
import type { User } from "@shared/schema";

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const { data: user, isLoading, refetch } = useQuery<User | null>({
    queryKey: ["/api/auth/me"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    staleTime: 60000,
    retry: false,
  });

  const login = useCallback(async (email: string, password: string) => {
    await apiRequest("POST", "/api/auth/login", { email, password });
    await refetch();
    queryClient.invalidateQueries({ queryKey: ["/api/documents/me"] });
  }, [refetch, queryClient]);

  const register = useCallback(async (email: string, password: string) => {
    await apiRequest("POST", "/api/auth/register", { email, password });
    await refetch();
    queryClient.invalidateQueries({ queryKey: ["/api/documents/me"] });
  }, [refetch, queryClient]);

  const logout = useCallback(async () => {
    await apiRequest("POST", "/api/auth/logout");
    queryClient.setQueryData(["/api/auth/me"], null);
    queryClient.removeQueries({ queryKey: ["/api/documents/me"] });
    await refetch();
  }, [queryClient, refetch]);

  return (
    <AuthContext.Provider value={{ user: user ?? null, isLoading, login, register, logout, refetch }}>
      {children}
    </AuthContext.Provider>
  );
}
