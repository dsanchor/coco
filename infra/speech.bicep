targetScope = 'resourceGroup'

param prefix string
param speechRegion string
@allowed(['F0', 'S0'])
param speechSku string = 'F0'
param vaultName string

var suffix = uniqueString(resourceGroup().id, prefix)

resource vault 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: vaultName
}

resource speech 'Microsoft.CognitiveServices/accounts@2023-05-01' = {
  name: '${prefix}-speech-${suffix}'
  location: speechRegion
  kind: 'SpeechServices'
  sku: { name: speechSku }
  properties: { publicNetworkAccess: 'Enabled' }
}

resource speechSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: vault
  name: 'speech-key'
  properties: { value: speech.listKeys().key1 }
}

output speechName string = speech.name
output speechRegion string = speech.location
output speechSku string = speech.sku.name
