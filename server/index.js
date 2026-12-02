import { createSyncServer } from "./createServer.js";
import { createSupabaseBoards } from "./supabaseBoards.js";

// Settings come from the environment (on Render they are set in its dashboard; see render.yaml).
const port = Number.parseInt(process.env.PORT ?? "1234", 10);
const host = process.env.HOST ?? "0.0.0.0";
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const idleMinutes = Number.parseFloat(process.env.IDLE_ROOM_MINUTES ?? "10");

// Saved boards (accounts and roles) need Supabase. The service role key can do anything in the
// database, so it is only ever set here, in the server's environment, and never in the website.
const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const boards =
  supabaseUrl && serviceKey ? createSupabaseBoards({ url: supabaseUrl, serviceKey }) : undefined;

// (these three are for tuning and for the end-to-end tests; the defaults are right for real use)
const seconds = (name) =>
  process.env[name] ? Number.parseFloat(process.env[name]) * 1000 : undefined;

const sync = createSyncServer({
  host,
  port,
  allowedOrigins,
  idleRoomMs: idleMinutes * 60 * 1000,
  boards,
  recheckMs: seconds("RECHECK_SECONDS"),
  saveDebounceMs: seconds("SAVE_DEBOUNCE_SECONDS"),
  saveMaxWaitMs: seconds("SAVE_MAX_WAIT_SECONDS"),
});

const listeningOn = await sync.listen();
console.log(
  boards
    ? "Saved boards are on (Supabase)."
    : "Saved boards are off: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to turn them on. Quick rooms work.",
);
console.log(
  `Make IT sync server listening on ${host}:${listeningOn}` +
    (allowedOrigins.length > 0
      ? ` (only for ${allowedOrigins.join(", ")})`
      : " (any website may connect: set ALLOWED_ORIGINS in production)"),
);

// a host that restarts the server sends this first: say goodbye to everybody properly
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, async () => {
    await sync.close();
    process.exit(0);
  });
}
