# Connected Housing Hub — 24-Idea Implementation

## Operating model

Bean Ekub and Vaultline remain independent applications with separate authentication, Supabase projects, databases and normal workflows. The Connected Housing Hub appears only after a user explicitly connects one account from each platform. Disconnecting hides the hub and does not delete or damage either application's ordinary records.

## Implemented foundation

- Synchronized hub records in both Supabase projects.
- User-controlled `share_hub` and `allow_hub_actions` permissions.
- Server-to-server synchronization through the existing Edge Functions.
- Status workflow: draft, pending, active, approved, rejected, paused, completed and cancelled.
- Target amount, recorded progress, target date, location, audience, contact, bedrooms, contribution, income, rent, pricing model and notes.
- Mirrored activity events and audit logs.
- Automatic housing-gap and completion-time calculation.
- Smart matching against connected marketplace records and available Vaultline units.
- CSV export and combined dashboard/report snapshots.
- No service-role key in frontend code.

## The 24 ideas

1. **Rental-deposit Ekub** — configurable target, current funding, contribution and deadline workflow.
2. **Rent-prepayment Ekub** — advance-rent target and progress workflow.
3. **Tenant savings linked to rent** — savings target connected to shared rental summary.
4. **Emergency rent-support Ekub** — emergency support program with status and approval trail.
5. **Tenant cooperative** — shared tenant project/program record.
6. **Landlord maintenance Ekub** — maintenance reserve project and progress record.
7. **Property-development Ekub** — development funding project record.
8. **Home-purchase deposit Ekub** — purchase-deposit goal and plan.
9. **Furniture and appliance Ekub** — household-equipment goal.
10. **Moving-cost Ekub** — moving and setup funding goal.
11. **Workplace housing Ekub** — audience/organization-specific housing program.
12. **Student housing Ekub** — student-specific housing program.
13. **Diaspora-supported housing group** — diaspora-support program with contact and audit fields.
14. **Property-owner investment group** — investment-project tracking and approval workflow.
15. **Rent-to-own support** — target and milestone workflow.
16. **Tenant credibility profile** — user-controlled profile record; it is not an automatic rejection score.
17. **Landlord income-stability Ekub** — reserve program for property expenses.
18. **Contractor and maintenance network** — service-provider record with category, contact and status.
19. **Community housing marketplace** — connected listing record with location, bedrooms and pricing details.
20. **Smart matching** — location, bedrooms and budget search against remote connected inventory.
21. **Automatic housing plan** — gap, monthly contribution and estimated-month calculation, saved as a synchronized plan.
22. **Combined financial dashboard** — remote summary plus synchronized program totals and snapshot.
23. **Combined reports** — synchronized report snapshot, activity evidence and CSV export.
24. **Revenue and subscription model** — configurable subscription/commission/service-fee model record.

## Important scope limits

These are operational planning and collaboration workflows. They do not by themselves:

- transfer funds;
- mark rent, deposits, Ekub contributions or payouts as paid;
- create legal property ownership or investment shares;
- verify contractors or listings through an external authority;
- replace contracts, regulatory approval, KYC/AML or professional advice;
- automatically accept or reject tenants.

Payment settlement, investment ownership, contractor verification and regulated financial services require separate verified backend and legal workflows.
