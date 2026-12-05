# Catálogo de Productos UPC

Aplicación full-stack para cargar, consultar y administrar un catálogo de productos identificados por código UPC a partir de `data/productos.csv`.

- **Backend:** NestJS 12 + TypeORM 0.3 + PostgreSQL 16 (puerto `3000`).
- **Frontend:** Next.js 16 (App Router + Tailwind CSS, puerto `3001`).
- **Autenticación y roles:** JWT HS256 firmado y validado solo en la API, con rol `admin` (CRUD completo) y rol `manager` (solo lectura).

## Estructura del repositorio

| Ruta | Contenido |
|---|---|
| `backend/` | API REST en NestJS (`Dockerfile` multi-stage), migración TypeORM, comando de carga `npm run load` y pruebas |
| `frontend/` | Interfaz web en Next.js (login, listado, detalle, creación, edición y baja) |
| `data/productos.csv` | Fuente oficial de 120 filas de datos para la carga inicial |
| `docker-compose.yml` | PostgreSQL 16 (`db`), API NestJS (`api` en puerto `3000` con healthcheck en `GET /health`) y Adminer opcional (`--profile tools`) |
| `.env.example` | Plantilla de variables de entorno de la raíz (PostgreSQL y API) |
| `frontend/.env.example` | Plantilla de variables de entorno del Front |
| `ia/` | Trazabilidad de uso de IA (`README.md`, `prompts/` y `planes/`) |
| `PruebaTecnica_Productos_UPC.pdf` | Enunciado original de la prueba técnica |

## Requisitos

- **Node.js 22 LTS** (el enunciado acepta 20 o 22 LTS; el proyecto fue probado con Node 22).
- **Docker** y **Docker Compose**.

## 1. Configurar variables de entorno

Copia la plantilla de la raíz a `.env`. El archivo `.env` no está versionado en git (`.gitignore`); `.env.example` incluye los valores locales listos para la prueba, incluido `JWT_SECRET=cambia-este-secreto`:

```bash
cp .env.example .env
```

Opcionalmente, crea también el `.env` del Front (si se omite, el Front apunta por defecto a `http://localhost:3000`):

```bash
cp frontend/.env.example frontend/.env
```

> Todos los comandos de `backend/` leen el `.env` de la raíz del repositorio (`../.env`).

## 2. Levantar PostgreSQL y la API con Docker Compose

Desde la raíz del repositorio puedes levantar PostgreSQL (`db`) y la API NestJS (`api`) juntos:

```bash
docker compose up -d --build
docker compose ps          # "db" y "api" deben aparecer como (healthy)
```

La API queda disponible en `http://localhost:3000` con healthcheck en `GET /health` (`200 { "status": "ok", "database": "up" }`):

```bash
curl http://localhost:3000/health
```

Si prefieres desarrollar la API directamente en el host (sin contenedor `api`), levanta únicamente PostgreSQL:

```bash
docker compose up -d db
docker compose ps          # el servicio "db" debe aparecer como (healthy)
```

Probar la conexión a PostgreSQL:

```bash
docker exec -it prueba-upc-db psql -U prueba -d productos_upc -c "select 1"
```

Cadena de conexión local: `postgresql://prueba:prueba123@localhost:5432/productos_upc`. Dentro del contenedor `db`, `data/productos.csv` está montado en `/data/productos.csv` en modo de solo lectura (y en `/app/data/productos.csv` dentro del contenedor `api`).

### Opcional: Adminer (cliente web)

```bash
docker compose --profile tools up -d
```

Abre `http://localhost:8080`. Usa sistema **PostgreSQL**, servidor `db`, usuario `prueba`, contraseña `prueba123` y base `productos_upc`.

### Reiniciar la base de datos desde cero

```bash
docker compose down -v     # elimina los contenedores y el volumen pgdata
```

## 3. Instalar dependencias y migrar

Instala las dependencias del Front (siempre corre en el host) y, si vas a ejecutar la API o las pruebas en el host, también las de `backend/`:

```bash
cd backend && npm install
cd ../frontend && npm install
```

