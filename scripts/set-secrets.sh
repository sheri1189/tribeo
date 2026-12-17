#!/usr/bin/env bash
# Pushes server-side secrets from .env.secrets to Supabase Edge Function secrets. Requires `npx supabase login` first.
# Never paste secrets into chat or commit them. Only the names listed below are pushed (empty values are skipped).
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env.local; . ./.env.secrets; set +a
NAMES=(GEMINI_API_KEY OPENROUTER_API_KEY AI_PROVIDER_ORDER GEMINI_MODEL OPENROUTER_MODEL META_APP_ID META_APP_SECRET FCM_SERVICE_ACCOUNT_JSON APNS_KEY_ID APNS_TEAM_ID APNS_PRIVATE_KEY TURN_URL TURN_SECRET INVITE_BASE_URL EXPO_ACCESS_TOKEN)
ARGS=()
for n in "${NAMES[@]}"; do v="${!n:-}"; [ -n "$v" ] && ARGS+=("$n=$v"); done
if [ ${#ARGS[@]} -eq 0 ]; then echo "No optional secrets set in .env.secrets — nothing to push."; exit 0; fi
npx supabase secrets set --project-ref "$SUPABASE_PROJECT_REF" "${ARGS[@]}"
echo "Pushed ${#ARGS[@]} secret(s)."
