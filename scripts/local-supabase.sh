#!/usr/bin/env bash
# A throwaway local Supabase for the web app (`/app/`), built from the Android
# app's migrations, so development and `npm test` never touch real accounts.
#
#   scripts/local-supabase.sh start [path/to/OpenGym]   # default: ../OpenGym
#   scripts/local-supabase.sh stop
#
# Needs Docker and the Supabase CLI. `start` writes `.env.local`, which points
# `npm run dev` and the integration tests at the local stack. Delete that file
# (or run `stop`) to go back to the real project. Sign-up needs no email
# confirmation here; mail the stack would send is at http://127.0.0.1:54824.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
workdir="$root/.supabase.local"
env_file="$root/.env.local"
marker='# Local development against the throwaway Supabase stack (scripts/local-supabase.sh).'

case "${1:-}" in
  start)
    app="${2:-${OPENGYM_REPO:-$root/../OpenGym}}"
    if [ ! -d "$app/supabase/migrations" ]; then
      echo "No migrations at $app/supabase/migrations. Pass the path to the OpenGym app repository." >&2
      exit 1
    fi
    rm -rf "$workdir/supabase/migrations"
    mkdir -p "$workdir/supabase"
    cp -r "$app/supabase/migrations" "$workdir/supabase/migrations"
    cat > "$workdir/supabase/config.toml" <<'TOML'
# Throwaway local stack for the OpenGym web client. Never linked to a remote project.
project_id = "opengym-web-local"

[api]
port = 54821
schemas = ["public"]
extra_search_path = ["public", "extensions"]

[db]
port = 54822
shadow_port = 54820
major_version = 17

[studio]
enabled = false

[inbucket]
enabled = true
port = 54824

[auth]
site_url = "http://127.0.0.1:5173/app/"
additional_redirect_urls = ["http://127.0.0.1:5173/app/", "http://localhost:5173/app/", "http://127.0.0.1:4173/app/", "http://localhost:4173/app/"]
enable_signup = true
minimum_password_length = 8

[auth.email]
enable_signup = true
enable_confirmations = false

[analytics]
enabled = false

[realtime]
enabled = false

[storage]
enabled = false

[edge_runtime]
enabled = false
TOML
    supabase start --workdir "$workdir"
    status="$(supabase status --workdir "$workdir" -o env)"
    value() { printf '%s\n' "$status" | sed -n "s/^$1=\"\\(.*\\)\"$/\\1/p"; }
    url="$(value API_URL)"
    key="$(value PUBLISHABLE_KEY)"
    [ -n "$key" ] || key="$(value ANON_KEY)"
    if [ -e "$env_file" ] && [ "$(head -n 1 "$env_file")" != "$marker" ]; then
      echo "$env_file is yours, so it was left alone. To use the local stack, set:"
      echo "  VITE_SUPABASE_URL=$url"
      echo "  VITE_SUPABASE_ANON_KEY=$key"
    else
      printf '%s\nVITE_SUPABASE_URL=%s\nVITE_SUPABASE_ANON_KEY=%s\n' "$marker" "$url" "$key" > "$env_file"
      echo "Wrote $env_file. npm run dev and npm test now use $url."
    fi
    ;;
  stop)
    [ -d "$workdir" ] && supabase stop --workdir "$workdir" --no-backup
    if [ -e "$env_file" ] && [ "$(head -n 1 "$env_file")" = "$marker" ]; then
      rm "$env_file"
      echo "Removed $env_file. npm run dev uses the real project again."
    fi
    ;;
  *)
    sed -n '2,10p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
    exit 1
    ;;
esac
