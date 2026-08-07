# Bean Ekub ↔ Vaultline Optional Connection

The applications remain separate and independently usable. A user may optionally connect one Bean Ekub account to one Vaultline account with a temporary code.

## Included capabilities

- Generate a 10-character connection code that expires after 10 minutes.
- Redeem a code from the other application.
- Disconnect either account.
- User-controlled summary sharing and request permissions.
- Read-only rental summary in Bean Ekub.
- Read-only Ekub summary in Vaultline.
- Cross-system rent, deposit, housing-goal, and maintenance requests.
- Approve, reject, or cancel requests without moving money.
- Audit history for connection activity.
- Vercel SPA rewrites for direct routes such as `/login`.

## Security model

- Neither frontend contains a Supabase service-role key.
- The browser calls only its own Supabase Edge Function.
- The two Edge Functions authenticate server-to-server with one shared secret.
- Each Edge Function reads only its own database using its automatically supplied service-role environment variable.
- Cross-system summaries contain totals and dates only. They do not expose other Ekub members, full property portfolios, private files, disputes, or administrator data.
- A request is an approval record only. It does not transfer money or settle an invoice.

## Project mapping

| Application | Supabase project reference | Website |
|---|---|---|
| Bean Ekub | `yirrwkhmqspxnleqhyqz` | `https://ekub.tomocacoffee.et/` |
| Vaultline | `btwwgqwhllhqruktjzrj` | `https://rent.tomocacoffee.et/` |

## Step 1 — Apply the SQL migration

In the Bean Ekub Supabase SQL Editor, run:

`supabase/migrations/20260806_optional_vaultline_bridge.sql`

In the Vaultline Supabase SQL Editor, run:

`supabase/migrations/20260806_optional_ekub_bridge.sql`

The migration creates four integration tables with restrictive RLS. Authenticated users receive read-only access to their own records; all writes are performed by the Edge Function.

## Step 2 — Install and authenticate the Supabase CLI

```bash
npm install -g supabase
supabase login
```

Generate one strong shared secret. Use the same value in both projects:

```bash
openssl rand -hex 32
```

Do not put this value in Vercel or any `VITE_` variable.

## Step 3 — Configure Bean Ekub Edge Function secrets

Run from the Bean Ekub project folder:

```bash
supabase secrets set \
  APP_KIND=ekub \
  REMOTE_APP_KIND=vaultline \
  REMOTE_BRIDGE_URL=https://btwwgqwhllhqruktjzrj.supabase.co/functions/v1/integration-bridge \
  INTEGRATION_SHARED_SECRET=PASTE_THE_SHARED_SECRET \
  ALLOWED_ORIGINS=https://ekub.tomocacoffee.et,http://localhost:3000 \
  --project-ref yirrwkhmqspxnleqhyqz

supabase functions deploy integration-bridge \
  --project-ref yirrwkhmqspxnleqhyqz \
  --no-verify-jwt
```

`--no-verify-jwt` is intentional. The function manually verifies normal user JWTs, while its internal endpoints require the shared server-to-server secret.

## Step 4 — Configure Vaultline Edge Function secrets

Run from the Vaultline project folder using the exact same shared secret:

```bash
supabase secrets set \
  APP_KIND=vaultline \
  REMOTE_APP_KIND=ekub \
  REMOTE_BRIDGE_URL=https://yirrwkhmqspxnleqhyqz.supabase.co/functions/v1/integration-bridge \
  INTEGRATION_SHARED_SECRET=PASTE_THE_SAME_SHARED_SECRET \
  ALLOWED_ORIGINS=https://rent.tomocacoffee.et,http://localhost:5173 \
  --project-ref btwwgqwhllhqruktjzrj

supabase functions deploy integration-bridge \
  --project-ref btwwgqwhllhqruktjzrj \
  --no-verify-jwt
```

## Step 5 — Deploy the frontends on Vercel

Keep only the frontend-safe variables in each Vercel project:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
```

Redeploy both Vercel projects after replacing the source code. The included `vercel.json` files provide SPA fallback behavior.

## Step 6 — Test the connection

1. Create separate temporary test users in Bean Ekub and Vaultline.
2. Sign in to Bean Ekub and open **Vaultline** in the left navigation.
3. Generate a connection code.
4. Sign in to Vaultline, open **Bean Ekub** in the top view selector, and enter the code.
5. Refresh the remote summary in each application.
6. Create a small test request, approve it from the other application, and confirm that both request records show the same status.
7. Disconnect and confirm that both applications continue operating independently.

## Rental-summary matching

Vaultline identifies the signed-in tenant in this order:

1. `tenants.profile_id = auth user id`
2. An active `portal_access` record linking the profile to a tenant
3. A tenant record with the same email as the signed-in profile

For the most reliable summary, set `tenants.profile_id` or create an active `portal_access` record.

## Important limitations

- The connection does not move funds.
- It does not mark rent, deposits, contributions, or payouts as paid.
- It does not merge authentication accounts or databases.
- It permits only one active connection to the other application per user.
- A Supabase project paused by the Free Plan must be restored before the bridge can respond.

## Rollback

1. Disconnect linked test accounts through either interface.
2. Remove the **Vaultline** tab from Bean Ekub and the **Bean Ekub** view from Vaultline if needed.
3. Delete or disable the `integration-bridge` Edge Function in both Supabase projects.
4. The integration tables can remain safely, or be dropped after exporting audit records.

## Connected Housing Hub upgrade

After the original bridge migration, also run:

`supabase/migrations/20260806_connected_housing_hub.sql`

Then redeploy `integration-bridge` in both projects and redeploy both Vercel frontends. See `HUB_DEPLOYMENT.md` and `CONNECTED_HOUSING_HUB_IMPLEMENTED.md`.
