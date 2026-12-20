#!/usr/bin/env bash
# Read-only check. Pass the Bench root and optionally a site base URL.
set -euo pipefail
bench_root="${1:-$PWD}"
site="${2:-}"
app="$bench_root/apps/saas_theme"
public="$app/saas_theme/public"
served="$bench_root/sites/assets/saas_theme"

python3 "$app/scripts/validate_theme_architecture.py"
python3 "$app/scripts/audit_runtime_asset_references.py"
python3 "$app/scripts/theme_assets.py" --verify-build
count=0
while IFS= read -r -d '' source; do
    relative="${source#"$public"/}"
    if ! cmp -s "$source" "$served/$relative"; then
        printf 'Missing or stale Bench asset %s\n' "$relative" >&2
        exit 1
    fi
    count=$((count + 1))
done < <(find "$public" -type f \( -name '*.js' -o -name '*.css' \) -print0)
printf 'Verified %d local CSS and JS assets.\n' "$count"

if [[ -n "$site" ]]; then
    for item in dist/theme/{foundation,widgets,stability,search_filters}.css \
        dist/theme/{late_assets,search_results}.js dashboard/cards.js overlays/priority.css; do
        hash=$(sha256sum "$public/$item")
        if ! curl -fsSL --max-time 20 "${site%/}/assets/saas_theme/$item?v=${hash:0:12}" | cmp -s "$public/$item" -; then
            printf 'HTTP content differs for %s. Check the build, caches and any CDN transforms.\n' "$item" >&2
            exit 1
        fi
        printf 'Verified HTTP response for %s\n' "$item"
    done
fi
