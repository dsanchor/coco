targetScope = 'resourceGroup'

@description('Globally unique lowercase prefix, 3-10 alphanumeric characters.')
@minLength(3)
@maxLength(10)
param prefix string
param location string = resourceGroup().location
param deployApps bool = false
param webExternal bool = false
param imageTag string = 'latest'
@description('Optional public GHCR image reference for the API, including its tag or digest.')
param apiImage string = ''
@description('Optional public GHCR image reference for the web app, including its tag or digest.')
param webImage string = ''
param tenantId string
param entraClientId string
@description('Object IDs allowed to access the family application.')
@minLength(1)
param allowedPrincipalIds array
@secure()
param entraClientSecret string
@secure()
param parentPin string
@secure()
param proxySharedSecret string
@description('Optional Azure AI Speech key.')
@secure()
param speechKey string = ''
param speechRegion string = ''
param useExistingSpeechSecret bool = false
@description('Optional Azure AI endpoint for adventure generation; grant the app identity inference access separately.')
param adventureEndpoint string = ''
@description('Optional deployed model name for adventure generation.')
param adventureDeployment string = ''
@description('Optional reasoning effort supported by the deployed adventure model.')
param adventureReasoningEffort string = ''

var suffix = uniqueString(resourceGroup().id, prefix)
var useExternalImages = !empty(apiImage) && !empty(webImage)
var speechEnabled = !empty(speechRegion) && (useExistingSpeechSecret || !empty(speechKey))
var registryName = '${prefix}${suffix}'
var vaultName = '${prefix}-${take(suffix, 10)}-kv'
var cosmosName = '${prefix}-${take(suffix, 10)}-cosmos'
var environmentName = '${prefix}-env'
var apiName = '${prefix}-api'
var webName = '${prefix}-web'
var storageName = '${prefix}${take(suffix, 13)}'
var webOrigin = 'https://${webName}.${environment.properties.defaultDomain}'
var keyVaultSecretsUserRole = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '4633458b-17de-408a-b874-0445c86b69e6')
var acrPullRole = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '7f951dda-4ed3-4680-a7ca-43fe172d538d')

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: '${prefix}-identity'
  location: location
}

resource registry 'Microsoft.ContainerRegistry/registries@2023-07-01' = if (!useExternalImages) {
  name: registryName
  location: location
  sku: { name: 'Basic' }
  properties: { adminUserEnabled: false }
}

resource registryPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (!useExternalImages) {
  name: guid(registry.id, identity.id, acrPullRole)
  scope: registry
  properties: {
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: acrPullRole
  }
}

resource vault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: vaultName
  location: location
  properties: {
    tenantId: tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    enableSoftDelete: true
  }
}

resource vaultReader 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(vault.id, identity.id, keyVaultSecretsUserRole)
  scope: vault
  properties: {
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: keyVaultSecretsUserRole
  }
}

resource cosmos 'Microsoft.DocumentDB/databaseAccounts@2024-11-15' = {
  name: cosmosName
  location: location
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    locations: [{ locationName: location, failoverPriority: 0 }]
    consistencyPolicy: { defaultConsistencyLevel: 'Session' }
    capabilities: [{ name: 'EnableServerless' }]
    disableLocalAuth: true
    minimalTlsVersion: 'Tls12'
    publicNetworkAccess: 'Enabled'
  }
}

resource cocoDatabase 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2024-11-15' = {
  parent: cosmos
  name: 'coco'
  properties: { resource: { id: 'coco' } }
}

resource dataContainer 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-11-15' = {
  parent: cocoDatabase
  name: 'data'
  properties: {
    resource: {
      id: 'data'
      partitionKey: { paths: ['/householdId'], kind: 'Hash' }
      defaultTtl: -1
    }
  }
}

