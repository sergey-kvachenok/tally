# pgTAP

Database tests (`supabase test db`) land with the first real schema slice (S1): RLS denies
cross-user reads, blocked users cannot write, SQL stats agree with `packages/shared/src/stats`.
