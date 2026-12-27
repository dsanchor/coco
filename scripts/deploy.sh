#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
: "${AZURE_RESOURCE_GROUP:?Define AZURE_RESOURCE_GROUP}"
: "${AZURE_LOCATION:?Define AZURE_LOCATION}"
: "${COCO_PREFIX:?Define COCO_PREFIX (3-10 lowercase alphanumeric characters)}"
: "${ENTRA_TENANT_ID:?Define ENTRA_TENANT_ID}"
: "${ENTRA_CLIENT_ID:?Define ENTRA_CLIENT_ID}"
: "${ENTRA_CLIENT_SECRET:?Define ENTRA_CLIENT_SECRET}"
: "${ALLOWED_PRINCIPAL_IDS:?Define ALLOWED_PRINCIPAL_IDS as comma-separated Entra object IDs}"
: "${PARENT_PIN:?Define PARENT_PIN (6-12 digits)}"
: "${PROXY_SHARED_SECRET:?Define PROXY_SHARED_SECRET (at least 32 characters)}"

if [[ -n "${GHCR_API_IMAGE:-}" || -n "${GHCR_WEB_IMAGE:-}" ]]; then
  [[ "${GHCR_API_IMAGE:-}" =~ ^ghcr\.io/[a-z0-9._/-]+(@sha256:[a-f0-9]{64}|:[a-zA-Z0-9_.-]+)$ ]] || { echo "Invalid GHCR_API_IMAGE" >&2; exit 1; }
  [[ "${GHCR_WEB_IMAGE:-}" =~ ^ghcr\.io/[a-z0-9._/-]+(@sha256:[a-f0-9]{64}|:[a-zA-Z0-9_.-]+)$ ]] || { echo "Invalid GHCR_WEB_IMAGE" >&2; exit 1; }
fi
[[ "$COCO_PREFIX" =~ ^[a-z][a-z0-9]{2,9}$ ]] || { echo "Invalid COCO_PREFIX" >&2; exit 1; }
[[ "$PARENT_PIN" =~ ^[0-9]{6,12}$ ]] || { echo "PARENT_PIN must contain 6-12 digits" >&2; exit 1; }
[[ "$PROXY_SHARED_SECRET" =~ ^[A-Za-z0-9_-]{32,128}$ ]] || { echo "PROXY_SHARED_SECRET must contain 32-128 URL-safe characters" >&2; exit 1; }
use_existing_speech="${USE_EXISTING_SPEECH_SECRET:-false}"
[[ "$use_existing_speech" == true || "$use_existing_speech" == false ]] || { echo "USE_EXISTING_SPEECH_SECRET must be true or false." >&2; exit 1; }
if [[ "$use_existing_speech" == true && ( -z "${AZURE_SPEECH_REGION:-}" || -n "${AZURE_SPEECH_KEY:-}" ) ]] ||
   [[ "$use_existing_speech" == false && -n "${AZURE_SPEECH_KEY:-}" && -z "${AZURE_SPEECH_REGION:-}" ]] ||
   [[ "$use_existing_speech" == false && -z "${AZURE_SPEECH_KEY:-}" && -n "${AZURE_SPEECH_REGION:-}" ]]; then
  echo "Set a Speech region with either AZURE_SPEECH_KEY or USE_EXISTING_SPEECH_SECRET=true, or leave both unset." >&2
  exit 1
fi
if [[ -n "${AZURE_ADVENTURE_ENDPOINT:-}" && -z "${AZURE_ADVENTURE_DEPLOYMENT:-}" ]] ||
   [[ -z "${AZURE_ADVENTURE_ENDPOINT:-}" && -n "${AZURE_ADVENTURE_DEPLOYMENT:-}" ]]; then
  echo "Set both AZURE_ADVENTURE_ENDPOINT and AZURE_ADVENTURE_DEPLOYMENT, or leave both unset." >&2
  exit 1
fi

for tool in az python3; do
  command -v "$tool" >/dev/null || { echo "Missing required tool: $tool" >&2; exit 1; }
done
az account show --output none