El esquema se crea exclusivamente mediante migraciones de TypeORM (`synchronize: false`, `migrationsRun: true`). La migración `InitCatalog1764900000000` se ejecuta automáticamente al arrancar la API (tanto en Docker como en local) y también al correr la carga. Si deseas aplicarla de forma explícita antes en local, ejecuta dentro de `backend/`:

```bash
npm run migration:run
```

## 4. Carga inicial idempotente

Con Docker Compose (`api` levantado):

```bash
docker compose exec api node dist/load/main.js
```

En modo desarrollo local (desde `backend/`):

```bash
npm run load
```

El comando lee `../data/productos.csv` (`/app/data/productos.csv` dentro del contenedor `api`), guarda las 120 filas originales en `product_load_rows`, pobla `categories`, `subcategories`, `products` y `users`, e imprime el resumen en JSON en consola.

Volver a ejecutar la carga (`docker compose exec api node dist/load/main.js` o `npm run load`) es seguro e idempotente:

- No duplica productos.
- No pisa ediciones hechas desde el CRUD ni elimina productos creados desde la API.
- No revive productos dados de baja lógica (`deleted_at` se conserva).
- Reemplaza el contenido de `product_load_rows` por las 120 filas del archivo (siempre 120 filas, nunca 240).
- Restablece los dos usuarios de prueba con sus contraseñas y roles documentados.

## 5. Arrancar la API en modo desarrollo local (opcional)

Si ya levantaste `db` y `api` con `docker compose up -d --build`, la API ya escucha en `http://localhost:3000` (no ejecutes `start:dev` en paralelo en el mismo puerto).

Si levantaste solo `docker compose up -d db` para correr la API en el host, ejecuta desde `backend/`:

```bash
npm run start:dev
```

La API escucha en `http://localhost:3000`.

## 6. Arrancar el Front (en el host)

El Front corre en el host en el puerto `3001`, tanto contra la API en Docker como contra la API en local. Desde `frontend/`:

```bash
npm run dev
```

El Front escucha en `http://localhost:3001`.

## Variables de entorno

Los archivos `.env` locales (raíz y `frontend/.env`) están ignorados en `.gitignore`. **No existe `NEXT_PUBLIC_JWT_SECRET`**: el secreto de firma vive exclusivamente en la API.

| Archivo | Variable | Valor de ejemplo | Uso |
|---|---|---|---|
| `.env` | `POSTGRES_DB` | `productos_upc` | Nombre de la base en PostgreSQL (`docker-compose.yml`) |
| `.env` | `POSTGRES_USER` | `prueba` | Usuario de PostgreSQL |
| `.env` | `POSTGRES_PASSWORD` | `prueba123` | Contraseña de PostgreSQL |
| `.env` | `POSTGRES_PORT` | `5432` | Puerto expuesto de PostgreSQL |
| `.env` | `DATABASE_URL` | `postgresql://prueba:prueba123@localhost:5432/productos_upc` | Cadena de conexión de TypeORM en la API y la carga |
| `.env` | `JWT_SECRET` | `cambia-este-secreto` | Secreto HS256 solo en el servidor NestJS |
| `.env` | `JWT_EXPIRES_IN` | `1h` | Tiempo de expiración del token JWT |
| `.env` | `API_PORT` | `3000` | Puerto HTTP de la API NestJS |
| `.env` | `CORS_ORIGIN` | `http://localhost:3001` | Único origen permitido por CORS |
| `frontend/.env` | `NEXT_PUBLIC_API_URL` | `http://localhost:3000` | URL base de la API para el Front (opcional; usa este valor por defecto) |

## Ejemplos de uso de la API

### Inicio de sesión

```http
POST /auth/login
Content-Type: application/json

{"username":"admin@prueba.local","password":"Admin123!"}
```

Responde `200 OK` con `{ "accessToken": "<jwt>" }`. Ante usuario inexistente o contraseña incorrecta responde siempre `401` con `{ "message": "Credenciales inválidas" }`.

### Consulta autenticada

```http
GET /products
Authorization: Bearer <accessToken>
```

### Endpoints implementados

