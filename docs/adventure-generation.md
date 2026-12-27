# Generación de aventuras bajo demanda

## API y revisión parental

Las rutas usan la autenticación habitual de COCO: principal autorizado y, para
`/api/parent/adventure-drafts`, cookie de sesión parental vigente. Las mutaciones
también verifican `Origin`. No se admite contenido generado por el cliente.

- `POST /api/parent/adventure-drafts`: cuerpo **exacto**
  `{educationLevel:1|2|3,subjects:("mathematics"|"reading"|"english"|"science")[],theme:string,perSubject:5|10}`.
  Materias únicas, entre una y cuatro; tema de 3–120 caracteres, texto normal
  sin HTML, URLs ni código. Devuelve **201**, borrador directo:
  `{id,world,title,description,educationLevel,subjects,perSubject,route,activities,status:"pending",createdAt}`.
  `id` es UUID. Cada actividad contiene `id,type,subject,prompt,options,answer,hint,explanation`
  y opcionalmente `instruction,visual`.
- `GET /api/parent/adventure-drafts`: **200**, array de borradores pendientes con
  el mismo formato y soluciones, para revisión por una persona adulta.
- `POST /api/parent/adventure-drafts/:id/publish`: cuerpo **exacto**
  `{reviewed:true}`. Esta confirmación es obligatoria: debe realizarse **después**
  de revisar narrativa, iconos, retos, opciones y soluciones. Devuelve **200**,
  aventura pública directa, sin `activities`, `answer` ni `explanation`.
  Esta extensión explícita del contrato evita publicar sin confirmación humana.
  Un UUID desconocido produce **404**. Repetir la publicación es idempotente.
- `GET /api/adventures`: incluye aventuras existentes y publicadas. Las nuevas
  contienen `{id,world,title,description,educationLevel,subjects,perSubject,route,length}`.
  No lista borradores ni soluciones.
- `GET /api/icon-gallery`: devuelve el catálogo compartido
  `[{id,label,category,icon}]`; requiere autenticación habitual, no desbloqueo parental.

`route` tiene `{icon,color,stops:[{name,icon,story,startStep}]}`. `startStep` es
un índice **base cero** en `activities`; no debe suponerse cuatro retos por
parada. Hay una parada por ronda y otra para el final; cada ronda contiene
un reto por materia elegida, en el orden solicitado. La longitud es
`subjects.length * perSubject + 1` (6–41), con 6 u 11 paradas. El último reto
es integrador y pertenece a la primera materia seleccionada.

### Tareas asíncronas: contrato recomendado para generación

La generación de varios lotes no debe mantener abierta una conexión HTTP:
Nginx usa 60 segundos y ACA también limita su duración. Usar:

- `POST /api/parent/adventure-jobs` con **el mismo cuerpo exacto** que la generación
  de borradores. Devuelve inmediatamente **202** `{id,status:"queued"}`, después
  de guardar la tarea en Store/Cosmos, sin esperar al proveedor.
- `GET /api/parent/adventure-jobs/:id`: **200**
  `{id,status:"queued"|"running"|"succeeded"|"failed",draftId?,error?}`.
  `draftId` aparece únicamente con `succeeded`; `error` es texto seguro en español
  únicamente con `failed`, nunca detalles del proveedor. UUID desconocido o
  perteneciente a otro principal: **404**.
- Ambas rutas exigen sesión parental; caducada o ausente: **403**. Sin principal
  autorizado: **401**. La cookie puede caducar mientras trabaja el modelo: la
  tarea continúa, pero hay que desbloquear de nuevo para consultar el resultado.
  Polling recomendado cada 3–5 segundos, detenido al alcanzar estado terminal.
  Usar el `draftId` para localizar el borrador en el listado parental existente.

`POST /api/parent/adventure-drafts` se conserva por compatibilidad y es síncrono:
no es adecuado para peticiones grandes detrás del proxy. Los errores del
proveedor en tareas asíncronas se comunican por `status:"failed"` y `error` en
el polling, no cambiando retrospectivamente el 202 inicial.

