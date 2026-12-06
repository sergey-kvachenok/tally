# Edge Functions

Thin routers over SQL functions; business rules live in `packages/shared`, invariants in
SQL. Planned: `apply_commands` (S2), `delete_account` (S11), `voice_intent` (S14),
`redeem_promo` (S10a). The service-role key and the model key exist only here, never in
the app. Deployed by CI (`supabase functions deploy`) on merge to `develop` / `main`.
