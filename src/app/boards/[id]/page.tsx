import type { Metadata } from "next";
import { Suspense } from "react";
import { SavedBoardView } from "@/components/boards/SavedBoardView";
import { LoadingScreen } from "@/components/loader/LoadingScreen";

export const metadata: Metadata = { title: "Board - Make IT" };

async function SavedBoard({ params }: { params: PageProps<"/boards/[id]">["params"] }) {
  const { id } = await params;
  return <SavedBoardView boardId={id} />;
}

export default function SavedBoardPage(props: PageProps<"/boards/[id]">) {
  return (
    <Suspense fallback={<LoadingScreen label="Opening the board…" />}>
      <SavedBoard params={props.params} />
    </Suspense>
  );
}