Las tareas conservan solicitud, propietario, estado, número de intentos,
fechas y lease en Cosmos. Cada instancia procesa una tarea a la vez; reclama
con ETag, renueva un lease de 90 segundos cada 30 segundos y vuelve a buscar
trabajo al arrancar, periódicamente y al consultar una tarea. Un reinicio
abrupto deja `running` hasta caducar el lease y entonces se vuelve a generar.
Tras tres intentos interrumpidos se marca `failed` explícitamente. Cerrar la
aplicación cancela las llamadas propias y devuelve la tarea a `queued`.
Una tarea recuperada puede repetir llamadas al proveedor (ejecución al menos
una vez), pero no duplica borradores: usa IDs estables derivados de la tarea.
Crear el borrador completo y marcar `succeeded` ocurre en **una transacción**;
no hay éxito falso ni borradores parciales. La recuperación también reconoce
un borrador existente antes de gastar más cuota.

**Límite operativo:** este worker vive en el proceso API, no es una cola Azure
externa ni un servicio de ejecución independiente. Con ACA en escala a cero
no progresa ninguna tarea hasta que una petición reactive una instancia; con
interrupciones frecuentes puede agotar sus intentos. El polling mantiene
actividad, pero no constituye una garantía de ejecución autónoma. Para esa
garantía hay que configurar una réplica mínima o mover el worker a ejecución
duradera independiente. Esta entrega no modifica infraestructura. El plazo
de generación es 15 minutos por intento, además del tiempo en cola/reanudación;
la capacidad real depende de la cuota del despliegue elegido y sigue pendiente
de verificación.

Los IDs de aventura y actividades se asignan en el servidor y se guardan una
sola vez. El contenido no puede editarse ni regenerarse sobre el mismo ID.
Publicar crea el documento de aventura y marca el borrador en una transacción
Store/Cosmos con ETag; no hay estado público parcial. No existen endpoints
para cargar JSON arbitrario, ejecutar código o sustituir actividades.
Las respuestas parent tienen `Cache-Control: no-store`.

## Azure AI y límites

Configurar en el **backend**, nunca en frontend:

| Variable | Descripción |
| --- | --- |
| `AZURE_ADVENTURE_ENDPOINT` | Origen HTTPS del recurso Azure OpenAI compatible con chat completions |
| `AZURE_ADVENTURE_DEPLOYMENT` | Nombre de despliegue del modelo |
| `AZURE_ADVENTURE_AUTH_MODE` | `managed_identity` por defecto; `api_key` solo con selección explícita en desarrollo, rechazado en producción |
| `AZURE_ADVENTURE_MANAGED_IDENTITY_CLIENT_ID` | Opcional: client ID de identidad asignada por usuario; alternativa `AZURE_CLIENT_ID` |
| `AZURE_ADVENTURE_KEY` | Alternativa opcional de desarrollo para `AUTH_MODE=api_key`; nunca necesaria para identidad administrada |
| `AZURE_ADVENTURE_REASONING_EFFORT` | Opcional: `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`; el modelo concreto debe soportar el valor |
| `AZURE_ADVENTURE_REASONING_TOKEN_BUDGET` | Margen adicional para razonamiento por petición, entero 0–32000; defecto 0, ajustar solo con cuota confirmada |