resource cosmosContributor 'Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments@2024-11-15' = {
  parent: cosmos
  name: guid(cosmos.id, identity.id, 'data-contributor')
  properties: {
    principalId: identity.properties.principalId
    roleDefinitionId: '${cosmos.id}/sqlRoleDefinitions/00000000-0000-0000-0000-000000000002'
    scope: cosmos.id
  }
}

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageName
  location: location
  kind: 'StorageV2'
  sku: { name: 'Standard_LRS' }
  properties: {
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
}

resource assets 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: 'assets'
  properties: { publicAccess: 'None' }
}

resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: '${prefix}-logs'
  location: location
  properties: { retentionInDays: 30, sku: { name: 'PerGB2018' } }
}

resource insights 'Microsoft.Insights/components@2020-02-02' = {
  name: '${prefix}-insights'
  location: location
  kind: 'web'
  properties: { Application_Type: 'web', WorkspaceResourceId: logs.id }
}

resource environment 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: environmentName
  location: location
  properties: {
    peerTrafficConfiguration: { encryption: { enabled: true } }
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: logs.properties.customerId
        sharedKey: logs.listKeys().primarySharedKey
      }
    }
  }
}

resource pinSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: vault
  name: 'parent-pin'
  properties: { value: parentPin }
}
resource proxySecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: vault
  name: 'proxy-secret'
  properties: { value: proxySharedSecret }
}
resource authSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: vault
  name: 'entra-client-secret'
  properties: { value: entraClientSecret }
}
resource speechSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = if (speechEnabled && !useExistingSpeechSecret) {
  parent: vault
  name: 'speech-key'
  properties: { value: speechKey }
}

resource api 'Microsoft.App/containerApps@2024-03-01' = if (deployApps) {
  name: apiName
  location: location
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${identity.id}': {} } }
  properties: {
    managedEnvironmentId: environment.id
    configuration: {
      ingress: { external: false, targetPort: 3000, transport: 'auto', allowInsecure: false }
      registries: useExternalImages ? [] : [{ server: registry!.properties.loginServer, identity: identity.id }]
      secrets: concat([
        { name: 'parent-pin', keyVaultUrl: pinSecret.properties.secretUri, identity: identity.id }
        { name: 'proxy-secret', keyVaultUrl: proxySecret.properties.secretUri, identity: identity.id }
      ], speechEnabled ? [
        { name: 'speech-key', keyVaultUrl: useExistingSpeechSecret ? '${vault.properties.vaultUri}secrets/speech-key' : speechSecret!.properties.secretUri, identity: identity.id }
      ] : [])
    }
    template: {
      containers: [{
        name: 'api'
        image: useExternalImages ? apiImage : '${registry!.properties.loginServer}/coco-api:${imageTag}'
        resources: { cpu: json('0.5'), memory: '1Gi' }
        env: concat([
          { name: 'COSMOS_ENDPOINT', value: cosmos.properties.documentEndpoint }
          { name: 'AZURE_CLIENT_ID', value: identity.properties.clientId }
          { name: 'PARENT_PIN', secretRef: 'parent-pin' }
          { name: 'PROXY_SHARED_SECRET', secretRef: 'proxy-secret' }
          { name: 'ALLOWED_PRINCIPAL_IDS', value: join(allowedPrincipalIds, ',') }
          { name: 'APP_ORIGIN', value: webOrigin }
        ], speechEnabled ? [
          { name: 'AZURE_SPEECH_KEY', secretRef: 'speech-key' }
          { name: 'AZURE_SPEECH_REGION', value: speechRegion }
        ] : [], !empty(adventureEndpoint) && !empty(adventureDeployment) ? [
          { name: 'AZURE_ADVENTURE_ENDPOINT', value: adventureEndpoint }
          { name: 'AZURE_ADVENTURE_DEPLOYMENT', value: adventureDeployment }
        ] : [], !empty(adventureEndpoint) && !empty(adventureDeployment) && !empty(adventureReasoningEffort) ? [
          { name: 'AZURE_ADVENTURE_REASONING_EFFORT', value: adventureReasoningEffort }
        ] : [])
        probes: [
          { type: 'Liveness', httpGet: { path: '/health/live', port: 3000 }, initialDelaySeconds: 20, periodSeconds: 15 }
          { type: 'Readiness', httpGet: { path: '/health/ready', port: 3000 }, initialDelaySeconds: 10, periodSeconds: 10 }
        ]
      }]
      scale: { minReplicas: 0, maxReplicas: 1 }
    }
  }
  dependsOn: [registryPull, vaultReader, dataContainer, cosmosContributor]
}

