# COCO · El universo de las aventuras

Aplicación educativa con aventuras de Matemáticas, Lectura, Inglés y Naturaleza. Esta
primera entrega incluye perfiles, tres niveles educativos orientativos,
recompensas, progreso persistente, narración opcional y un panel familiar.
Los retos presentan una actividad cada vez, con navegación reducida, sin
cronómetro ni sonidos automáticos, y permiten salir y retomar el progreso.
La imagen original de Coco está en `images/`; las copias usadas por la PWA
están en `apps/web/public/`.

Los viajes por el río, la isla y la montaña incluyen cinco paradas de cuatro
retos intercalados y un reto final. Cada uno contiene al menos cinco actividades
por materia. El progreso se guarda tras cada respuesta y se puede reanudar.
Para estos viajes, el nivel modifica el número de opciones; el contenido está
orientado principalmente al nivel de 6–7 años.

Las siguientes fases, incluida la generación de aventuras a partir de una
imagen de una tarea, están descritas en [docs/roadmap.md](docs/roadmap.md).

## Requisitos

- Node.js 22.12 o posterior y npm.
- Para Azure: Azure CLI con Bicep, suscripción, permisos para crear recursos y
  asignaciones de roles, y una aplicación registrada en Microsoft Entra ID.
- Para pruebas de navegador: Chromium instalado mediante Playwright.

## Ejecutar localmente

El almacenamiento local es **solo para desarrollo**: guarda datos en un
archivo privado y admite un único proceso de API. No reproduce la
autenticación de Easy Auth ni sustituye las pruebas contra Cosmos DB.

```bash
npm ci
npm run build -w @coco/contracts
export LOCAL_DATA_FILE="$PWD/.local/coco-data.json"
read -rs -p "PIN parental de 6 a 12 dígitos: " PARENT_PIN; echo
export PARENT_PIN
npm run dev
```

Abrir <http://localhost:5173>. En **Familia**, introducir el PIN y crear
perfiles con nombres o apodos. Las franjas de edad son orientativas: se puede
seleccionar el nivel adecuado sin guardar fechas de nacimiento.

Para usar Cosmos DB en lugar del archivo local, no definas `LOCAL_DATA_FILE`;
configura `COSMOS_ENDPOINT` y autentícate con Azure CLI o con una identidad
administrada que tenga permisos de datos sobre la cuenta. Las bases y el
contenedor deben existir previamente. También se admite `COSMOS_KEY` para un
entorno de desarrollo con clave; producción usa identidad administrada.
El uso de un emulador requiere configurar su certificado de confianza.

### Voz

Si se definen `AZURE_SPEECH_KEY` y `AZURE_SPEECH_REGION` en el backend,
las peticiones de narración se realizan a Azure AI Speech con la voz
multilingüe `es-ES-XimenaMultilingualNeural`. Coco lee las preguntas, opciones
y explicaciones; si la voz no está disponible, se muestra un aviso sin cambiar
a la voz del navegador. La voz puede desactivarse por perfil.

Un adulto puede habilitar el micrófono por perfil en Familia. Solo se activa al
pulsar uno de los botones de voz y el audio se envía a Azure Speech para su
reconocimiento. «Responder hablando» compara la transcripción con las opciones;
cuando no hay coincidencia clara se pide repetir o tocar una opción.

«Hablar con Coco» permite escribir o preguntar por voz sobre el reto actual.
Por defecto usa respuestas locales limitadas; no interpreta libremente la
conversación. Los mensajes solo se conservan en memoria durante el reto.
Opcionalmente, un adulto puede permitir IA por perfil. La IA solo se usa si el
backend tiene configuradas `AZURE_FOUNDRY_ENDPOINT`, `AZURE_FOUNDRY_DEPLOYMENT`,
`AZURE_FOUNDRY_KEY`, `AZURE_CONTENT_SAFETY_ENDPOINT` y
`AZURE_CONTENT_SAFETY_KEY`: se envían el texto, el contexto del reto y hasta
cuatro intervenciones recientes a Azure para generar y moderar la respuesta.
Las claves deben residir solo en el backend. Si falta la configuración o falla
algún servicio se usan respuestas locales. No se deben incluir datos personales;
los filtros automáticos no garantizan detectarlos todos.