Si una variable no está definida, se usa su equivalente
`AZURE_FOUNDRY_ENDPOINT`, `AZURE_FOUNDRY_DEPLOYMENT` o `AZURE_FOUNDRY_KEY`.
La API usada es **`/openai/v1/chat/completions`**, sin `api-version`, con
`model` igual al **nombre de despliegue Azure** configurado, autenticación
Bearer de Azure Identity (o `api-key` en desarrollo explícito) y salida JSON,
sin herramientas ni ejecución de código. No se
asume un modelo GPT-4o ni se envían parámetros `temperature` o `max_tokens`.
La generación se divide en una petición de narrativa y lotes de **hasta tres retos**.
`max_completion_tokens` depende
del lote: `300 + 450 * retos` (750–1650), y para narrativa
`500 + 90 * paradas` (1040–1490), más el margen de razonamiento configurado.
Sin margen no se reserva una salida de 16.000 tokens.
El modelo debe soportar ese contrato. Solo se admiten orígenes Azure
`*.openai.azure.com`, `*.cognitiveservices.azure.com` y
`*.services.ai.azure.com`, sin ruta adicional,
puerto, credenciales en URL, query ni fragmento.
La elección actual es reutilizar **GPT-6-luna de otro recurso existente en
Suecia Central**, no crear un modelo nuevo en España Central. Esta implementación
no crea recursos ni realiza despliegues o cambios de capacidad.

El modelo solicitado actualmente es **`gpt-6-luna`** (sustituye a la elección
anterior GPT-5.6-luna). La documentación oficial confirma
Chat Completions para estos modelos y el uso de `max_completion_tokens`
para modelos de razonamiento. En Azure v1 `model` es un nombre de despliegue:
puede ser `gpt-6-luna` o cualquier alias que efectivamente despliegue ese modelo.
La cifra anterior de 7000 TPM correspondía al despliegue GPT-4o-mini, no debe
atribuirse automáticamente al nuevo modelo.

### Identidad administrada y acceso entre recursos

En **producción** (`NODE_ENV=production`) se utiliza `ManagedIdentityCredential`
de `@azure/identity`, con identidad del sistema o client ID explícito de una
identidad asignada por usuario. No se utiliza una cadena de credenciales locales
en producción. En desarrollo, el modo sin claves utiliza
`DefaultAzureCredential` para permitir autenticación local mediante herramientas
Azure. El scope es exactamente
**`https://cognitiveservices.azure.com/.default`**.

Los tokens se mantienen únicamente en memoria durante la generación, se
reutilizan entre lotes y se renuevan al quedar menos de un minuto. No se escriben
tokens ni claves en Store/Cosmos, archivos, respuestas o documentación. La
identidad de la API necesita permisos de inferencia en el **recurso de destino**,
por ejemplo `Cognitive Services OpenAI User` asignado en ese recurso. Tener
permisos en el recurso COCO original no concede acceso automáticamente al otro.
No se realizan asignaciones RBAC como parte de este cambio.

Si falla la identidad o sus permisos, se devuelve
**503 `generation_auth_failed`** (o tarea `failed`), sin intentar una clave
aunque existan variables antiguas. Una clave existente solo puede utilizarse
con selección explícita `AZURE_ADVENTURE_AUTH_MODE=api_key` fuera de producción;
en producción ese modo se rechaza con `generation_not_configured`. No se copian
claves entre recursos.

### Capacidad del modelo

La capacidad configurada de un deployment debe interpretarse junto con sus
límites de tasa; no representa necesariamente tokens por minuto. Si se comparte
el modelo con otras aplicaciones, la capacidad disponible para COCO puede variar.

Mantener la cola y lotes conservadores actuales; observar en las pruebas reales
`x-ratelimit-limit-*`, `x-ratelimit-remaining-*`, `x-ratelimit-reset-*` y 429.
Picos cortos o consumo de otros clientes pueden producir 429 aun con esa
capacidad declarada. La SKU `GlobalStandard` tampoco asegura procesamiento
en España ni en una ubicación concreta por la sola región del recurso.

Ejemplo de configuración **sin secretos**:

```text
NODE_ENV=production
AZURE_ADVENTURE_ENDPOINT=https://<recurso>.openai.azure.com/
AZURE_ADVENTURE_DEPLOYMENT=<deployment>
AZURE_ADVENTURE_AUTH_MODE=managed_identity
AZURE_ADVENTURE_REASONING_EFFORT=none
AZURE_ADVENTURE_REASONING_TOKEN_BUDGET=0
```

