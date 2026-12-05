# Uso de IA en el proyecto

Este documento deja trazabilidad de las herramientas, prompts, decisiones aceptadas, ajustes realizados durante la implementación y opciones descartadas.

## Herramienta, modelo y skills

- **Herramienta:** Cursor
- **Modelo:** Grok 4.7
- **Skills utilizadas:**
  - `brainstorming` y `writing-plans`: contraste del enunciado (`PruebaTecnica_Productos_UPC.pdf`) contra los datos reales de `data/productos.csv` y redacción del plan técnico antes de escribir código.
  - `subagent-driven-development`: implementación incremental por tareas con revisión independiente de cumplimiento del plan y calidad tras cada tarea.

## Artefactos de trazabilidad

- `ia/prompts/01-plan.md`: prompt inicial de análisis del PDF y del CSV, fijación de criterios técnicos y redacción del plan sin generar código de aplicación.
- `ia/prompts/02-implementacion.md`: incorporación de dos reglas adicionales antes de implementar (recarga idempotente que no pisa el CRUD y baja lógica con `deleted_at`) e inicio de la ejecución tarea por tarea.
- `ia/planes/2026-12-04-catalogo-productos-upc.md`: plan técnico completo con arquitectura, modelo físico, reglas de limpieza, contratos de API, pantallas del Front, tabla de desvíos frente al PDF y desglose por tareas.

## Qué se aceptó

- **Enfoque 3 del plan:** tabla cruda `product_load_rows` para conservar las 120 filas de la fuente oficial + catálogo normalizado (`categories` 1—N `subcategories` 1—N `products`) + comando CLI `npm run load` + autenticación JWT HS256 exclusivamente en el servidor.
- **Todos los desvíos técnicos documentados respecto del PDF:** UPC como `varchar(12)` de 11–12 dígitos sin rellenar ceros, llave sustituta `products.id` con `source_id` no único, `POST /auth/login`, secreto JWT solo en `.env` de la API, expiración de `1h`, `Authorization: Bearer` en todas las operaciones, `DELETE /products/:id`, contraseñas hasheadas con `bcryptjs` (costo 10), respuestas genéricas en `401` y `500`, CORS restringido a `http://localhost:3001`, unicidad de UPC garantizada en base de datos y API (`409`), fechas y actores de auditoría asignados por el servidor y edición únicamente por `PATCH`.
- **Las dos reglas incorporadas en el prompt 02:**
  1. Volver a correr `npm run load` inserta únicamente UPC inexistentes en `products` y no pisa ediciones, no borra registros creados por la API ni revive bajas lógicas (solo reemplaza `product_load_rows` y restablece los dos usuarios de prueba).
  2. `DELETE /products/:id` realiza baja lógica mediante `deleted_at` (UTC), manteniendo ocupado el `upc_code` en toda la tabla y ocultando los registros dados de baja en consultas y edición.

## Qué se modificó durante la implementación (y por qué)

1. **Runner de pruebas (`Vitest` en lugar de `Jest`):** el plan asumía Jest como runner predeterminado de Nest, pero `@nestjs/cli@12` genera el proyecto en modo ESM nativo sobre Vitest (`vitest` 4.1.2 + `supertest`). Se decidió conservar Vitest para respetar el scaffold nativo ESM y evitar instalar un segundo runner con fricciones de importación.
2. **Validación de prefijo categoría-subcategoría en la carga (`buildCatalogPlan`):** durante la revisión de la tarea 3 se reforzó `buildCatalogPlan` para exigir que `subCategoryCode` comience con `${categoryCode}-`, evitando aceptar una pareja inconsistente incluso si ese código de subcategoría no se había visto en filas anteriores.
3. **Reactivación de rutas en Next.js 16.5 (`cacheComponents: true` / `<Activity>`):** durante la verificación en navegador de la tarea 9 se comprobó que Next.js 16.5 mantiene instancias ocultas de páginas al navegar del lado del cliente. Para evitar perder el aviso `Producto guardado` o conservar valores previos al reabrir `/products/new` o el detalle, se movió el mensaje flash a un store reactivo con `useSyncExternalStore` (`use-catalog-flash.ts`) y se agregó limpieza del estado del formulario y del indicador de borrado al ocultarse la ruta.
4. **Versionado de `.env` local:** frente a la sugerencia inicial del prompt 01 de poder incluir un `.env` local en el repo, en el plan y en la implementación se cerró mantener `.env` fuera de git (ignorado en `.gitignore`) y versionar `.env.example` y `frontend/.env.example` con los valores locales de prueba.

## Qué se descartó (y por qué)

- **Enfoque 1 (seguir el PDF al pie de la letra):** descartado por defectos de integridad y seguridad. Guardar `UpcCode` como numérico pierde el cero inicial de `010433218194` y lo fusiona con `10433218194`; `GET /auth/login`, `X-Jwt-Secret` enviado por el Front, tokens sin expiración, `token` en el body, `GET /products/:id/delete`, contraseñas legibles, CORS abierto, stack traces en `500` y validar unicidad descargando todo el listado en el cliente son prácticas inseguras o frágiles.
- **Enfoque 2 (una sola tabla con el `Id` del CSV como llave y omisión silenciosa de filas inválidas):** descartado porque en `data/productos.csv` el Id `2` está repetido y el Id `50` corresponde a dos productos distintos, y descartar filas en silencio pierde la trazabilidad de la fuente oficial.
- **`POST /load` anónimo, `PUT /products/:id` y papelera/restauración de bajas lógicas:** descartados según el diseño acordado (`POST /load` sin autenticación abriría una escritura masiva pública; `PATCH` refleja mejor que id y auditoría de alta no se reemplazan; la baja lógica solo requiere retirar el producto del catálogo y evitar que una recarga lo restaure).

## Estado de historias extra

- **HU-E1 (pruebas automatizadas):** cubierto en `backend/` mediante `npm test` (pruebas unitarias) y `npm run test:e2e` (pruebas de integración contra PostgreSQL), validando reglas de limpieza/carga, campos obligatorios, UPC único, login y roles.
- **HU-E3 (select dependiente categoría → subcategoría):** cubierto en el formulario de creación y edición de productos (`ProductForm`), recargando subcategorías al cambiar categoría y limpiando la selección previa.
- **HU-E2 (endpoint de salud y Dockerización de la API):** cubierto mediante `GET /health` público que verifica PostgreSQL con `SELECT 1` (`200 { "status": "ok", "database": "up" }` o `503 { "status": "error", "database": "down" }`) y el servicio `api` con healthcheck en `docker-compose.yml` (puerto `3000`), manteniendo el Front en el host en el puerto `3001`.
