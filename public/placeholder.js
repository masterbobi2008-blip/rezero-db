// The placeholder page's health line. In its own file so the page's
// Content-Security-Policy can forbid inline scripts. The health check
// answers 503 (with the same shape) when the database isn't ready.
const line = document.getElementById("health");
fetch("/api/v1/health", { cache: "no-store" })
  .then((r) => r.json())
  .then((h) => {
    line.textContent = "API: " + h.status + " · version " + h.version + " · commit " + h.commit +
      " · region " + h.region + " · database " + h.database.status + " (migration " + h.database.migration + ")";
  })
  .catch(() => { line.textContent = "API not reachable."; });
