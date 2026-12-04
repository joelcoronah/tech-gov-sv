# Prompt 02 — Implementación

Herramienta: Cursor, modelo Grok 4.7. Skill: `subagent-driven-development`.

## Texto del prompt

Usa la skill de implementación que indica el plan: `subagent-driven-development` si está instalada; si no, `executing-plans`.

## Dónde trabajar
La carpeta de la prueba abierta en Cursor ES la raíz del repositorio. No crees otra carpeta adentro.
El plan está en `ia/planes/2026-12-04-catalogo-productos-upc.md`.
Guarda este prompt en `ia/prompts/02-implementacion.md`.

## Primero: actualiza el plan. Todavía no escribas código de la aplicación.

Hay dos decisiones nuevas. Escríbelas en el plan, en «Decisiones de dato», en el modelo físico, en `LoadService.run` y en las tareas 2, 3 y 6. No reabras las demás decisiones del plan.

### 1. La segunda carga no pisa el CRUD
Reemplaza la viñeta que dice que volver a cargar deja el catálogo igual al archivo y que una edición del Front se pierde.

Queda así:
- Por cada producto canónico del CSV: si no existe ninguna fila en `products` con ese `upc_code`, se inserta. Si ya existe, activa o con baja lógica, se deja igual.
- No se actualizan descripción, clasificación, fechas ni actores de un producto que ya está.
- No se borran productos que están en la base y no están en el CSV.
- `product_load_rows` sí se reemplaza en cada corrida por las 120 filas del archivo. Es el registro de la carga, no el catálogo.
- Los dos usuarios de prueba sí se vuelven a dejar con la contraseña y el rol documentados.

En `LoadService.run`, cambia «inserta, actualiza o deja igual» por esa regla. `productsUpdated` queda en 0 en la segunda corrida del mismo archivo. Un producto existente, aunque esté dado de baja, cuenta como `productsUnchanged`, no como insertado.

### 2. La baja es lógica, no un borrado de la fila
Agrega a `products`:
- `deleted_at timestamptz` null. Null significa activo.

`DELETE /products/:id` sigue siendo la ruta, solo admin, y responde 204. No borra la fila: escribe `deleted_at` con la hora UTC, y actualiza `updated_date` y `modified_by` con el username del token.
Si el id no existe o ya está dado de baja: 404 `{ "message": "El producto no existe" }`.
Manager: 403.

Las consultas de la API (`GET /products`, `GET /products/:id`, `PATCH /products/:id`) solo ven productos con `deleted_at` null. Un producto dado de baja responde 404 en detalle y en edición.
No expongas `deleted_at` en `ProductResponse`.
No agregues pantalla ni endpoint para restaurar.

Unicidad: `upc_code` es único en toda la tabla, incluidas las filas con `deleted_at`. Un UPC dado de baja sigue ocupado. Crear o cambiar un producto a ese UPC responde 409 `{ "message": "El código UPC ya existe" }`.

La carga mira todas las filas de `products`, también las dadas de baja. Si el UPC está ahí, no inserta otro y no limpia `deleted_at`. Así un producto del CSV que el admin borró no reaparece al correr `npm run load`.

En el Front, la confirmación sigue siendo `window.confirm('¿Eliminar este producto?')`. Al confirmar, el producto desaparece del listado. No hay papelera.

Agrega esta diferencia en la tabla de desvíos, para la defensa:
- Qué pedía el PDF: eliminar un producto. No dice si la fila se borra.
- Qué decidimos: baja lógica con `deleted_at`. La ruta sigue siendo `DELETE /products/:id` y responde 204.
- Por qué: la fila queda como constancia, y una nueva `npm run load` no revive lo que el admin quitó del catálogo.
- Cómo lo explicamos: “Eliminar lo saca del catálogo. La fila se conserva marcada, así la carga no la vuelve a meter.”

Las pruebas e2e que crean un producto y lo dan de baja no pueden reutilizar el mismo UPC en la siguiente corrida, porque ese código sigue ocupado. En la preparación de esa prueba, borra físicamente solo esa fila de prueba, o usa un UPC de 12 dígitos distinto en cada corrida. Eso no cambia la baja de la API.

Haz un commit solo con el plan y este prompt:
`docs(plan): no pisar el CRUD en la recarga y usar baja logica`

## Después: arranca la implementación
Empieza por la tarea 1 del plan ya corregido y sigue el orden de las tareas.
Un commit por tarea, Conventional Commits, en español, una línea. No alteres commits existentes.
No hagas push dentro de cada tarea. La entrega es el repo público: el push tiene que estar hecho antes de las 22:00, hora de El Salvador.

No esperes a las 17:30 del calendario. Ese horario no es una hora de inicio obligatoria.

Prioriza HU-01 a HU-04. La tarea 11 (HU-E2) solo si la tarea 10 ya está commiteada antes de las 21:10, hora de El Salvador.
