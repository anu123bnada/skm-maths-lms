/** Skeleton shown while a public page streams in. Mirrors the page-hero shape to avoid layout shift. */
export default function PublicLoading() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Loading</span>
      <div className="surface-midnight">
        <div className="container-page pt-36 pb-16 sm:pt-40 sm:pb-20">
          <div className="h-4 w-28 animate-pulse rounded-full bg-white/10" />
          <div className="mt-5 h-10 w-full max-w-xl animate-pulse rounded-xl bg-white/10" />
          <div className="mt-4 h-5 w-full max-w-md animate-pulse rounded-full bg-white/10" />
        </div>
      </div>
      <div className="container-page grid gap-5 py-20 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="bg-muted h-44 animate-pulse rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
