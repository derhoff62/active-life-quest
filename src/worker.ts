/// <reference types="@cloudflare/workers-types" />
import { neon } from "@neondatabase/serverless";
import { app, type Env } from "./server/api";
import { runPushReminders } from "./server/push";

// Cloudflare Worker entry point for Active Life Quest.
// Serves the built React app from dist/ (Workers Static Assets) AND the
// same Hono API under /api/* — the API logic lives in src/server/api.ts,
// shared with the Pages Function in functions/api/[[path]].ts, so there
// is only one copy of auth / profile / beta / coach logic.
//
// Routing (wrangler.toml sets run_worker_first = true, so every request
// goes through the Worker first, including hashed /assets/* files,
// which the Worker then serves from the ASSETS binding):
//   /api/*            -> Hono app (Neon Postgres, or 503 if no DATABASE_URL)
//   /assets/*, etc.   -> served from dist/ via the ASSETS binding
//   any other path    -> the matching file in dist/, or index.html
//                        (single-page app fallback) when there is no match.

type WorkerEnv = Env & {
  ASSETS: Fetcher;
};

function withStaticHeaders(response: Response, pathname: string): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Frame-Options", "DENY");
  if (pathname.startsWith("/assets/")) {
    // Vite content-hashes everything under /assets/, so a changed
    // file always gets a new URL and these can cache forever.
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
  } else {
    // index.html and other unhashed files must revalidate, so a new
    // deploy is picked up instead of a stale shell pointing at old
    // hashed assets.
    headers.set("Cache-Control", "no-cache");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);

    // API first. No static file lives under /api/, so this never
    // collides with an asset. API cache/security headers are set in
    // src/server/api.ts so the Pages entry point gets them too.
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      return app.fetch(request, env, ctx);
    }

    // Static file, if one matches this path.
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) {
      return withStaticHeaders(asset, url.pathname);
    }

    // Single-page app fallback: every other route loads the app shell.
    // The manifest, icon, and hashed assets are real files above, so
    // they are never rewritten to index.html.
    const shell = await env.ASSETS.fetch(
      new Request(new URL("/index.html", url), request),
    );
    return withStaticHeaders(shell, "/index.html");
  },

  // Timed phone reminders (workout, check-in, streak) run here on
  // the cron trigger in wrangler.toml, every 15 minutes. Free plan
  // includes cron triggers; 96 short runs a day is well inside it.
  // Without DATABASE_URL or the VAPID keys this is a quiet no-op,
  // so deploys before Derek finishes notification setup are safe.
  // The Pages fallback has no cron: timed reminders need this
  // Worker deploy, which is the deploy Derek already uses.
  async scheduled(
    _event: ScheduledEvent,
    env: WorkerEnv,
    ctx: ExecutionContext,
  ): Promise<void> {
    if (!env.DATABASE_URL) return;
    const db: ReturnType<typeof neon> = neon(env.DATABASE_URL);
    ctx.waitUntil(
      runPushReminders(db, env).catch((e) =>
        console.error("push reminder cron failed", e),
      ),
    );
  },
};
