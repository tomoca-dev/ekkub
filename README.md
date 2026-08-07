# Bean Ekub

Integrated React + Supabase Ekub platform.

## Supabase setup

Run `supabase/schema.sql` on a fresh project. For an old test database, run `supabase/RESET_BEFORE_SCHEMA.sql` first. Storage buckets are optional and live in `supabase/storage.sql`.

Copy `.env.example` to `.env` and add your own Supabase project values.

## Main workflows

- Sign up/sign in
- Create and join groups
- Approve members
- Generate contribution cycles
- Submit and review contributions
- Generate and lock fixed/random/bidding/emergency rotations
- Manage payouts
- Vote and raise disputes
- Receive notifications
- Export group data

See `PHASES_IMPLEMENTED.md` for the implementation map and external-service limitations.
