#!/usr/bin/env bash
set -euo pipefail
set +x

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
: "${AZURE_RESOURCE_GROUP:?Define AZURE_RESOURCE_GROUP}"
: "${AZURE_SPEECH_REGION:?Define AZURE_SPEECH_REGION}"
: "${AZURE_KEY_VAULT_NAME:?Define AZURE_KEY_VAULT_NAME}"
: "${COCO_PREFIX:?Define COCO_PREFIX}"
speech_sku="${AZURE_SPEECH_SKU:-F0}"
[[ "$speech_sku" == F0 || "$speech_sku" == S0 ]] || { echo "AZURE_SPEECH_SKU must be F0 or S0" >&2; exit 1; }

az deployment group create --resource-group "$AZURE_RESOURCE_GROUP" --name coco-speech \
  --template-file "$root/infra/speech.bicep" \
  --parameters prefix="$COCO_PREFIX" speechRegion="$AZURE_SPEECH_REGION" \
  vaultName="$AZURE_KEY_VAULT_NAME" speechSku="$speech_sku" --output none

echo "Speech provisioned. Set USE_EXISTING_SPEECH_SECRET=true when deploying COCO."
