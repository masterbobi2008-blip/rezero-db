import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { sessionQuery } from "../api/queries";
import { Button } from "../components/Button";
import { menuSections } from "../shell/sections";
import { useDocumentTitle } from "../shell/title";

/**
 * The real 404 page (NAV-9, phase 19): what happened, what to do, a way home and,
 * when signed in, the sections. It sits in the app shell. (A search box joins it
 * when the app has search.)
 */
export function NotFound() {
  useDocumentTitle("Page not found");
  const navigate = useNavigate();
  const session = useQuery(sessionQuery);
  const signedIn = session.data != null;
  return (
    <section aria-labelledby="nf-heading" className="space-y-6">
      <div>
        <h1 id="nf-heading" className="font-serif text-title font-medium">
          Page not found
        </h1>
        <p className="mt-2 max-w-prose text-body text-text-2">
          There is nothing at this address. It may be old or mistyped. Go to Home, or pick a
          section.
        </p>
      </div>
      <div>
        <Button
          variant="primary"
          onPress={() => {
            void navigate({ to: signedIn ? "/" : "/sign-in" });
          }}
        >
          {signedIn ? "Go to Home" : "Go to sign-in"}
        </Button>
      </div>
      {signedIn && (
        <nav aria-label="Sections">
          <ul className="flex flex-wrap gap-x-4">
            {menuSections
              .filter((s) => s.key !== "home")
              .map((section) => (
                <li key={section.key}>
                  <Link
                    to={section.to}
                    className="inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    {section.label}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
      )}
    </section>
  );
}