| Método | Ruta | Token | Rol | Respuesta | Frente a la sección 9 del PDF |
|---|---|---|---|---|---|
| `POST` | `/auth/login` | No | — | `200 { accessToken }` o `401` | **Difiere.** El PDF pide `GET` con query params y header `X-Jwt-Secret` |
| `GET` | `/products` | Bearer | `admin`, `manager` | `200 ProductResponse[]` | Igual en ruta, roles y token en Bearer |
| `GET` | `/products/:id` | Bearer | `admin`, `manager` | `200` o `404` | Igual, con token en Bearer |
| `POST` | `/products` | Bearer | `admin` | `201`, `400` o `409` (`manager`: `403`) | **Difiere.** El token va en `Authorization: Bearer`, no en el body |
| `PATCH` | `/products/:id` | Bearer | `admin` | `200`, `400`, `404` o `409` (`manager`: `403`) | **Difiere.** Solo `PATCH` (no `PUT`) y token en Bearer |
| `DELETE` | `/products/:id` | Bearer | `admin` | `204` (baja lógica) o `404` (`manager`: `403`) | **Difiere.** El PDF pide `GET /products/:id/delete`; aquí marca `deleted_at` |
| `GET` | `/categories` | Bearer | `admin`, `manager` | `200 CategoryResponse[]` | Igual |
| `GET` | `/categories/:categoryCode/subcategories` | Bearer | `admin`, `manager` | `200` o `404` | Igual |
| `GET` | `/health` | No | — | `200 { "status": "ok", "database": "up" }` o `503 { "status": "error", "database": "down" }` | Extra (**HU-E2**); usado como healthcheck del servicio `api` en Docker |

No se implementan `GET /auth/login`, `PUT /products/:id`, `GET /products/:id/delete` ni `POST /load`.

## Credenciales de prueba

La carga inicial (`npm run load`) crea o restablece estos dos usuarios con contraseña hasheada mediante `bcryptjs` (costo 10) en `users.password_hash`:

| Usuario | Contraseña | Rol | Permisos |
|---|---|---|---|
| `admin@prueba.local` | `Admin123!` | `admin` | CRUD completo (`GET`, `POST`, `PATCH`, `DELETE`) |
| `manager@prueba.local` | `Manager123!` | `manager` | Solo lectura (`GET`); los intentos de escritura devuelven `403` |

## Resumen esperado de la carga

Resultado al procesar las 120 filas de datos de `data/productos.csv`:

| Concepto | Cantidad / detalle |
|---|---|
| Filas leídas y filas crudas (`product_load_rows`) | `120` |
| Categorías | `5`: `BEB`, `LAC`, `LIM`, `PAN`, `SNK` |
| Subcategorías | `17`: `BEB-AGU`, `BEB-ENE`, `BEB-GAS`, `BEB-JUG`, `LAC-LEC`, `LAC-QUE`, `LAC-YOG`, `LIM-DES`, `LIM-DET`, `LIM-PAP`, `PAN-DUL`, `PAN-MOL`, `PAN-TOR`, `SNK-DUL`, `SNK-GAL`, `SNK-NUE`, `SNK-PAP` |
| Productos en catálogo (`products`) | `112` |
| Duplicado exacto | `1` (segunda aparición del Id `2`) |
| Conflicto de UPC | `1` (`731135748917`: gana el Id `9`, se reporta el Id `101`) |
| Filas inválidas | `6` (detalladas abajo) |
| Notas de limpieza (`4` en total) | `reconstructed`: `1`, `upcTrimmed`: `1`, `categoryNormalized`: `1`, `dateNormalized`: `1` |
| Usuarios listos | `admin@prueba.local`, `manager@prueba.local` |

### Filas inválidas (línea 1 = encabezado)

| Línea | Id origen | Razón |
|---|---|---|
| 39 | 104 | `invalid_upc` (`4.24E+11`) |
| 45 | 105 | `invalid_upc` (`32871O122691`) |
| 81 | 112 | `subcategory_category_mismatch` (`BEB` / `LAC-LEC`) |
| 86 | 113 | `missing_category` |
| 91 | 114 | `missing_subcategory` |
| 101 | 115 | `invalid_date` (`2026-02-30T10:00:00Z`) |

### Primera ejecución vs. segunda ejecución