`max_completion_tokens` incluye tanto salida visible como razonamiento
oculto. Para este trabajo JSON de baja latencia con GPT-6-luna se recomienda
configurar explícitamente **`AZURE_ADVENTURE_REASONING_EFFORT=none`** y margen
0 inicialmente. No se infiere el esfuerzo por el alias del despliegue ni se
envía por defecto un valor que otro modelo podría rechazar. Si se decide usar
razonamiento, reservar un margen acorde a su consumo y cuota; un presupuesto
pequeño puede agotarse antes de producir JSON visible. Las respuestas
truncadas (`finish_reason:"length"`) se rechazan y no generan borradores,
incluso con este modelo. No se reintenta con GPT-4o ni con una aventura falsa.

Fuentes oficiales:
[modelos de razonamiento y Chat Completions](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/reasoning)
y [Azure OpenAI v1](https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle).

Sin configuración devuelve **503** con `code:"generation_not_configured"`;
no crea una aventura falsa. Errores, timeout, JSON mal formado o truncamiento
del proveedor: **502**, `generation_provider_failed`. JSON que incumple el
contrato: **502**, `generation_invalid_output`. No se guardan resultados
parciales ni detalles privados del proveedor. Datos de solicitud inválidos:
**400**. Sin sesión parental: **403**; sin autenticación habitual: **401**.
Una cuota persistente del proveedor devuelve **503**, `generation_provider_throttled`;
agotamiento del plazo global: **504**, `generation_timeout`.

Generación limitada a **3 solicitudes por principal cada 15 minutos**;
excederla devuelve **429**. También cuentan los intentos fallidos. El limitador
actual es por proceso; un despliegue con varias réplicas requerirá un almacén
de cuotas distribuido para mantener un límite global.
Las peticiones al proveedor se serializan por proceso, con hasta tres intentos
ante **429**, respetando `Retry-After` (segundos o fecha) y encabezados de
milisegundos. Una espera solicitada mayor de 120 segundos produce error explícito.
Timeout: 60 segundos por petición y **15 minutos para toda la generación**,
incluidas colas y esperas; respuesta por lote limitada a 50 KB antes de
parsear y contenido JSON a 40.000 caracteres. No se guarda ningún borrador hasta
completar y validar narrativa y todos los lotes. **4 materias × 10 + final**
requiere 15 peticiones (narrativa + 14 lotes), no una respuesta gigante.
Con cuotas bajas y otros consumidores puede tardar varios minutos o fallar:
las pruebas mock no garantizan capacidad ni latencia. Usar tareas asíncronas
para evitar mantener esa conexión HTTP; el endpoint síncrono legado sigue
expuesto al timeout del proxy. Debe verificarse capacidad en el entorno real.
Validación estricta de
propiedades, tipos, cantidad, materias, orden de patrones, opciones únicas,
soluciones incluidas en opciones y permutaciones completas para `ordering`.
Se rechazan prompts duplicados, enlaces, HTML, bloques de código y caracteres
de control peligrosos. Textos y colecciones tienen límites individuales.

El prompt incluye **todo** `iconGallery` con nombres y categorías, no solo
emoji, y pide coherencia con historia y retos. `route.icon`, iconos de cada
parada y cada referencia `visual` se validan mediante
`iconGallery.map(entry => entry.icon)`. Opciones de texto siguen siendo texto;
las opciones compuestas únicamente de iconos deben existir en el catálogo.
No se aceptan imágenes externas, URLs, HTML ni SVG.

## Veinte patrones pedagógicos, tres componentes interactivos

Son **cinco patrones distinguibles por materia**, no veinte mecánicas visuales
nuevas. Reutilizan únicamente los componentes ya soportados:
`multiple_choice`, `math_visual`, `ordering`.

