import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-5xl font-bold tracking-tight">REA</h1>
      <p className="max-w-md text-lg text-zinc-600 dark:text-zinc-400">
        A hand-drawn whiteboard for developers. Inspired by Excalidraw.
      </p>
      <Link
        href="/board"
        className="mt-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
      >
        Open the board
      </Link>
    </main>
  );
}
