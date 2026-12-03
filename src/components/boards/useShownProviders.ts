"use client";

import { useEffect, useState } from "react";
import { enabledProviders, shownProviders, type SignInProvider } from "@/lib/auth/providers";
import { fetchAuthSettings } from "@/lib/supabase/settings";

/**
 * The sign-in buttons to show: only the providers Supabase has switched on (so nobody is sent to an error page), or both when
 * that can not be found out. null while it is being asked.
 */
export function useShownProviders(): SignInProvider[] | null {
  const [providers, setProviders] = useState<SignInProvider[] | null>(null);
  useEffect(() => {
    let stale = false;
    void fetchAuthSettings().then((settings) => {
      if (!stale) setProviders(shownProviders(enabledProviders(settings)));
    });
    return () => {
      stale = true;
    };
  }, []);
  return providers;
}
