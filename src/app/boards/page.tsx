import type { Metadata } from "next";
import { BoardsDashboard } from "@/components/boards/BoardsDashboard";

export const metadata: Metadata = { title: "My boards - Make IT" };

export default function BoardsPage() {
  return <BoardsDashboard />;
}
