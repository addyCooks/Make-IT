import { createFakeSupabase } from "./fakeSupabase.mjs";

// A pretend Supabase for development and the end-to-end tests. See docs/accounts.md.
const port = Number.parseInt(process.env.FAKE_SUPABASE_PORT ?? "54399", 10);
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "fake-service-key";
const anonKey = process.env.FAKE_SUPABASE_ANON_KEY ?? "fake-anon-key";

const siteUrl = process.env.FAKE_SITE_URL ?? "http://localhost:3000";
const fake = createFakeSupabase({ port, serviceKey, anonKey, siteUrl });
await fake.listen();
console.log(`Pretend Supabase on http://localhost:${port} (not for real use)`);
console.log("In .env.local:  NEXT_PUBLIC_SUPABASE_URL=http://localhost:" + port);
console.log(`                NEXT_PUBLIC_SUPABASE_ANON_KEY=${anonKey}`);
console.log("For the sync server:  SUPABASE_URL=http://localhost:" + port);
console.log(`                      SUPABASE_SERVICE_ROLE_KEY=${serviceKey}`);

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, async () => {
    await fake.close();
    process.exit(0);
  });
}
