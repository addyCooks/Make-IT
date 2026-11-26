import { createSyncServer } from "./createServer.js";

// Settings come from the environment (on Render they are set in its dashboard; see render.yaml).
const port = Number.parseInt(process.env.PORT ?? "1234", 10);
const host = process.env.HOST ?? "0.0.0.0";
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const idleMinutes = Number.parseFloat(process.env.IDLE_ROOM_MINUTES ?? "10");

const sync = createSyncServer({
  host,
  port,
  allowedOrigins,
  idleRoomMs: idleMinutes * 60 * 1000,
});

const listeningOn = await sync.listen();
console.log(
  `REA sync server listening on ${host}:${listeningOn}` +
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
