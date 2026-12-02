import type { Metadata } from "next";
import { Suspense } from "react";
import { SavedBoardView } from "@/components/boards/SavedBoardView";

export const metadata: Metadata = { title: "Board - Make IT" };

async function SavedBoard({ params }: { params: PageProps<"/boards/[id]">["params"] }) {
  const { id } = await params;
  return <SavedBoardView boardId={id} />;
}

export default function SavedBoardPage(props: PageProps<"/boards/[id]">) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center text-sm text-zinc-600">
          Opening the board…
        </main>
      }
    >
      <SavedBoard params={props.params} />
    </Suspense>
  );
}
