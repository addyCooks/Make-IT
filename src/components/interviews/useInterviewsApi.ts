"use client";

import { useSyncExternalStore } from "react";
import { createInterviewsApi, type InterviewsApi } from "@/lib/interviews/api";
import { getSupabase } from "@/lib/supabase/client";
import { useAuthStore } from "@/store/authStore";

let api: InterviewsApi | null | undefined;
function currentApi(): InterviewsApi | null {
  if (api === undefined) {
    const client = getSupabase();
    api = client
      ? createInterviewsApi(client, () => useAuthStore.getState().user?.id ?? null)
      : null;
  }
  return api;
}
const subscribeToNothing = () => () => {};

/** The saved interviews API, or null when the app has no Supabase project (and on the server). */
export function useInterviewsApi(): InterviewsApi | null {
  return useSyncExternalStore(subscribeToNothing, currentApi, () => null);
}
