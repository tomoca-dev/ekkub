# Bean Ekub — Phase 1–5 Integrated Build

This package keeps the existing UI and features, aligns them to one authoritative Supabase schema, and adds operational foundations across all five phases.

## Phase 1 — Foundation
- Email/password authentication and session restoration
- Phone-number-as-profile identity using the existing shadow-email approach (no SMS)
- Profiles, user settings, groups, rules, memberships and join approvals
- Role-aware RLS for owner, admin, treasurer and member
- Atomic `create_group_with_owner` RPC

## Phase 2 — Core financial cycle
- Contribution cycles and per-member obligations
- Member contribution submission
- Admin/treasurer approval or rejection
- Penalties, proof/reference fields and transaction ledger
- Payout schedule and payout lifecycle tables
- CSV export from the admin command centre

## Phase 3 — Persisted rotation engine
- Fixed ordering
- Seeded random ordering saved once
- Bidding ordering using active/accepted bids
- Emergency ordering using approved emergency requests
- Rotation cycles, persisted positions, locked queue and generated payouts
- Bid and emergency request UI controls

## Phase 4 — Governance and trust
- Votes and ballots with quorum/majority fields
- Vote close/outcome RPC
- Disputes, comments/evidence fields and resolution RPC
- Notifications with mark-read RPC
- Group health and member reputation views
- Audit log table and audited critical RPC actions

## Phase 5 — Product layer
- Supabase realtime refresh for memberships, contributions, payouts, votes and disputes
- CSV operational report export
- PWA assets retained
- Three themes and responsive UI retained
- Storage setup for avatars, payment proofs and dispute evidence
- Expanded loading, toast and empty-state behavior

## External configuration still required
These cannot become live without third-party or project-specific credentials:
- Bank/mobile-money payment execution
- SMS delivery
- Web push delivery
- Email delivery beyond Supabase Auth

## Installation order for Supabase
For a disposable development database:
1. Run `supabase/RESET_BEFORE_SCHEMA.sql`.
2. Run `supabase/schema.sql`.
3. Optionally run `supabase/storage.sql`.
4. Add your URL and anon key to a local `.env` using `.env.example`.

Do not run the reset file on production data.