- **Primera corrida** (catálogo vacío): `productsInserted: 112`, `productsUpdated: 0`, `productsUnchanged: 0`, `rawStored: 120`.
- **Segunda corrida** (mismo archivo): `productsInserted: 0`, `productsUpdated: 0`, `productsUnchanged: 112`, y `product_load_rows` permanece en `120` filas.

## Pruebas automatizadas y cobertura de extras

Desde `backend/` (con PostgreSQL levantado para `test:e2e`):

```bash
npm test          # pruebas unitarias (Vitest)
npm run test:e2e  # pruebas de integración contra PostgreSQL (Vitest + Supertest)
```

- **HU-E1 (cubierto):** `npm test` y `npm run test:e2e` validan reglas de limpieza/carga del CSV, esquema de base de datos, campos obligatorios, unicidad de `upcCode` (incluyendo filas dadas de baja), auditoría en servidor, login JWT y autorización por roles (`401`/`403`).
- **HU-E3 (cubierto):** el formulario de alta y edición en el Front implementa select dependiente de categoría y subcategoría; al cambiar la categoría consulta `GET /categories/:categoryCode/subcategories` y limpia la subcategoría seleccionada.
- **HU-E2 (cubierto):** endpoint público `GET /health` que verifica PostgreSQL con `SELECT 1` (`200 { "status": "ok", "database": "up" }` o `503 { "status": "error", "database": "down" }`) y servicio `api` Dockerizado con healthcheck en `docker-compose.yml` (puerto `3000`), manteniendo el Front en el host en el puerto `3001`.

## Supuestos y decisiones

### Desvíos respecto del PDF

El criterio adoptado fue priorizar la integridad de datos y la seguridad cuando una nota del enunciado entraba en conflicto con el propio CSV o con buenas prácticas técnicas:

| Qué pedía el PDF | Qué decidimos | Motivo |
|---|---|---|
| UPC numérico de 12 dígitos | `varchar(12)` con 11 o 12 dígitos, sin rellenar ceros | Un número elimina ceros a la izquierda y funde `010433218194` (Id 102) con `10433218194` (Id 103); `4.24E+11` es irrecuperable |
| `Id` del CSV como identificador | `products.id` entero identidad; `source_id` texto no único | En el CSV el Id `2` está duplicado y el Id `50` corresponde a dos productos distintos |
| Cargar todas las filas tal cual al catálogo | 120 filas crudas en `product_load_rows`; 112 válidas en `products` | Preserva la fuente oficial sin contaminar el catálogo con fechas imposibles o UPC corruptos |
| Línea 116 (Id 118) por parseo ingenuo | Reconstrucción acotada con nota `reconstructed` | La coma sin comillas parte `"Cereal Maíz Azucarado 500g, Pack 2"`, pero el resto de columnas alinea exactamente con UPC, clasificación y fechas ISO |
| Códigos `lac` / `lac-yog` en minúsculas | `trim` y mayúsculas (`LAC` / `LAC-YOG`) | Evita duplicar la categoría y la subcategoría frente al resto del archivo |
| `GET /auth/login?username&password` y `X-Jwt-Secret` desde el Front | `POST /auth/login` con body JSON; secreto solo en `.env` de la API | Evita exponer contraseñas en URLs/logs y evita que el cliente firme tokens con su propio secreto (`X-Jwt-Secret` se ignora) |
| Token JWT sin expiración | Expiración de `1h` (`JWT_EXPIRES_IN`) | Sin lista de revocación, un token eterno en `localStorage` no se puede invalidar |
| Token en el body (`token`) en escrituras | `Authorization: Bearer` en todas las rutas | Unifica el contrato HTTP y evita mezclar credenciales con el payload (`token` en body se ignora) |
| `GET /products/:id/delete` | `DELETE /products/:id` → `204` | `GET` debe ser seguro e idempotente; la ruta `GET .../delete` no existe |
| Eliminación sin precisar si es física o lógica | Baja lógica con `deleted_at` (UTC) y actualización de `updated_date`/`modified_by` | Retira el producto de las consultas, deja constancia y evita que una nueva carga lo reviva; el `upc_code` sigue reservado |
| Recarga del CSV frente a cambios del CRUD | `npm run load` inserta solo UPC inexistentes | No sobrescribe ediciones hechas en el Front ni limpia `deleted_at` ni borra productos creados desde la API |
| Contraseñas legibles en base de datos | Hash `bcryptjs` (costo 10) en `password_hash` | Evita almacenar credenciales en texto claro; las credenciales de prueba se documentan en este README |
| `401` revelando si falló usuario o contraseña | Siempre `401 { "message": "Credenciales inválidas" }` | Evita enumeración de usuarios (se ejecuta comparación bcrypt fija cuando el usuario no existe) |
| Error `500` con detalle técnico al cliente | `500 { "message": "Error interno del servidor" }` | Evita filtrar trazas, SQL o rutas internas; el stack queda solo en el log de Nest |
| CORS abierto a cualquier origen | Restringido a `http://localhost:3001` (`CORS_ORIGIN`) | Acota el acceso cross-origin únicamente al Front local |
| Validar UPC duplicado descargando el listado en el Front | Unicidad en BD y `409 { "message": "El código UPC ya existe" }` en API | Evita condiciones de carrera y descargas innecesarias; el Front pinta el 409 junto al campo UPC |
| El Front envía `DateAdded`, `AddedBy`, `UpdatedDate` y `ModifiedBy` | La API los asigna en el servidor (la carga conserva los del CSV) | Impide falsear la auditoría; campos extra del body se ignoran (`whitelist: true`) |
| `POST /load` sin token | Comando `npm run load` en `backend/` | Evita exponer una escritura masiva sin autenticación |
| `PUT` o `PATCH` para editar | Solo `PATCH /products/:id` | Deja explícito que no se reemplazan el id ni la auditoría de alta |
| HU-E1 al final, HU-E3 como extra | Pruebas de reglas, login y roles integradas desde el inicio; select dependiente incluido en el formulario | Asegura las validaciones críticas y el criterio de pertenencia categoría/subcategoría dentro del alcance obligatorio |
| Subir `.env` al repositorio | `.env` fuera de git; `.env.example` versionado | Mantiene buenas prácticas de secretos permitiendo levantar el entorno con un `cp` |

