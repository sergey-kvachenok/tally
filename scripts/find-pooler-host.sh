#!/usr/bin/env bash
# For the deploy workflow: the host of the project's shared pooler, as the step output `host`. The
# project's own database host has IPv6 only, which a runner has not; the pooler has IPv4. Its host
# cannot be derived from the project, so the Management API names it. The workflow logs are public and
# the Supabase CLI names the host in its errors: every job that connects runs this first, which masks
# the host in the rest of the job. Needs SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF.
set -euo pipefail

poolers="$(curl --silent --show-error --fail --retry 3 --max-time 30 \
  --header "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  "https://api.supabase.com/v1/projects/$SUPABASE_PROJECT_REF/config/database/pooler")"
jq --raw-output '.[].db_host | strings | "::add-mask::\(.)"' <<< "$poolers"
host="$(jq --exit-status --raw-output 'map(select(.database_type == "PRIMARY"))[0].db_host' <<< "$poolers")"
echo "host=$host" >> "$GITHUB_OUTPUT"
