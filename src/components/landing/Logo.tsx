/**
 * The Make IT logo, as two pictures: the normal one for the light theme and the white-lettered one for the dark theme.
 * Only one of them is shown (the page's `dark` class decides), so the name read out is "Make IT" once.
 */
export function Logo({ className = "h-8" }: { className?: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- an SVG logo: the image optimiser has nothing to do */}
      <img
        src="/brand/make-it-logo.svg"
        alt="Make IT"
        width={312}
        height={104}
        className={`${className} w-auto dark:hidden`}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- an SVG logo: the image optimiser has nothing to do */}
      <img
        src="/brand/make-it-logo-on-dark.svg"
        alt="Make IT"
        width={312}
        height={104}
        className={`${className} hidden w-auto dark:block`}
      />
    </>
  );
}