## Pruebas

```bash
npm test
npx playwright install chromium
npm run test:e2e
az bicep build --file infra/main.bicep --stdout > /dev/null
bash -n scripts/deploy.sh
```

Las pruebas de API ejercitan también concurrencia y persistencia local; el
adaptador Cosmos y el proveedor Speech se prueban con simulaciones. La prueba
de Playwright inicia sus propios servidores en los puertos 3000 y 5173 y crea
datos temporales. Las pruebas simuladas **no verifican** una cuenta real de
Cosmos ni una configuración real de Easy Auth.

## Arquitectura

- `apps/web`: React, Vite, Router, Tailwind y PWA.
- `apps/api`: Fastify, reglas de juego, autorización parental y voz.
- `packages/contracts`: esquemas compartidos.
- `infra/main.bicep`: recursos de Azure.
- `scripts/deploy.sh`: aprovisionamiento y despliegue.

En Azure, la web y la API son Container Apps separadas. La web es pública
mediante HTTPS y exige Easy Auth con Entra ID; la API tiene ingreso interno.
El proxy de la web transmite la identidad validada y un secreto compartido a
la API por la red interna, con cifrado entre servicios habilitado en el
entorno de Container Apps. La API verifica ambos y limita los usuarios a los
identificadores configurados. El PIN protege adicionalmente la administración
durante diez minutos; la familia puede bloquearla antes.

Cosmos DB for NoSQL usa una cuenta **Serverless** y un contenedor con clave de
partición `/householdId`. El progreso, las recompensas y los intentos se
actualizan mediante lotes transaccionales y ETags en la misma partición.
El modelo actual es para una única familia; no proporciona aislamiento
multifamilia. Los documentos temporales del panel parental caducan mediante
TTL. La retención y eliminación de datos educativos y de futuras imágenes
deben ampliarse antes de habilitar esas funcionalidades.

El servicio dispone de endpoints `/health/live` y `/health/ready`. El
frontend no recibe claves de Azure. El almacenamiento local, las variables
de entorno y los resultados de pruebas están excluidos de Git.

## Imágenes en GitHub Packages

Cada push ejecuta `.github/workflows/publish-images.yml` y publica las imágenes
`ghcr.io/<propietario>/<repositorio>-api` y
`ghcr.io/<propietario>/<repositorio>-web` en GitHub Container Registry. Cada
imagen recibe etiquetas de rama o tag y de commit (`sha-<SHA completo>`); la
rama predeterminada también publica `latest`. El workflow usa `GITHUB_TOKEN`
con permiso de escritura de paquetes, que debe estar habilitado en el
repositorio. La visibilidad y el acceso a los paquetes se gestionan en GitHub.

El script de despliegue de Azure construye en Azure Container Registry por
defecto. Para usar imágenes **públicas** existentes de GHCR en su lugar,
configura ambas variables antes de ejecutar el script:

```bash
export GHCR_API_IMAGE="ghcr.io/<propietario>/<repositorio>-api:<tag>"
export GHCR_WEB_IMAGE="ghcr.io/<propietario>/<repositorio>-web:<tag>"
```

También se admiten referencias por digest (`@sha256:...`). En este modo no se
crea un registro de contenedores de Azure ni se reconstruyen las imágenes.

## Despliegue en Azure

**La plantilla y el script se validan sintácticamente; el despliegue real
requiere comprobarlos en una suscripción y región concretas.** Los recursos
incluyen dos Container Apps, Cosmos DB Serverless, Blob Storage privado,
Key Vault, Application Insights y Log Analytics. Cosmos se factura por uso,
pero los demás recursos también pueden generar costes. Las Container Apps
escalan entre cero y una réplica cada una, por lo que el primer acceso tras un
periodo de inactividad puede tardar más. ACR se crea solo si no se utilizan
imágenes públicas de GHCR.

