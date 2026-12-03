# Sports relay (Supabase Edge Function)

Some environments cannot open an outbound connection to `sports.highlightly.net`:
locked-down sandboxes, corporate proxies, and certain CI runners. The app then
shows "Live scores are temporarily unavailable" even though the API key is fine.

This function fixes that. It runs on Supabase's network, holds the Highlightly
key server-side, and serves the same normalised payloads as `/api/*`.

```
browser ──1──> /api/live-matches        (app server, direct path)
        └──2──> /functions/v1/sports-relay?path=live-matches   (fallback)
```

The browser tries the app API first and switches to the relay automatically, so
live events stay reachable even when the host's egress is blocked. The banner on
the home page shows which path served the data (`direct` or `via relay`).

## Routes

| `?path=` | Upstream | Returns |
| --- | --- | --- |
| `live-matches` / `matches` | `/football/matches?date=&timezone=&limit=` | `{ matches, count, liveCount, ... }` |
| `leagues` | `/football/leagues?limit=&offset=` | `{ leagues, total, count, limit, offset }` |
| `health` | `/football/matches` | probe: `{ ok, liveMatches, liveStates, responseMs }` |

All responses send permissive CORS headers so the browser can call the function
directly. Only the public key is exposed; the Highlightly key stays in secrets.

## Deploy

```bash
supabase secrets set HIGHLIGHTLY_API_KEY=<key> --project-ref <ref>
supabase functions deploy sports-relay --no-verify-jwt --project-ref <ref>
```

`--no-verify-jwt` lets the browser call the function with just the publishable
(anon) key, which is how the fallback is wired. The function only returns public
sports data, so there is nothing to protect behind user JWTs.

## App configuration

```env
# Browser (relay fallback)
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable key>
VITE_SUPABASE_RELAY=sports-relay

# Server (relay fallback for /api/*)
SUPABASE_RELAY_URL=https://<ref>.supabase.co
SUPABASE_RELAY_FUNCTION=sports-relay
```

Optional: `ALLOWED_ORIGIN` to lock CORS to your site, `SPORTS_API_HOST` when
going through RapidAPI instead of the Highlightly host.