### Decisiones clave sobre los datos y el Front

- **Reconstrucción de línea 116 (Id 118):** solo aplica cuando la línea produce 10 campos, el campo 2 coincide con `Pack <n>`, el campo 3 es un UPC válido de 11–12 dígitos y los campos siguientes coinciden con códigos y fechas ISO. Cualquier otra fila de ancho distinto se marca `invalid` / `unparsed_columns`.
- **Empate de UPC (`731135748917`):** gana la primera fila válida del archivo (Id `9`, `Jugo de Naranja 1L Pack 6`). El Id `101` (`Jugo de Naranja Natural 1L`) se registra en `product_load_rows` como `duplicate_upc_conflict` y no modifica ni fusiona el producto existente.
- **Fechas no ISO:** `15/03/2026 10:00` (Id `116`) se normaliza a `2026-03-15T10:00:00Z` (`date_normalized`) porque `15` solo puede ser día y la hora sin zona se toma como UTC. Si el primer número fuese `12` o menor (ambiguo) o la fecha no existiera en calendario (`2026-02-30` en Id `115`), la fila queda `invalid_date`.
- **Descripción vacía:** está permitida tanto en la carga (Id `111`) como en el alta/edición de la API; en el Front se presenta como `Sin descripción`.
- **Clasificación normalizada:** el CSV no incluye nombres descriptivos para categorías ni subcategorías, por lo que `name` se guarda igual que `code` sin inventar etiquetas. La relación física es `categories` (1—N) `subcategories` (1—N) `products`, sin duplicar `category_code` en `products`.
- **Sesión y fechas en el Front:** la sesión se guarda en `localStorage` bajo la clave `accessToken` (como indica el enunciado), sin exponer `JWT_SECRET` en el navegador. Las fechas llegan en UTC ISO 8601 sin milisegundos (`YYYY-MM-DDTHH:mm:ssZ`) y se muestran tal cual, sin conversión a zona horaria local.
