// context/AuthContext.js
"use client";

import { createContext, useState, useEffect, useCallback, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import apiClient from "@/services/apiClient";
import roleModuleService from "@/services/roleModuleService";
import {
  getAccessToken,
  clearTokens,
  getStoredProfile,
  setStoredProfile,
  clearStoredProfile,
} from "@/lib/authStorage";
import { mergeRbacConfigs } from "@/lib/platformRoleAccess";

export const AuthContext = createContext();

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [rbacConfigs, setRbacConfigs] = useState(() => mergeRbacConfigs());
  const [modulePermissions, setModulePermissions] = useState({});
  const [currentModuleId, setCurrentModuleId] = useState(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();
  /** Ensures modules/RBAC refresh once per session after cache hydrate (so migrations appear without re-login). */
  const profileRefreshedRef = useRef(false);
  const userIdRef = useRef(null);
  userIdRef.current = user?.id ?? null;

  useEffect(() => {
    const fetchProfile = async () => {
      // If user is in the middle of first-login password-change flow, skip fetching profile
      try {
        const skip = localStorage.getItem("requirePasswordChange");
        if (skip) {
          setLoading(false);
          return;
        }
      } catch (e) {
        // ignore localStorage errors and continue
      }

      const isAuthRoute = pathname?.startsWith("/auth");
      const isAdminRoute = pathname?.startsWith("/admin");
      const isVerifyRoute = pathname?.startsWith("/verify");
      const isCareersRoute = pathname?.startsWith("/careers");

      if (isVerifyRoute || isCareersRoute) {
        setUser(null);
        setLoading(false);
        return;
      }

      // Admin UI uses admin API key only; no login required (allows creating first tenant when 0 tenants).
      if (isAdminRoute) {
        setUser(null);
        setLoading(false);
        return;
      }

      if (isAuthRoute) {
        // On auth routes: only treat session as logged-in after profile verifies.
        // Never trust cached profile alone — that caused login ↔ /home redirect loops
        // when the token was expired/invalid but localStorage still had a profile.
        if (typeof window === "undefined") {
          setLoading(false);
          setUser(null);
          return;
        }
        const accessToken = getAccessToken();
        if (!accessToken) {
          setLoading(false);
          setUser(null);
          return;
        }
        try {
          const res = await apiClient.get("/auth/profile");
          if (res?.status && res?.data?.result) {
            const profile = res.data.result;
            setUser(profile);
            setRbacConfigs(mergeRbacConfigs(profile.rbac_configs));
            setStoredProfile(profile);
          } else {
            clearTokens();
            setUser(null);
          }
        } catch (err) {
          clearTokens();
          setUser(null);
        } finally {
          setLoading(false);
        }
        return;
      }

      // Non-auth routes: hydrate from cache for fast paint, then refresh profile
      // once per session so module/role_modules changes (e.g. Dashboard) appear
      // without requiring logout.
      if (typeof window !== "undefined") {
        const accessToken = getAccessToken();
        const storedProfile = getStoredProfile();
        if (accessToken && storedProfile) {
          // This runs on every navigation. Once refreshed, keep the same user object (unless another
          // tab signed in as someone else) so user-dependent effects do not re-run on each page.
          const keepCurrent = profileRefreshedRef.current && userIdRef.current === storedProfile.id;
          if (!keepCurrent) {
            setUser(storedProfile);
            setRbacConfigs(mergeRbacConfigs(storedProfile.rbac_configs));
          }
          setLoading(false);
          if (profileRefreshedRef.current) return;
        }
      }
      try {
        const res = await apiClient.get("/auth/profile");
        if (res?.status && res?.data?.result) {
          const profile = res.data.result;
          setUser(profile);
          setRbacConfigs(mergeRbacConfigs(profile.rbac_configs));
          setStoredProfile(profile);
          profileRefreshedRef.current = true;
        } else {
          clearTokens();
          setUser(null);
          if (!pathname?.startsWith("/auth")) {
            router.replace("/auth/login");
          }
        }
      } catch (err) {
        clearTokens();
        setUser(null);
        if (!pathname?.startsWith("/auth")) {
          router.replace("/auth/login");
        }
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [pathname, router]);

  const logout = async () => {
    try {
      await apiClient.get("/auth/logout");
    } catch (err) {
      console.error("Logout failed", err);
    } finally {
      profileRefreshedRef.current = false;
      clearStoredProfile();
      clearTokens();
      setUser(null);
      setRbacConfigs(mergeRbacConfigs());
      router.replace("/auth/login");
    }
  };

  // Fetch and cache permission for a module id (idempotent)
  // Memoized to prevent infinite re-renders when used in useEffect dependencies
  const fetchPermissionForModule = useCallback(async (moduleId, force = false) => {
    console.debug(":::::::::::::::::::", moduleId, force);

    if (!moduleId) return null;

    try {
      console.debug(
        "[AuthContext] requesting permission for moduleId",
        moduleId,
        "force=",
        force
      );
      const res = await roleModuleService.getPermissionForModule(moduleId);
      console.debug(
        "[AuthContext] permission response for moduleId",
        moduleId,
        res
      );
      const payload = res?.result || res?.data || res;
      const perms = payload
        ? {
          can_create: !!payload.can_create,
          can_read: !!payload.can_read,
          can_update: !!payload.can_update,
          can_delete: !!payload.can_delete,
        }
        : {
          can_create: false,
          can_read: false,
          can_update: false,
          can_delete: false,
        };
      setModulePermissions((s) => ({ ...s, [moduleId]: perms }));
      return perms;
    } catch (err) {
      console.error("[AuthContext] fetchPermissionForModule error", err);
      // on error, return false perms but mark as error response so it can be retried
      const perms = {
        can_create: false,
        can_read: false,
        can_update: false,
        can_delete: false,
        _isErrorResponse: true, // Mark this as an error response so it won't be cached permanently
      };
      // Don't cache error responses - allow retry on next navigation
      // setModulePermissions((s) => ({ ...s, [moduleId]: perms }));
      return perms;
    }
  }, []); // Empty dependency array - function doesn't depend on any changing values

  return (
    <AuthContext.Provider
      value={{
        user,
        rbacConfigs,
        logout,
        setUser,
        setRbacConfigs,
        loading,
        modulePermissions,
        currentModuleId,
        setCurrentModuleId,
        fetchPermissionForModule,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
