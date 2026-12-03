import { Loader } from "./Loader";

/**
 * A whole page that is only the loader, centred on the dotted page: for the moments before a page has anything to
 * show (opening a board, checking a sign-in link). It needs no browser-only code itself, so a server page can use it
 * as its `Suspense` fallback.
 */
export function LoadingScreen({ label }: { label: string }) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-x-clip px-4">
      <div
        aria-hidden="true"
        className="bg-dots pointer-events-none absolute inset-x-0 top-0 h-[30rem]"
      />
      <Loader label={label} size="lg" className="relative" />
    </main>
  );
}
