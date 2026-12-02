import type { Metadata } from "next";
import { AuthCallback } from "@/components/boards/AuthCallback";

export const metadata: Metadata = { title: "Signing in - Make IT" };

export default function AuthCallbackPage() {
  return <AuthCallback />;
}