param_file="$(mktemp)"
trap 'rm -f -- "$param_file"' EXIT
export COCO_PREFIX AZURE_LOCATION ENTRA_TENANT_ID ENTRA_CLIENT_ID ENTRA_CLIENT_SECRET
export ALLOWED_PRINCIPAL_IDS PARENT_PIN PROXY_SHARED_SECRET
export GHCR_API_IMAGE GHCR_WEB_IMAGE
export USE_EXISTING_SPEECH_SECRET="$use_existing_speech"
python3 - "$param_file" <<'PY'
import json, os, sys

env = os.environ
values = {
    "prefix": env["COCO_PREFIX"],
    "location": env["AZURE_LOCATION"],
    "tenantId": env["ENTRA_TENANT_ID"],
    "entraClientId": env["ENTRA_CLIENT_ID"],
    "entraClientSecret": env["ENTRA_CLIENT_SECRET"],
    "allowedPrincipalIds": [x.strip() for x in env["ALLOWED_PRINCIPAL_IDS"].split(",") if x.strip()],
    "parentPin": env["PARENT_PIN"],
    "proxySharedSecret": env["PROXY_SHARED_SECRET"],
    "speechKey": env.get("AZURE_SPEECH_KEY", ""),
    "speechRegion": env.get("AZURE_SPEECH_REGION", ""),
    "useExistingSpeechSecret": env["USE_EXISTING_SPEECH_SECRET"] == "true",
    "adventureEndpoint": env.get("AZURE_ADVENTURE_ENDPOINT", ""),
    "adventureDeployment": env.get("AZURE_ADVENTURE_DEPLOYMENT", ""),
    "adventureReasoningEffort": env.get("AZURE_ADVENTURE_REASONING_EFFORT", ""),
    "apiImage": env.get("GHCR_API_IMAGE", ""),
    "webImage": env.get("GHCR_WEB_IMAGE", ""),
}
if not values["allowedPrincipalIds"]:
    raise SystemExit("At least one principal ID is required")
with open(sys.argv[1], "w", encoding="utf-8") as file:
    json.dump({"parameters": {k: {"value": v} for k, v in values.items()}}, file)
PY

tag="${IMAGE_TAG:-$(date -u +%Y%m%d%H%M%S)}"
az group create --name "$AZURE_RESOURCE_GROUP" --location "$AZURE_LOCATION" --output none
echo "Provisioning shared infrastructure..."
az deployment group create --resource-group "$AZURE_RESOURCE_GROUP" --template-file "$root/infra/main.bicep" \
  --parameters "@$param_file" --parameters deployApps=false --output none
registry="$(az deployment group show --resource-group "$AZURE_RESOURCE_GROUP" --name main --query 'properties.outputs.registry.value' -o tsv)"
callback="$(az deployment group show --resource-group "$AZURE_RESOURCE_GROUP" --name main --query 'properties.outputs.callbackUrl.value' -o tsv)"

if [[ -z "${GHCR_API_IMAGE:-}" ]]; then
  echo "Building container images in Azure Container Registry..."
  az acr build --registry "$registry" --image "coco-api:$tag" --file "$root/apps/api/Dockerfile" "$root" --output none
  az acr build --registry "$registry" --image "coco-web:$tag" --file "$root/apps/web/Dockerfile" "$root" --output none
else
  echo "Using public container images from GitHub Container Registry..."
fi

echo "Creating internal-only apps and Easy Auth configuration..."
az deployment group create --resource-group "$AZURE_RESOURCE_GROUP" --template-file "$root/infra/main.bicep" \
  --parameters "@$param_file" --parameters deployApps=true webExternal=false imageTag="$tag" --output none

redirects="$(az ad app show --id "$ENTRA_CLIENT_ID" --query 'web.redirectUris' -o tsv)"
if ! printf '%s\n' "$redirects" | grep -Fxq -- "$callback"; then
  echo "Register this Web redirect URI in the Entra application, then run this script again:" >&2
  echo "$callback" >&2
  exit 1
fi

echo "Publishing the authenticated web app..."
az deployment group create --resource-group "$AZURE_RESOURCE_GROUP" --template-file "$root/infra/main.bicep" \
  --parameters "@$param_file" --parameters deployApps=true webExternal=true imageTag="$tag" --output none
web_url="$(az deployment group show --resource-group "$AZURE_RESOURCE_GROUP" --name main --query 'properties.outputs.webUrl.value' -o tsv)"
echo "Deployed: $web_url"
