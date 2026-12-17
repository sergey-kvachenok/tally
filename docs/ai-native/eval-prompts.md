# Recorded eval — the online voice path

Status: dormant until voice is built (`docs/knowledge-map/decisions/voice.md`). Not a vitest
suite: the model is live, so a run is RECORDED (date, model, pass / fail per fixture), never
asserted in CI. The same fixtures (`packages/shared/src/commands/grammar/fixtures/{ru,en,pl}.json`,
built with voice) are asserted for the grammar and recorded for the model. Re-run whenever the
instructions, the schema or the refusal texts change.

## Scene

Active workout with a known exercise list, active row and last three turns (seeded,
deterministic). Each fixture starts a fresh turn.

## Runs

| Date | Model | ru  | en  | pl  | Notes |
| ---- | ----- | --- | --- | --- | ----- |
|      |       |     |     |     |       |
