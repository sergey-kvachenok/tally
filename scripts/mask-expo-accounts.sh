#!/usr/bin/env bash
# For the deploy workflows, whose logs are public: the links EAS prints name the account. It runs
# before any other EAS command and masks every account name the token can reach (a robot's too) and
# every e-mail. It shows nothing of the answer, and stops when the answer names no account. Needs EAS
# CLI, jq and EXPO_TOKEN in the environment.
set -eo pipefail

account="$(eas whoami --json --non-interactive 2> /dev/null)" || account='{}'
jq --exit-status '.accounts | length > 0' <<< "$account" > /dev/null 2>&1 || {
  echo "::error::eas whoami named no account to mask (EXPO_TOKEN). Nothing was published."
  exit 1
}
text="$(eas whoami --non-interactive 2> /dev/null)"
{
  jq --raw-output '.accounts[].name, (.actor.displayName | sub(" \\(robot\\)$"; "") | select(. != "robot"))' <<< "$account"
  grep --only-matching --extended-regexp '[^[:space:]]+@[^[:space:]]+' <<< "$text" || true
} | sed -e 's/%/%25/g' -e '/^$/d' -e 's/^/::add-mask::/'
