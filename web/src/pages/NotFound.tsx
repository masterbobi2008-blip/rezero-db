import { Link } from "@tanstack/react-router";

/** A plain "not found" until the real 404 page (phase 19, NAV-9). */
export function NotFound() {
  return (
    <section aria-labelledby="nf-heading">
      <h1 id="nf-heading" className="text-2xl font-semibold">
        This page doesn’t exist.
      </h1>
      <p className="mt-3">
        <Link to="/" className="underline underline-offset-4">
          Go to Home
        </Link>
      </p>
    </section>
  );
}