| Materia | Patrones (componente) |
| --- | --- |
| Matemáticas | Contar colecciones (`math_visual`); componer cantidades/grupos (`math_visual`); comparar magnitudes (`multiple_choice`); ordenar secuencias numéricas (`ordering`); resolver problemas de reparto/cambio (`multiple_choice`) |
| Lectura | Comprensión literal (`multiple_choice`); sonidos/sílabas/familias (`multiple_choice`); construir oración (`ordering`); inferir causa/intención (`multiple_choice`); ordenar sucesos de un relato (`ordering`) |
| Inglés | Vocabulario contextual (`multiple_choice`); significado de expresiones (`multiple_choice`); construir oración inglesa (`ordering`); diálogo cotidiano (`multiple_choice`); comprensión de texto inglés (`multiple_choice`) |
| Ciencias | Observar propiedades (`multiple_choice`); clasificar según criterio (`multiple_choice`); ordenar ciclo con inicio explícito (`ordering`); predecir mediante evidencia (`multiple_choice`); cuidado ambiental seguro (`multiple_choice`) |

Para cinco retos se usan los cinco patrones una vez; para diez, se repiten con
contenido distinto. El prompt adapta nivel 1 (cantidades pequeñas y primeros
lectores), 2 (lectura inicial independiente, sumas/restas y secuencias) y
3 (inferencias, multiplicación/reparto y razonamiento). La validación garantiza
estructura y asignación de patrones, **no corrección semántica perfecta**,
edad pedagógica exacta, coherencia artística ni ausencia de sesgos. Cada reto
incluye una pista generada específica y distinta, de hasta 150 caracteres.
Se rechazan pistas que contienen literalmente la solución; esa comprobación
no detecta todas las insinuaciones semánticas. La revisión
adulta sigue siendo imprescindible; el servidor registra su confirmación, no
puede comprobar que realmente se haya realizado. No hay moderación semántica
automática adicional específica para esta generación.

## Juego, persistencia y privacidad

Las aventuras publicadas usan el mismo Store (`LocalFileStore` o `CosmosStore`),
partición familiar, transacciones de intentos, XP y estrellas que las
existentes. Las partidas generadas mantienen el **nivel de su aventura**.
El backend exige que el nivel del perfil coincida al iniciar o reanudar una
aventura generada, no solo la interfaz. Las partidas conservan su nivel; pueden reanudarse,
completarse y reiniciarse sin volver a conceder la misma estrella.
La resolución de actividades para voz también admite las aventuras persistidas,
conservando consentimiento y preferencias existentes.

Las soluciones completas y explicaciones se entregan en el borrador parental
para su revisión. Catálogo y actividades activas omiten `answer` y `explanation`.
**Tras una respuesta correcta**, Coco devuelve la explicación aprobada como
`message`, igual que en las aventuras existentes; es la excepción pedagógica
explícita al ocultamiento previo de soluciones. Las pistas específicas se
muestran al adulto, se persisten y se entregan en el juego. Los
prompts y opciones necesariamente contienen información para resolver el
reto; no se garantiza detectar una solución insinuada semánticamente en
texto generado. No se modifica el contenido pedagógico de aventuras previas.

Pruebas enfocadas: `npm run test -w @coco/api -- src/adventure-drafts.test.ts`
(proveedor mock, sin llamadas a Azure). Cubren permisos, cuerpo estricto,
catálogo en prompt, referencias inseguras, errores/configuración, rate limit,
persistencia, publicación concurrente/idempotente, nivel, reanudación,
progreso, final, reinicio, conversación, voz y exclusión de soluciones.
También cubren 202 sin esperar Azure, polling protegido, caducidad/renovación
parental, persistencia de éxito/error, recuperación de tareas queued y leases
expirados tras reinicio, y ausencia de duplicados.
Los mocks comprueban específicamente Azure v1, `model:"gpt-5.6-luna"`,
`max_completion_tokens` sin `max_tokens`, esfuerzo configurable y margen
adicional de razonamiento. No sustituyen una prueba del modelo desplegado.
También comprueban `model:"gpt-6-luna"` con identidad administrada de producción,
scope correcto, renovación/reutilización del token, autenticación local sin
claves, ausencia de fallback a clave ante errores y rechazo de clave en producción.
