# Deploy the 24-Idea Connected Housing Hub

The two systems remain independent. This upgrade extends the previously supplied optional bridge.

## Project mapping

| Application | Supabase project | Website |
|---|---|---|
| Bean Ekub | `yirrwkhmqspxnleqhyqz` | `https://ekub.tomocacoffee.et/` |
| Vaultline | `btwwgqwhllhqruktjzrj` | `https://rent.tomocacoffee.et/` |

## If the original optional bridge is already deployed

### 1. Run the new SQL in both projects

Bean Ekub SQL Editor:

```text
supabase/migrations/20260806_connected_housing_hub.sql
```

Vaultline SQL Editor:

```text
supabase/migrations/20260806_connected_housing_hub.sql
```

### 2. Redeploy the updated Edge Function in each project

From the updated Bean Ekub folder:

```powershell
npx supabase@latest functions deploy integration-bridge --project-ref yirrwkhmqspxnleqhyqz --no-verify-jwt
```

From the updated Vaultline folder:

```powershell
npx supabase@latest functions deploy integration-bridge --project-ref btwwgqwhllhqruktjzrj --no-verify-jwt
```

The existing Edge Function secrets remain valid. Do not put the shared secret in Vercel or a `VITE_` variable.

### 3. Replace the frontend source in each existing Vercel/Git repository

Use the updated folders supplied in the ZIP files. Keep the existing Vercel environment variables:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
```

Push to the production Git branch or run `vercel --prod` from each project directory.

## If the original bridge has not been deployed

Run both migrations in this order in each respective project:

1. `20260806_optional_vaultline_bridge.sql` in Bean Ekub or `20260806_optional_ekub_bridge.sql` in Vaultline.
2. `20260806_connected_housing_hub.sql` in both projects.

Then configure the original bridge secrets as described in `INTEGRATION_DEPLOYMENT.md`, deploy both Edge Functions, and deploy both frontends.

## Verify the database

Run in each Supabase SQL Editor:

```sql
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('integration_hub_items','integration_hub_events')
order by table_name;
```

Both tables must appear.

## Test

1. Sign in to one temporary account in each system.
2. Connect the accounts with a temporary code.
3. Enable Hub sharing and Hub actions when linking.
4. Open the Connected Housing Hub.
5. Create Idea 1 with a small test target.
6. Open the other system and confirm the mirrored incoming item appears.
7. Change its status and confirm the first system updates after refresh.
8. Save an automatic housing plan.
9. Create a community marketplace listing in Vaultline and run Smart Matching from Ekub.
10. Export a CSV report.
11. Disconnect and confirm both core applications remain usable.

## Rollback

- Redeploy the previous frontend versions and previous Edge Function versions.
- The new tables can remain without affecting either core application.
- To remove the data after exporting it:

```sql
drop table if exists public.integration_hub_events cascade;
drop table if exists public.integration_hub_items cascade;
```