resource web 'Microsoft.App/containerApps@2024-03-01' = if (deployApps) {
  name: webName
  location: location
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${identity.id}': {} } }
  properties: {
    managedEnvironmentId: environment.id
    configuration: {
      ingress: { external: webExternal, targetPort: 8080, transport: 'auto', allowInsecure: false }
      registries: useExternalImages ? [] : [{ server: registry!.properties.loginServer, identity: identity.id }]
      secrets: [
        { name: 'proxy-secret', keyVaultUrl: proxySecret.properties.secretUri, identity: identity.id }
        { name: 'entra-secret', keyVaultUrl: authSecret.properties.secretUri, identity: identity.id }
#disable-next-line use-secure-value-for-secure-inputs
        { name: 'nginx-template', value: loadTextContent('../apps/web/nginx.conf.template') }
      ]
    }
    template: {
      containers: [{
        name: 'web'
        image: useExternalImages ? webImage : '${registry!.properties.loginServer}/coco-web:${imageTag}'
        resources: { cpu: json('0.25'), memory: '0.5Gi' }
        env: [
          { name: 'API_UPSTREAM', value: api.name }
          { name: 'NGINX_TEMPLATE_HASH', value: uniqueString(loadTextContent('../apps/web/nginx.conf.template')) }
          { name: 'PROXY_SHARED_SECRET', secretRef: 'proxy-secret' }
        ]
        volumeMounts: [{ volumeName: 'nginx-template', mountPath: '/etc/nginx/templates' }]
        probes: [
          { type: 'Liveness', httpGet: { path: '/health/live', port: 8080 }, initialDelaySeconds: 10, periodSeconds: 15 }
          {
            type: 'Readiness'
            httpGet: { path: '/health/ready', port: 8080 }
            initialDelaySeconds: 5
            periodSeconds: 10
            timeoutSeconds: 15
            failureThreshold: 10
          }
        ]
      }]
      volumes: [{ name: 'nginx-template', storageType: 'Secret', secrets: [{ secretRef: 'nginx-template', path: 'default.conf.template' }] }]
      scale: { minReplicas: 0, maxReplicas: 1 }
    }
  }
  dependsOn: [registryPull, vaultReader]
}

resource webAuth 'Microsoft.App/containerApps/authConfigs@2025-01-01' = if (deployApps) {
  parent: web
  name: 'current'
  properties: {
    platform: { enabled: true }
    globalValidation: {
      unauthenticatedClientAction: 'RedirectToLoginPage'
      redirectToProvider: 'azureactivedirectory'
      excludedPaths: ['/health/live', '/health/ready']
    }
    httpSettings: { requireHttps: true }
    identityProviders: {
      azureActiveDirectory: {
        enabled: true
        registration: {
          clientId: entraClientId
          clientSecretSettingName: 'entra-secret'
          openIdIssuer: uri(az.environment().authentication.loginEndpoint, '${tenantId}/v2.0')
        }
        validation: {
          defaultAuthorizationPolicy: {
            allowedPrincipals: { identities: allowedPrincipalIds }
          }
        }
      }
    }
    login: { tokenStore: { enabled: false } }
  }
}

output registry string = useExternalImages ? '' : registry!.name
output webUrl string = webOrigin
output callbackUrl string = '${webOrigin}/.auth/login/aad/callback'
