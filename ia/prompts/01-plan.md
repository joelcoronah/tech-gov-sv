# Prompt 01 — Plan

Herramienta: Cursor, modelo Grok 4.7. Skills pedidas: `brainstorming` y después `writing-plans`. No se escribió código de la aplicación en este paso.

## Texto del prompt

Usa las skills instaladas `brainstorming` y `writing-plans`, en ese orden. No escribas código de la aplicación. Este paso es solo el plan.

## Dónde va el repo
La carpeta de la prueba que ya tengo abierta ES la raíz del repositorio. No crees otra carpeta adentro para el repo.

Dentro de esa misma carpeta van:
- `backend/` (NestJS)
- `frontend/` (Next.js)
- `ia/` (obligatoria en la raíz: `README.md`, `prompts/`, `planes/`)
- `data/productos.csv` (ya está)
- `docker-compose.yml` (ya está, se puede extender)
- `.env.example` (ya está)

Guarda el plan en `ia/planes/2026-12-04-catalogo-productos-upc.md`.
Guarda este prompt en `ia/prompts/01-plan.md`.

## Criterio de decisión
Las decisiones las tomamos nosotros. Si el PDF contradice una buena práctica técnica, gana lo que esté bien técnicamente, no el texto literal.

No corrijas en silencio. Cada vez que nos apartemos del documento, el plan debe decir:
- qué pedía el PDF
- qué decidimos
- por qué es mejor técnicamente
- cómo lo explicamos en la defensa

El stack sí es obligatorio y no se negocia:
- Backend: Node.js con NestJS (puerto 3000)
- Frontend: ReactJS con Next.js (puerto 3001)
- Base de datos: PostgreSQL, con el docker-compose.yml entregado

Lee el PDF completo y revisa el CSV antes de planificar.

Límite de entrega: hoy 4 de diciembre de 2026, 10:00 p. m. hora de El Salvador. Los commits posteriores no cuentan.
Prioriza lo obligatorio (HU-01 a HU-04). Los extras (HU-E1 a HU-E3) solo si sobra tiempo, en ese orden.

## Decisiones ya tomadas
Aplícalas en el plan. No las reabras salvo que encuentres un problema concreto en los archivos; si pasa, dilo en “Decisiones para aprobar”.

### Datos y carga
- UpcCode se guarda como texto, no como numérico. El CSV trae códigos de 11 dígitos, notación científica (`4.24E+11`), espacios y ` Pack 2`. Un número pierde ceros a la izquierda y no puede guardar esos valores.
- El Id del CSV no es llave primaria: está duplicado (Id 2 exacto; Id 50 con dos productos distintos). Usar una llave sustituta y guardar el Id de origen solo como referencia.
- Conservar todas las filas del CSV en una tabla de carga cruda, para no perder ningún registro.
- El catálogo de productos tiene UpcCode único.
- La carga es idempotente. El resumen informa cuántas filas se leyeron, cuántas entraron al catálogo y cuáles quedaron duplicadas o inválidas, y por qué.
- Normalizar espacios y mayúsculas en CategoryCode y SubCategoryCode (`lac` / `lac-yog`).
- La fila Id 118 tiene una coma sin comillas y las columnas corridas. Revisarla y proponer si se reconstruye o se deja como inválida en la tabla cruda.
- UpcCode 731135748917 aparece en el Id 9 y en el Id 101 con descripciones distintas. No fusionarlos a ciegas: dejar constancia en el resumen.

### Autenticación y API
- Login con `POST /auth/login` y las credenciales en el body. No usar GET con la contraseña en la URL.
- El `JWT_SECRET` vive solo en la API. El Front no lo envía en `X-Jwt-Secret` ni lo expone con `NEXT_PUBLIC_`.
- El token JWT HS256 expira. Usar `JWT_EXPIRES_IN` del `.env.example` (`1h`). Incluir el rol en el token.
- El token va siempre en `Authorization: Bearer`, en consultas y en escrituras. No va en el body.
- Eliminar con `DELETE /products/:id`, no con `GET /products/:id/delete`.
- Contraseñas hasheadas (bcrypt o argon2). No guardarlas en claro.
- Si el login falla, 401 con un mensaje genérico. No decir si falló el usuario o la contraseña.
- Un error inesperado no devuelve el detalle técnico al cliente. Se registra en el servidor.
- CORS solo para el origen del Front (`http://localhost:3001`).
- La unicidad del UpcCode la garantizan la base de datos y la API (409 si ya existe). El Front no descarga el listado completo para revisarla.
- Las fechas de auditoría (alta y modificación) las pone el servidor. El Front no las manda.

### Entrega
- No subir secretos reales. Para que el evaluador levante el proyecto, puede ir un `.env` con las credenciales locales de la prueba, y decirlo en el README.
- Usuarios de prueba que debe crear la carga: `admin@prueba.local` / `Admin123!` (admin, CRUD) y `manager@prueba.local` / `Manager123!` (manager, solo GET).

## Qué quiero del plan
Con `brainstorming`: contrasta estas decisiones con el PDF y el CSV. Si alguna no se sostiene, explica el problema. No me hagas una entrevista.

Con `writing-plans`: escribe el plan con el formato de esa skill (header, goal, architecture, tech stack, spec, global constraints, review focus y tareas pequeñas).
Cada tarea termina en un commit con Conventional Commits. El historial incremental vale 15% y no aceptan un único commit con todo el código.

El plan debe cubrir:
1. Estructura dentro de la carpeta de la prueba, que es la raíz del repo.
2. Modelo físico: categorías, subcategorías, productos, usuarios y la tabla de carga cruda. Llaves, índices y relación Categoría → SubCategoría → Producto.
3. Carga inicial idempotente, con un comando documentado y el resumen de lo cargado, duplicado e inválido.
4. Endpoints que vamos a implementar, con método, ruta, token y rol. Marca cuáles difieren de la sección 9 del PDF.
5. Auth y roles: admin hace CRUD; manager solo GET. 401 sin token o con token inválido. 403 si manager intenta escribir. Los permisos se aplican en la API, no solo en el Front.
6. Front: login, logout, listado, detalle, crear/editar, eliminar con confirmación. El manager no ve crear, editar ni eliminar. Listas de categoría y subcategoría. Fechas en UTC ISO 8601.
7. Orden de trabajo con horas estimadas hasta las 10:00 p. m. hora de El Salvador, con margen para README, carpeta `ia/` y commits.
8. README: cómo levantar base, API y Front; cómo ejecutar la carga; variables; credenciales de prueba; supuestos y decisiones, incluidas las diferencias con el PDF.
9. `ia/README.md`: herramientas, prompts, qué aceptamos, qué modificamos y qué descartamos, y por qué.

No implementes nada.
Al final, lista solo las decisiones que sigan abiertas.