La readiness probe de la web comprueba la salud de la API interna. Esta
comprobación activa la API y la mantiene activa mientras haya una réplica web;
si la API no está preparada, la web tampoco recibirá tráfico.

1. Inicia sesión con `az login` y selecciona la suscripción con
   `az account set --subscription <suscripción>`.
2. Prepara una aplicación de Entra ID de un único tenant con emisión de
   tokens de identificación habilitada y un secreto de cliente. Obtén los
   identificadores de objeto de los usuarios adultos permitidos.
3. Configura los valores no secretos y solicita los secretos en la terminal:

   ```bash
   export AZURE_RESOURCE_GROUP="rg-coco"
   export AZURE_LOCATION="<region-compatible-con-cosmos-serverless>"
   export COCO_PREFIX="cocodemo"
   export ENTRA_TENANT_ID="<tenant-id>"
   export ENTRA_CLIENT_ID="<client-id>"
   export ALLOWED_PRINCIPAL_IDS="<object-id>[,<object-id>]"
   read -rs -p "Secreto de Entra: " ENTRA_CLIENT_SECRET; echo
   read -rs -p "PIN parental: " PARENT_PIN; echo
   read -rs -p "Secreto compartido web/API (32-128 caracteres URL-safe): " PROXY_SHARED_SECRET; echo
   export ENTRA_CLIENT_SECRET PARENT_PIN PROXY_SHARED_SECRET
   ```

   Opcionalmente, configura ambas variables `AZURE_SPEECH_KEY` y
   `AZURE_SPEECH_REGION` para habilitar Speech. No guardes estos valores en el
   repositorio.
4. Ejecuta `./scripts/deploy.sh`. La primera ejecución crea la infraestructura,
   construye imágenes y mantiene la web con ingreso interno. Si falta el URI
   de redirección, el script lo muestra y se detiene sin publicar la web.
5. Añade ese URI como redirección **Web** en la aplicación de Entra y vuelve a
   ejecutar el script. Se configura Easy Auth antes de habilitar el ingreso
   externo. El script utiliza un archivo temporal privado para los parámetros
   y lo elimina al terminar.
6. Comprueba el acceso de un usuario permitido, el rechazo de otro usuario,
   el desbloqueo parental y la persistencia tras reiniciar. Verifica también
   que la API no tenga ingreso externo. Las asignaciones de roles de Azure
   pueden tardar en propagarse; si fallan al inicio, vuelve a ejecutar el
   despliegue después de su propagación.

El despliegue actual usa endpoints públicos de Azure para Cosmos DB, Key Vault
y Blob Storage, con identidad/RBAC y TLS; no crea endpoints privados ni una
VNet. Antes de usar datos reales, revisa la conectividad, copias de seguridad,
costes, retención y configuración de seguridad de la suscripción.

### Aprovisionar Azure Speech

Para crear un recurso Speech independiente y guardar su clave en el Key Vault
existente, configura el grupo, prefijo y región de Speech:

```bash
export AZURE_RESOURCE_GROUP="<grupo>"
export COCO_PREFIX="<prefijo>"
export AZURE_KEY_VAULT_NAME="<key-vault>"
export AZURE_SPEECH_REGION="francecentral"
export AZURE_SPEECH_SKU="F0"
./scripts/deploy-speech.sh
export USE_EXISTING_SPEECH_SECRET=true
./scripts/deploy.sh
```

`F0` es gratuito dentro de sus cuotas y está sujeto a disponibilidad; `S0`
es la alternativa de pago por uso. Consulta los límites y precios actuales en
la [página de precios de Speech](https://azure.microsoft.com/pricing/details/cognitive-services/speech-services/).
La región de Speech puede ser distinta de la aplicación: por ejemplo, la
síntesis neuronal independiente no está disponible en Spain Central. La voz
neuronal estándar se procesa en la región del recurso.
