#!/usr/bin/env bash
# Pushes server-side secrets from .env.secrets to Supabase Edge Function secrets. Requires `npx supabase login` first.
# Never paste secrets into chat or commit them. Only the names listed below are pushed (empty values are skipped).
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env.local; . ./.env.secrets; set +a
NAMES=(ANTHROPIC_API_KEY EMBEDDING_API_KEY LIVEKIT_API_KEY LIVEKIT_API_SECRET LIVEKIT_URL MODERATION_MODEL DECK_MODEL REVENUECAT_WEBHOOK_SECRET STRIPE_SECRET_KEY STRIPE_WEBHOOK_SECRET EXPO_ACCESS_TOKEN)
ARGS=()
for n in "${NAMES[@]}"; do v="${!n:-}"; [ -n "$v" ] && ARGS+=("$n=$v"); done
if [ ${#ARGS[@]} -eq 0 ]; then echo "No optional secrets set in .env.secrets — nothing to push."; exit 0; fi
npx supabase secrets set --project-ref "$SUPABASE_PROJECT_REF" "${ARGS[@]}"
echo "Pushed ${#ARGS[@]} secret(s)."
