# Catálogo de productos UPC — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar, en la raíz de este repositorio, un catálogo full-stack que cargue `data/productos.csv` a PostgreSQL sin perder filas ni duplicar el catálogo, y que deje a un admin gestionar productos y a un manager solo consultarlos.

**Architecture:** NestJS expone la API en el puerto 3000 y Next.js el Front en el 3001. PostgreSQL sigue siendo el servicio `db` del `docker-compose.yml` entregado. La carga es un comando de Nest, no un endpoint abierto: guarda las 120 filas en una tabla cruda y publica en el catálogo solo la fila canónica de cada UPC válido. La categoría no se copia en el producto: el producto apunta a una subcategoría y la subcategoría apunta a una categoría. El JWT se firma y se valida solo en la API; el Front guarda el access token en `localStorage` y lo manda en `Authorization: Bearer`.

**Tech Stack:** Node.js 22.15.1 (el PDF acepta 20 o 22 LTS; esta máquina tiene 22). NestJS 12 (`@nestjs/cli` 12) y TypeScript que el CLI instale. TypeORM 0.3.31 con `@nestjs/typeorm` 12. Next.js 16 (App Router, `src/`, Tailwind) con el React que instale `create-next-app`. `bcryptjs` con costo 10. `@nestjs/jwt` HS256. `class-validator`. Jest y supertest, que ya trae Nest.

**Spec:** `PruebaTecnica_Productos_UPC.pdf` (secciones 1 a 11) y la sección «Diseño acordado» de este archivo. Si el PDF y esta sección chocan, gana esta sección. El implementador no vuelve a interpretar el CSV: los conteos de abajo ya están contados contra `data/productos.csv`.

## Global Constraints

- La raíz del repo es esta carpeta. No crear un repo anidado ni otra carpeta de proyecto. `backend/.git` o `frontend/.git`, si el CLI los crea, se borran.
- API en el puerto 3000. Front en el puerto 3001. PostgreSQL en el 5432 con el compose entregado. No cambiar el servicio `db`.
- Todos los comandos de `backend/` se ejecutan con el directorio de trabajo `backend/`. El `.env` que leen es `path.resolve(process.cwd(), '../.env')`.
- `synchronize: false`. El esquema entra solo por la migración. `migrationsRun: true` al arrancar la API.
- `UpcCode` de catálogo y de API: texto que, después de `trim`, cumple `^[0-9]{11,12}$`. No rellenar ceros a la izquierda. No convertir a número.
- Códigos de categoría y subcategoría: `trim` + mayúsculas. Forma canónica `LAC` y `LAC-YOG`, no la minúscula del archivo.
- Llave de producto: entero identidad. `source_id` es texto, admite nulos y no es único.
- Unicidad de `upc_code` en toda la tabla, incluidas las filas con `deleted_at`, y 409 en la API. El Front no descarga el listado para comprobarla.
- Login: `POST /auth/login` con `{ username, password }`. Respuesta `{ accessToken }`. Fallo: 401 y cuerpo exacto `{ "message": "Credenciales inválidas" }`, igual si el usuario no existe o si la contraseña no coincide.
- JWT: alg HS256, secreto `JWT_SECRET`, caducidad `JWT_EXPIRES_IN` (`1h`), claims `sub` (id como string), `username`, `role`.
- El token de sesión va solo en `Authorization: Bearer`. Un campo `token` del body se ignora. El header `X-Jwt-Secret` se ignora. No existe `NEXT_PUBLIC_JWT_SECRET`.
- Sin token o con token inválido o vencido: 401 `{ "message": "No autenticado" }`. Manager en POST, PATCH o DELETE: 403 `{ "message": "No tiene permiso para esta operación" }`.
- Borrado: `DELETE /products/:id` es baja lógica. Escribe `deleted_at` en UTC, `updated_date` y `modified_by` con el username del token, y responde 204. No borra la fila. Si el id no existe o ya tiene `deleted_at`: 404 `{ "message": "El producto no existe" }`. `GET /products`, `GET /products/:id` y `PATCH /products/:id` solo ven `deleted_at` null. `ProductResponse` no incluye `deleted_at`. No hay pantalla ni endpoint para restaurar. No existe `GET /products/:id/delete` ni `POST /load`.
- Contraseñas con `bcryptjs`, costo 10, columna `password_hash`. La API nunca devuelve el hash.
- En altas y cambios hechos por la API, el servidor escribe `dateAdded`, `updatedDate`, `addedBy` y `modifiedBy`. El cliente no los envía; si los envía, se ignoran (`whitelist: true`, `forbidNonWhitelisted: false`). La carga sí conserva las fechas y los actores del CSV.
- Fechas de respuesta: `YYYY-MM-DDTHH:mm:ssZ`, sin milisegundos, siempre `Z`.
- Un error no HttpException: log del stack en el servidor y 500 `{ "message": "Error interno del servidor" }`. El cuerpo no incluye el mensaje de la excepción.
- CORS: solo `http://localhost:3001`. Métodos `GET`, `POST`, `PATCH`, `DELETE`, `OPTIONS`. Headers permitidos: `Authorization` y `Content-Type`.
- Validación de negocio que sí ve el cliente, en 400: `{ "message": "Datos inválidos", "errors": [{ "field": "upcCode", "message": "..." }] }`.
- Mensajes exactos: UPC duplicado 409 `{ "message": "El código UPC ya existe" }`. Producto ausente 404 `{ "message": "El producto no existe" }`. Categoría ausente 404 `{ "message": "La categoría no existe" }`. Subcategoría de otra categoría 400 con `field: "subCategoryCode"` y `message: "La subcategoría no pertenece a la categoría indicada"`.
- Obligatorios al crear y editar: `upcCode`, `categoryCode`, `subCategoryCode`. `upcDescription` puede ir vacío. No exigir descripción: el PDF no la exige y la fila 111 trae el nombre vacío.
- El Front muestra las fechas tal como llegan, sin pasarlas por la zona local. La sesión vive en `localStorage` bajo la clave `accessToken` (el PDF lo pide; no cambiarlo a cookie).
- No subir `.env`. Se versiona `.env.example`, con las credenciales de la prueba. Quien clona copia `.env.example` a `.env`. El PDF pedía el `.env` en el repositorio; no se sube.
- Historial: un commit por tarea, Conventional Commits, en español, mensaje de una línea. No alterar commits ya existentes. No hacer push en estas tareas.
- Corte: a las 21:10 hora de El Salvador se dejan de empezar funcionalidades y se escribe README, `ia/README.md` y el cierre. La entrega deja de contar a las 22:00.

## Review Focus

Estas cinco entradas son las que más fácil se implementan “casi bien” y cambian el catálogo o la seguridad. Cada una tiene su prueba en la tarea dueña.

1. `010433218194` (Id 102, Agua Mineral 1.5L) y `10433218194` (Id 103, Agua Mineral 1.5L Pack 6) son dos productos. Un numérico o un pad a 12 dígitos los funde. Prueba en la tarea 3.
2. `4.24E+11` (Id 104, línea 39) no entra al catálogo y no se convierte en `424000000000`. Prueba en la tarea 3.
3. El UPC `731135748917` se queda con la descripción del Id 9 (`Jugo de Naranja 1L Pack 6`). El Id 101 (`Jugo de Naranja Natural 1L`) no la pisa. Prueba en la tarea 3.
4. `2026-02-30T10:00:00Z` (Id 115, línea 101, Pan Dulce Concha 4u) no se guarda ni se corre a marzo. Prueba en la tarea 3.
5. Un `token` en el body o un `X-Jwt-Secret` distinto del servidor no autentican ni cambian la firma. Sin header Bearer la consulta responde 401, no 403. Prueba en las tareas 4 y 5, y la escritura de la tarea 6 ignora `token` y fechas metidas en el body.

---

## Diseño acordado

### Contraste con el PDF y el CSV

Las decisiones ya tomadas se sostienen. El CSV las confirma y no hay un hallazgo que obligue a revertirlas:

- 120 filas de datos, encabezado de 9 columnas, UTF-8 sin BOM, una fila física por registro salvo el parseo de la línea 116.
- Id 2 está dos veces, idéntico (líneas 3 y 17). Id 50 son dos productos distintos (líneas 59 y 96): `779694383828` y `641395376723`.
- `010433218194` y `10433218194` son dos aguas minerales distintas. Guardar el UPC como número las vuelve el mismo valor.
- `4.24E+11`, `32871O122691`, espacios alrededor de `863794026546` y el ` Pack 2` de la línea 116 están en el archivo.
- `lac` / `lac-yog` es la única pareja de códigos que no llega ya en mayúsculas (Id 108, línea 62).
- El UPC `731135748917` está en el Id 9 y en el Id 101 con descripciones, fechas y actores distintos.

Lo que el PDF pide en la sección 7 y en las notas de HU-01 y HU-02 (UPC numérico, login por GET, secreto enviado por el Front, token eterno, token de escritura en el body, borrado por GET, contraseña legible, 401 que revela la causa, stack trace al cliente, CORS abierto, el Front descarga todo el catálogo para ver si el UPC existe, el Front manda las fechas) queda sustituido por la tabla de desvíos. No son ambigüedades: son prácticas que no vamos a implementar.

### Enfoques

1. **Seguir el PDF al pie de la letra.** Se puede entregar y choca con la seguridad y con el archivo: el UPC numérico corrompe ceros a la izquierda y la notación científica, y el secreto del JWT quedaría en el navegador. Queda descartado.
2. **Una sola tabla de productos con el Id del CSV como llave, y omitir en silencio lo que no parsea.** El Id no es único y el silencio pierde la fuente oficial. Queda descartado.
3. **Tabla cruda de las 120 filas más catálogo normalizado, comando de carga y JWT solo de servidor.** Es el enfoque de este plan. Conserva el archivo, deja una sola fila por UPC y se puede defender punto por punto.

ORM: Prisma 7 cambia la configuración respecto de lo que un lector de Nest espera, y TypeORM 1.1 no entra con seguridad en el peer `^0.3.0 || ^1.0.0-dev` de `@nestjs/typeorm` 12. Se usa TypeORM 0.3.31.

Carga: el PDF permite un endpoint `POST /load` sin token. Eso deja una escritura abierta. El propio PDF dice que el mecanismo lo elige el candidato y que el endpoint es solo si se implementa así. Se usa `npm run load`.

Pruebas: HU-E1 está escrita como extra, al final. Aquí las pruebas de reglas y de auth van dentro de las tareas de backend, porque cada tarea necesita una prueba y porque esos casos son justo los de HU-E1. El Front se comprueba a mano. HU-E3 (recargar subcategorías y limpiar la selección) entra en el formulario obligatorio: el criterio 6 de HU-02 exige que la subcategoría pertenezca a la categoría elegida. HU-E2 queda en la tarea 11 y no se empieza si a las 21:10 el cierre documental no está listo.

### Desvíos respecto del PDF

| Qué pedía el PDF | Qué decidimos | Por qué es mejor | Cómo se dice en la defensa |
|---|---|---|---|
| UPC numérico de 12 dígitos, para ahorrar espacio y buscar más rápido | `varchar(12)` con 11 o 12 dígitos. No se rellenan ceros | Un `numeric` borra el cero de `010433218194` y lo funde con `10433218194`. `4.24E+11` no se puede recuperar. El índice único sobre texto de 12 caracteres es barato a esta escala | “El archivo contradice la nota. Mostramos los dos códigos de agua mineral distintos y la fila científica fuera del catálogo.” |
| El Id del archivo identifica el registro | `products.id` identidad. `source_id` texto, sin unicidad | Id 2 está repetido e Id 50 son dos productos | “El Id de origen se ve en el detalle como referencia. La llave de la API es la nuestra.” |
| Cargar todas las filas tal cual, porque el CSV es la fuente oficial | Las 120 filas quedan en `product_load_rows`. Al catálogo entran 112 | Perder la fila cruda sí viola la fuente oficial. Meter un UPC científico o una fecha 30 de febrero viola la unicidad y el tipo de la fecha | “Nada se tira: la cruda tiene las 120. El catálogo es el subconjunto operable, y el resumen dice por qué faltan 8.” |
| Línea 116 (Id 118) como venga el parseo ingenuo | Se reconstruye. La línea original se guarda cruda, con nota `reconstructed` | La coma parte “Cereal Maíz Azucarado 500g, Pack 2”. El campo siguiente es el UPC `930103105183` y el resto alinea con `SNK`, `SNK-GAL` y dos fechas ISO. La fila 109 muestra la misma coma bien citada | “No adivinamos otra forma. Si no cumple la regla de abajo, quedaría `unparsed_columns`. Esta la cumple.” |
| `lac` / `lac-yog` podrían convivir con `LAC` / `LAC-YOG` | `trim` y mayúsculas. Una sola categoría `LAC` y una sola subcategoría `LAC-YOG` | Si no, el formulario muestra dos códigos de la misma categoría y la relación categoría → subcategoría se duplica | “El archivo ya usa mayúsculas en las otras 119 filas de códigos. Normalizamos hacia esa forma.” |
| `GET /auth/login?username&password` y el secreto en `X-Jwt-Secret` | `POST /auth/login` con el body. El secreto solo está en el `.env` de la API. El header se ignora | La contraseña en la URL queda en logs, historial y referrers. Un secreto que manda el cliente permite firmar el rol que se quiera | “El login de prueba se hace con POST. Un secreto falso en el header no cambia la firma: el token solo valida con el secreto del servidor.” |
| El token no expira | Expira en `1h`, valor `JWT_EXPIRES_IN` | Un JWT eterno robado del `localStorage` no se puede revocar: no hay lista de sesión | “A la hora, el Front recibe 401 y vuelve al login. Es el comportamiento que queremos mostrar.” |
| En GET el token va en Bearer; en crear, editar y borrar va en el body (`token`) | Bearer en todos. El `token` del body se ignora | Un token en el body se mezcla con el recurso, se loguea con el payload y es fácil olvidarlo en un cliente | “Postman manda Authorization en las cinco operaciones. El body del producto solo trae los campos del producto.” |
| `GET /products/:id/delete` | `DELETE /products/:id` → 204. La ruta GET no existe | GET no debe borrar: un prefetch o un crawler dispararía la baja | “La tabla llama a DELETE después de confirmar. La ruta vieja responde 404 de Nest.” |
| Eliminar un producto. No dice si la fila se borra | Baja lógica con `deleted_at`. La ruta sigue siendo `DELETE /products/:id` y responde 204 | La fila queda como constancia, y una nueva `npm run load` no revive lo que el admin quitó del catálogo | “Eliminar lo saca del catálogo. La fila se conserva marcada, así la carga no la vuelve a meter.” |
| La contraseña se puede leer en la base para que soporte la recupere | `bcryptjs` costo 10. Las dos contraseñas están en el README | Una contraseña reversible es la filtración. Soporte resetea; en esta prueba las credenciales ya son públicas | “En la tabla `users` se ve `$2a$` o `$2b$`, no `Admin123!`. El README es el lugar de las credenciales de la prueba.” |
| 401 de login dice si falló el usuario o la contraseña | Siempre `{ "message": "Credenciales inválidas" }`. Si el usuario no existe, igual se compara contra un hash fijo | La distinción permite enumerar cuentas | “Probamos un usuario inventado y una contraseña mala: el mismo status y el mismo JSON.” |
| El 500 incluye el detalle técnico | Mensaje genérico y stack solo en el log del servidor | El detalle filtra SQL, rutas y datos | “Forzamos un error y el cliente ve la frase fija. El stack queda en la consola de Nest.” |
| CORS abierto a cualquier origen | Solo `http://localhost:3001` | La API lleva Bearer y no debe aceptar un origen arbitrario | “El Front en 3001 funciona. Otro origen no queda habilitado.” |
| El Front baja todo el catálogo y avisa el UPC duplicado antes de enviar | La API responde 409. El Front muestra ese mensaje junto al campo | La comprobación en cliente se salta con otra petición y obliga a traer datos de más | “Creamos un UPC que ya está y mostramos el 409 sin una segunda lista.” |
| El formulario envía `DateAdded`, `AddedBy`, `UpdatedDate` y `ModifiedBy` | En la API los pone el servidor. En la carga se respetan los del CSV. Campos extra del body se ignoran, no se rechazan | Si el cliente manda la fecha, puede falsear la auditoría. Ignorarlos (en vez de 400) permite que un body al estilo del PDF no rompa la prueba manual, siempre que el Bearer venga en el header | “El body puede traer fechas y no se guardan. `addedBy` queda con el username del token.” |
| `POST /load` sin token, si la carga es endpoint | Comando `npm run load` desde `backend/` | Una carga anónima en la API es una escritura pública | “HU-01 deja el mecanismo a criterio. El README tiene el comando y un resumen de ejemplo.” |
| Alta y edición: `PUT` o `PATCH` | Solo `PATCH /products/:id` | El PDF acepta los dos. PATCH deja claro que no se reemplaza la auditoría ni el id | “Actualizamos con PATCH. No hay PUT.” |
| HU-E1 al final, HU-E3 como extra | Las pruebas de reglas, login y roles van en las tareas 3 a 6. El select dependiente va en la tarea 9 | Esos casos son los que deciden la nota funcional. Dejarlos para el final, con corte a las 22:00, es la forma de no tenerlos | “E1 y E3 quedan cubiertos al cerrar lo obligatorio. E2 solo si sobró tiempo.” |

Decisiones de dato que el PDF no detalla y que este plan cierra:

- **Línea 116, Id 118, se reconstruye** si el parser devuelve 10 campos, el campo 2 cumple `^\s*Pack\s+\d+\s*$` sin distinguir mayúsculas, el campo 3 cumple `^\d{11,12}$`, los campos 4 y 5 son códigos y los campos 6 y 7 son fechas ISO. La descripción queda `Cereal Maíz Azucarado 500g, Pack 2` y el UPC `930103105183`. Cualquier otra fila de ancho distinto queda `invalid` / `unparsed_columns`, sin otra heurística.
- **Empate de UPC:** gana la primera fila válida del archivo. La otra queda `duplicate_upc_conflict` y no modifica descripción, clasificación ni fechas. No se fusionan textos. Así el Id 9 se queda y el Id 101 se explica en el resumen.
- **Duplicado exacto** (segunda copia del Id 2): `duplicate_exact`. No inserta otro producto.
- **Id 105 `32871O122691`:** inválido. La letra O no se cambia por cero.
- **Id 107:** se recorta el espacio y entra como `863794026546`, nota `upc_trimmed`.
- **Id 112, categoría `BEB` y subcategoría `LAC-LEC`:** inválido, `subcategory_category_mismatch`. `LAC-LEC` ya pertenece a `LAC`. No se mueve el producto a lácteos ni se crea otra `LAC-LEC` bajo bebidas. El código de subcategoría es único en todo el catálogo.
- **Id 113, categoría vacía:** inválido, `missing_category`. No se infiere `LIM` aunque `LIM-PAP` exista.
- **Id 114, subcategoría vacía:** inválido, `missing_subcategory`.
- **Id 111, descripción vacía:** entra al catálogo. La descripción no es obligatoria.
- **Id 115, `2026-02-30`:** inválido, `invalid_date`. No se corre el día.
- **Id 116, `15/03/2026 10:00`:** se normaliza a `2026-03-15T10:00:00Z`, nota `date_normalized`. El día 15 no puede ser un mes, así que es día/mes, y la hora sin zona se toma como UTC, igual que el resto del archivo. Si el primer número fuera 12 o menos, no se adivina y la fila sería `invalid_date`.
- **Id 117:** `updatedDate` anterior a `dateAdded`. Las dos fechas son ISO válidas y se guardan como vienen.
- **Nombres de categoría:** el CSV no trae nombre. `name` se guarda igual que `code`. No inventamos “Bebidas” ni “Lácteos”.
- **Actores del CSV** (`dhernandez`, `jlopez`, etc.) son texto en el producto. No se crean usuarios de login para ellos.
- **Volver a cargar no pisa el CRUD.** Por cada producto canónico del CSV: si no existe ninguna fila en `products` con ese `upc_code`, se inserta. Si ya existe, activa o con baja lógica, se deja igual. No se actualizan descripción, clasificación, fechas ni actores de un producto que ya está. No se borran productos que están en la base y no están en el CSV. `product_load_rows` sí se reemplaza en cada corrida por las 120 filas del archivo: es el registro de la carga, no el catálogo. Los dos usuarios de prueba sí se vuelven a dejar con la contraseña y el rol documentados. Un producto del CSV que el admin dio de baja no reaparece: la carga no limpia `deleted_at` ni inserta otro con el mismo UPC.
- **La baja es lógica.** `products.deleted_at` es `timestamptz` null. Null significa activo. `DELETE /products/:id` no borra la fila. El UPC de una fila dada de baja sigue ocupado.
- **`localStorage`** se mantiene porque el PDF lo exige para la sesión. El desvío de seguridad es no entregar el secreto al Front, no cambiar el almacén del token.

### Resultado esperado de la carga

Archivo: 120 filas de datos.

| Resultado | Cantidad |
|---|---|
| Filas leídas y filas crudas | 120 |
| Categorías | 5: `BEB`, `LAC`, `LIM`, `PAN`, `SNK` |
| Subcategorías | 17: `BEB-AGU`, `BEB-ENE`, `BEB-GAS`, `BEB-JUG`, `LAC-LEC`, `LAC-QUE`, `LAC-YOG`, `LIM-DES`, `LIM-DET`, `LIM-PAP`, `PAN-DUL`, `PAN-MOL`, `PAN-TOR`, `SNK-DUL`, `SNK-GAL`, `SNK-NUE`, `SNK-PAP` |
| Productos en catálogo | 112 |
| Duplicado exacto | 1 (segunda fila del Id 2) |
| Conflicto de UPC | 1 (`731135748917`: se queda el Id 9, se reporta el Id 101) |
| Inválidas | 6, listadas abajo |
| Notas | reconstruida 1, UPC recortado 1, categoría normalizada 1, fecha normalizada 1 |
| Usuarios | `admin@prueba.local`, `manager@prueba.local` |

Inválidas, por número de línea del archivo (la línea 1 es el encabezado):

| Línea | Id origen | Razón |
|---|---|---|
| 39 | 104 | `invalid_upc` (`4.24E+11`) |
| 45 | 105 | `invalid_upc` (`32871O122691`) |
| 81 | 112 | `subcategory_category_mismatch` |
| 86 | 113 | `missing_category` |
| 91 | 114 | `missing_subcategory` |
| 101 | 115 | `invalid_date` |

Primera ejecución contra un catálogo vacío: `productsInserted` 112, `productsUpdated` 0, `productsUnchanged` 0. Segunda ejecución del mismo archivo: `productsInserted` 0, `productsUpdated` 0, `productsUnchanged` 112, y la tabla cruda sigue en 120 filas, no en 240.

### Modelo físico

`categories`

- `code varchar(20)` PK
- `name varchar(20)` not null

`subcategories`

- `code varchar(20)` PK
- `name varchar(20)` not null
- `category_code varchar(20)` not null, FK a `categories.code`, `ON UPDATE CASCADE`, `ON DELETE RESTRICT`
- índice en `category_code`

`products`

- `id integer generated by default as identity` PK
- `source_id varchar(20)` null, sin unicidad y sin índice único
- `upc_code varchar(12)` not null, único
- `upc_description varchar(500)` not null, puede ser `''`
- `subcategory_code varchar(20)` not null, FK a `subcategories.code`, mismo `ON UPDATE` / `ON DELETE`
- `date_added timestamptz` not null
- `updated_date timestamptz` not null
- `added_by varchar(254)` not null
- `modified_by varchar(254)` not null
- `deleted_at timestamptz` null. Null significa activo. La unicidad de `upc_code` incluye estas filas
- índice en `subcategory_code`
- check `upc_code ~ '^[0-9]{11,12}$'`

`users`

- `id integer generated by default as identity` PK
- `username varchar(254)` not null, único
- `password_hash varchar(255)` not null
- `role varchar(20)` not null, check `role in ('admin', 'manager')`

`product_load_rows`

- `line_number integer` PK
- `raw_line text` not null
- `source_id varchar(20)` null
- `disposition varchar(40)` not null, check en `loaded`, `duplicate_exact`, `duplicate_upc_conflict`, `invalid`
- `reasons text` null (códigos unidos por coma)
- `notes text` null (notas unidas por coma)
- `product_id integer` null, FK a `products.id`, `ON DELETE SET NULL`

La relación que se defiende es `categories` 1—N `subcategories` 1—N `products`. No hay `category_code` en `products`.

### Endpoints

Los marcados **Difiere** no coinciden con la sección 9 del PDF.

| Método | Ruta | Token | Rol | Qué responde | Frente al PDF |
|---|---|---|---|---|---|
| POST | `/auth/login` | No | — | 200 `{ accessToken }` o 401 | **Difiere.** El PDF pide GET con query y header `X-Jwt-Secret` |
| GET | `/products` | Bearer | admin, manager | 200 `ProductResponse[]` | Igual en ruta y roles. El token va en el header, como el PDF pide para los GET |
| GET | `/products/:id` | Bearer | admin, manager | 200 o 404 | Igual, con Bearer |
| POST | `/products` | Bearer | admin | 201 o 400 o 409. Manager: 403 | **Difiere** en que el token no va en el body |
| PATCH | `/products/:id` | Bearer | admin | 200 o 400 o 404 o 409. Manager: 403 | **Difiere.** El PDF admite PUT o PATCH; el token va en el header |
| DELETE | `/products/:id` | Bearer | admin | 204 y baja lógica, o 404 si no existe o ya está dado de baja. Manager: 403 | **Difiere.** El PDF pide `GET /products/:id/delete`. No dice si la fila se borra; aquí se marca `deleted_at` |
| GET | `/categories` | Bearer | admin, manager | 200 `CategoryResponse[]` | Igual en ruta y roles |
| GET | `/categories/:categoryCode/subcategories` | Bearer | admin, manager | 200 o 404 | Igual en ruta y roles |

No se implementan `GET /auth/login`, `PUT /products/:id`, `GET /products/:id/delete` ni `POST /load`.

`ProductResponse`: `id`, `sourceId`, `upcCode`, `upcDescription`, `categoryCode`, `subCategoryCode`, `dateAdded`, `updatedDate`, `addedBy`, `modifiedBy`.

`CategoryResponse`: `code`, `name`. `SubcategoryResponse`: `code`, `name`, `categoryCode`.

`UpsertProductDto`: `upcCode`, `upcDescription` opcional, `categoryCode`, `subCategoryCode`. El servicio hace `trim`; los códigos de clasificación se pasan a mayúsculas; la descripción ausente se guarda como `''`.

Orden del listado: `id` ascendente. `ParseIntPipe` en `:id` (un id no numérico es 400).

Alta: `dateAdded` y `updatedDate` = ahora UTC; `addedBy` y `modifiedBy` = `username` del token; `deleted_at` queda null. Edición: no toca `dateAdded` ni `addedBy`; actualiza `updatedDate` y `modifiedBy`. El cambio de UPC también choca con el único, aunque la otra fila esté dada de baja, y responde 409. `DELETE` escribe `deleted_at` y no devuelve el producto.

### Auth

- `JwtAuthGuard` y `RolesGuard` globales. `@Public()` solo en el login.
- `@Roles('admin')` en POST, PATCH y DELETE de productos. Los GET no llevan `@Roles`: basta un token válido.
- Payload que firma `AuthService.login`: `{ sub: String(user.id), username: user.username, role: user.role }`, `expiresIn` tomado de `JWT_EXPIRES_IN`.
- `AuthUser` que leen los controladores: `{ userId: number, username: string, role: 'admin' | 'manager' }`.
- Si el usuario no existe, `bcrypt.compare` se ejecuta igual contra el hash fijo de la cadena `invalid-password-placeholder`, para no responder antes.

### Front

Páginas, todas de cliente porque leen `localStorage`:

- `/login`
- `/products`
- `/products/new`
- `/products/[id]`
- `/products/[id]/edit`
- `/` redirige a `/products` si hay token y a `/login` si no

El layout de catálogo lleva la barra con usuario, rol y “Cerrar sesión”. Cerrar sesión borra `accessToken` y vuelve a `/login`. No hay endpoint de logout.

El manager ve listado y detalle. No ve “Nuevo”, “Editar” ni “Eliminar”. Si abre `/products/new` o `/products/[id]/edit`, vuelve a `/products`. El rol se lee del payload del JWT en el cliente (`atob` del segmento central, con padding base64url); la API vuelve a autorizar.

El formulario pide categoría con `GET /categories`. Al cambiarla, pide `GET /categories/:categoryCode/subcategories`, limpia la subcategoría elegida y no deja enviar hasta que haya una. Eso cubre HU-02 criterio 6 y HU-E3.

La confirmación de borrado es `window.confirm('¿Eliminar este producto?')`. Si acepta, `DELETE` y el producto desaparece del listado. No hay papelera ni forma de restaurarlo.

Errores de campo: se pintan desde `errors[]`. El 409 se pinta junto a `upcCode`.

### Estructura de archivos

```
tech-prueba-sv/
  backend/
    src/
      main.ts
      app.module.ts
      common/all-exceptions.filter.ts
      common/cors-options.ts
      common/utc-iso.ts
      database/data-source.ts
      database/migrations/1764900000000-InitCatalog.ts
      catalog/category.entity.ts
      catalog/subcategory.entity.ts
      catalog/product.entity.ts
      catalog/catalog.module.ts
      catalog/products.controller.ts
      catalog/products.service.ts
      catalog/categories.controller.ts
      catalog/categories.service.ts
      catalog/dto/upsert-product.dto.ts
      catalog/dto/product.response.ts
      users/user.entity.ts
      auth/auth.module.ts
      auth/auth.controller.ts
      auth/auth.service.ts
      auth/jwt-auth.guard.ts
      auth/roles.guard.ts
      auth/roles.decorator.ts
      auth/public.decorator.ts
      auth/current-user.decorator.ts
      auth/dto/login.dto.ts
      auth/auth-user.ts
      load/product-load-row.entity.ts
      load/load-summary.ts
      load/catalog-plan.ts
      load/catalog-plan.spec.ts
      load/load.service.ts
      load/load.module.ts
      load/main.ts
    test/api.e2e-spec.ts
    test/jest-e2e.json
    package.json
  frontend/
    src/app/login/page.tsx
    src/app/page.tsx
    src/app/(catalog)/layout.tsx
    src/app/(catalog)/products/page.tsx
    src/app/(catalog)/products/new/page.tsx
    src/app/(catalog)/products/[id]/page.tsx
    src/app/(catalog)/products/[id]/edit/page.tsx
    src/components/auth-gate.tsx
    src/components/nav-bar.tsx
    src/components/product-form.tsx
    src/components/product-table.tsx
    src/lib/api.ts
    src/lib/session.ts
    .env.example
  ia/README.md
  ia/prompts/01-plan.md
  ia/planes/2026-12-04-catalogo-productos-upc.md
  data/productos.csv
  docker-compose.yml
  .env.example
  .gitignore
  README.md
```

### Orden y reloj

Hora de El Salvador. El mensaje de planificación salió a las 16:32. Este calendario supone que el código empieza a las 17:30. Si empieza más tarde, se corre la hora y se mantiene el orden. A las 21:10 se corta la funcionalidad aunque el formulario vaya justo, y de 21:10 a 21:50 se cierran README, `ia/README.md` y la prueba manual. De 21:50 a 22:00 solo se corrige lo que impida levantar el proyecto. Lo que pase de las 22:00 no entra.

| Tarea | Qué queda usable | Inicio | Minutos |
|---|---|---|---|
| 1 | API arranca, CORS y 500 genérico | 17:30 | 15 |
| 2 | Tablas creadas por migración | 17:45 | 20 |
| 3 | `npm run load` idempotente y resumen | 18:05 | 40 |
| 4 | Login, JWT y guards | 18:45 | 25 |
| 5 | Consultas de productos y categorías | 19:10 | 20 |
| 6 | Alta, edición y baja con roles | 19:30 | 25 |
| 7 | Login y logout en el Front | 19:55 | 20 |
| 8 | Listado y detalle | 20:15 | 20 |
| 9 | Formulario, confirmación y vista manager | 20:35 | 35 |
| 10 | README, `ia/` y humo manual | 21:10 | 40 |
| 11 | HU-E2, solo si la 10 ya está commiteada antes de las 21:10 | — | 20 |

La tarea 11 no se empieza a las 21:10. Si a las 20:35 el backend de la tarea 6 no responde el CRUD, se recorta estilo del Front, no la carga, el login, los roles ni la documentación.

### README e `ia/README.md` (contenido que escribe la tarea 10)

`README.md` de la raíz sustituye el actual y conserva la forma de levantar PostgreSQL. Incluye, en este orden: requisitos (Node 22, Docker), `cp .env.example .env` porque el `.env` no está en el repositorio, `docker compose up -d`, migración al arrancar la API, `npm run load` dentro de `backend/`, `npm run start:dev` en `backend/` (puerto 3000), `npm run dev` en `frontend/` (puerto 3001), variables, el ejemplo de login en POST, las dos credenciales, el resumen esperado de la carga (112 / 1 exacto / 1 conflicto / 6 inválidas) y la sección «Supuestos y decisiones» con la tabla de desvíos de este plan, en corto. Las credenciales y `JWT_SECRET=cambia-este-secreto` están en `.env.example` y en el README. El `.env` local no se commitea.

`ia/README.md` dice: herramienta Cursor, modelo Grok 4.7; skills `brainstorming` y `writing-plans`; prompt en `ia/prompts/01-plan.md`; plan en este archivo. Qué se aceptó: el enfoque 3 y los desvíos de la tabla. Qué se modificó o descartó durante la implementación: si no hubo desvío del plan, la frase “La implementación siguió este plan; no se descartó ninguna de sus decisiones”. Si la hubo, una línea por cambio con el motivo. HU-E2 se declara hecho o no hecho.

---

### Task 1: API Nest, configuración y errores genéricos

**Files:**
- Create: `backend/` con `npx @nestjs/cli@12 new backend --package-manager npm --skip-git --strict`
- Create: `backend/src/common/all-exceptions.filter.ts`
- Create: `backend/src/common/cors-options.ts`
- Create: `backend/src/common/all-exceptions.filter.spec.ts`
- Modify: `backend/src/main.ts`
- Modify: `backend/src/app.module.ts`
- Modify: `.env.example`
- Create: `.env` solo en disco, sin agregarlo a git
- Create: `.gitignore` en la raíz
- Modify: `backend/package.json` scripts, sin cambiar los que Nest ya deje y sirvan

**Interfaces:**
- Consumes: nada del repo salvo `.env.example`.
- Produces:
  - `corsOptions(): { origin: string, methods: string[], allowedHeaders: string[] }` con `origin` igual a `process.env.CORS_ORIGIN` o, si falta, `http://localhost:3001`.
  - `AllExceptionsFilter` que deja pasar `HttpException` y convierte cualquier otro error en 500 `{ message: 'Error interno del servidor' }`, registrando el stack con el `Logger` de Nest.
  - `ConfigModule.forRoot({ isGlobal: true, envFilePath: path.resolve(process.cwd(), '../.env') })`.
  - `ValidationPipe` global `{ whitelist: true, transform: true, forbidNonWhitelisted: false }`.
  - La API escucha `process.env.API_PORT` o 3000.

- [ ] **Step 1: Escribir la prueba que falla**

```ts
it('oculta el detalle de un error no previsto', () => {
  const body = invokeFilter(new Error('password hash exploded'))
  expect(body.status).toBe(500)
  expect(body.json).toEqual({ message: 'Error interno del servidor' })
  expect(JSON.stringify(body.json)).not.toContain('password hash exploded')
})

it('usa el origen del Front', () => {
  process.env.CORS_ORIGIN = 'http://localhost:3001'
  expect(corsOptions().origin).toBe('http://localhost:3001')
  expect(corsOptions().allowedHeaders).toEqual(['Authorization', 'Content-Type'])
})
```

`invokeFilter` es un host HTTP de Nest de prueba. La prueba vive en `backend/src/common/all-exceptions.filter.spec.ts`.

- [ ] **Step 2: Correr la prueba y verla fallar**

Run: `npm test -- all-exceptions.filter.spec.ts`
Expected: FAIL porque el filtro o `corsOptions` no existen.

- [ ] **Step 3: Implementar el scaffold y el filtro**

Crear el proyecto Nest en `backend/` con el comando de Files. Borrar `backend/.git` si aparece. Instalar `@nestjs/config`, `@nestjs/jwt`, `bcryptjs`, `class-validator`, `class-transformer` y los tipos de `bcryptjs`. Fijar `typeorm` en 0.3.31 y `@nestjs/typeorm` en 12; no instalar TypeORM 1.

El `.env` de la raíz y `.env.example` quedan con las claves ya existentes más:

```
API_PORT=3000
CORS_ORIGIN=http://localhost:3001
```

`JWT_SECRET` se queda en `cambia-este-secreto` y `JWT_EXPIRES_IN` en `1h`. El `.gitignore` de la raíz ignora `.env`, `node_modules/`, `dist/`, `.next/` y `coverage/`. No ignora `.env.example`.

Quitar de `backend/src` el controlador de ejemplo. `main.ts` aplica filtro, pipe, CORS y puerto.

- [ ] **Step 4: Correr la prueba y verla pasar**

Run: `npm test -- all-exceptions.filter.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add .gitignore .env.example backend
git commit -m "chore(backend): preparar NestJS, configuracion y errores genericos"
```

No incluir `node_modules/` ni `dist/`.

### Task 2: Esquema del catálogo

**Files:**
- Create: `backend/src/catalog/category.entity.ts`
- Create: `backend/src/catalog/subcategory.entity.ts`
- Create: `backend/src/catalog/product.entity.ts`
- Create: `backend/src/users/user.entity.ts`
- Create: `backend/src/load/product-load-row.entity.ts`
- Create: `backend/src/database/data-source.ts`
- Create: `backend/src/database/migrations/1764900000000-InitCatalog.ts`
- Create: `backend/test/schema.e2e-spec.ts`
- Modify: `backend/src/app.module.ts`
- Modify: `backend/package.json` script `migration:run`

**Interfaces:**
- Consumes: `DATABASE_URL` del `.env` de la raíz.
- Produces: las cinco entidades con los nombres de columna del modelo físico. `User.passwordHash` con `select: false`. `DataSource` de TypeORM apuntando al mismo `DATABASE_URL`, `synchronize: false`, migración `InitCatalog1764900000000`. `TypeOrmModule.forRootAsync` registra las cinco clases, la migración y `migrationsRun: true`.

- [ ] **Step 1: Escribir la prueba que falla**

La prueba levanta el `DataSource`, corre las migraciones y consulta `information_schema` más `pg_indexes`:

```ts
it('guarda el UPC como texto unico y el id de origen sin unicidad', async () => {
  expect(await columnType('products', 'upc_code')).toBe('character varying')
  expect(await isUnique('products', 'upc_code')).toBe(true)
  expect(await isUnique('products', 'source_id')).toBe(false)
  expect(await columnType('users', 'password_hash')).toBe('character varying')
  expect(await columnType('products', 'deleted_at')).toBe('timestamp with time zone')
  expect(await isNullable('products', 'deleted_at')).toBe(true)
})
```

- [ ] **Step 2: Correr la prueba y verla fallar**

Run: `docker compose up -d` desde la raíz, luego en `backend/` `npm run test:e2e -- schema.e2e-spec.ts`
Expected: FAIL porque la relación `products` no existe. Antes, el servicio `db` está healthy.

- [ ] **Step 3: Implementar entidades y migración**

Propiedades de entidad en camelCase y `name` de columna en snake_case, como en el modelo físico. Relaciones: `Category.subcategories`, `Subcategory.category`, `Subcategory.products`, `Product.subcategory`. La migración crea tablas, FKs, checks e índices con los nombres de columna de este plan. El script `migration:run` usa el CLI de TypeORM 0.3 contra `src/database/data-source.ts`.

- [ ] **Step 4: Correr la prueba y verla pasar**

Run: `npm run test:e2e -- schema.e2e-spec.ts`
Expected: PASS. `npm run start:dev` arranca sin `synchronize` y sin error de conexión.

- [ ] **Step 5: Commit**

```bash
git add backend
git commit -m "feat(db): definir catalogo, usuarios y carga cruda"
```

### Task 3: Carga idempotente

**Files:**
- Create: `backend/src/load/load-summary.ts`
- Create: `backend/src/load/catalog-plan.ts`
- Create: `backend/src/load/catalog-plan.spec.ts`
- Create: `backend/src/load/load.service.ts`
- Create: `backend/src/load/load.module.ts`
- Create: `backend/src/load/main.ts`
- Create: `backend/src/common/utc-iso.ts`
- Modify: `backend/package.json` script `load`
- Modify: `backend/src/app.module.ts`

**Interfaces:**
- Consumes: entidades de la tarea 2 y el archivo `path.resolve(process.cwd(), '../data/productos.csv')`.
- Produces:
  - `toUtcIso(value: Date): string` → `YYYY-MM-DDTHH:mm:ssZ`.
  - `buildCatalogPlan(content: string): CatalogPlan` con el tipo de abajo.
  - `LoadService.run(csvPath: string): Promise<LoadSummary>`.
  - `npm run load` imprime el `LoadSummary` en JSON y termina 0. Termina 1 solo si el archivo no está o la base no acepta la transacción.

```ts
export type CatalogPlan = {
  categories: { code: string; name: string }[]
  subcategories: { code: string; name: string; categoryCode: string }[]
  products: {
    lineNumber: number
    sourceId: string
    upcCode: string
    upcDescription: string
    categoryCode: string
    subCategoryCode: string
    dateAdded: string
    updatedDate: string
    addedBy: string
    modifiedBy: string
  }[]
  lines: {
    lineNumber: number
    rawLine: string
    sourceId: string | null
    disposition: 'loaded' | 'duplicate_exact' | 'duplicate_upc_conflict' | 'invalid'
    reasons: string[]
    notes: string[]
    upcCode: string | null
  }[]
}

export type LoadSummary = {
  rowsRead: number
  rawStored: number
  categories: number
  subcategories: number
  productsInCatalog: number
  productsInserted: number
  productsUpdated: number
  productsUnchanged: number
  duplicateExact: number
  duplicateUpcConflict: {
    upcCode: string
    keptSourceId: string
    keptDescription: string
    skippedSourceId: string
    skippedDescription: string
  }[]
  invalid: { lineNumber: number; sourceId: string | null; reasons: string[] }[]
  notes: {
    reconstructed: number
    upcTrimmed: number
    categoryNormalized: number
    dateNormalized: number
  }
  usersReady: string[]
}
```

`buildCatalogPlan` aplica las reglas de «Decisiones de dato»: parser CSV estándar (respeta las comillas de las filas 109 y 110), reconstrucción solo de la forma descrita, `trim` del UPC, mayúsculas de códigos, fechas ISO reales o la normalización día/mes cuando el día es mayor que 12, primera fila válida gana el UPC, subcategoría con un solo `categoryCode`. No abre la base.

`LoadService.run` hace una transacción: reemplaza el contenido de `product_load_rows` por `lines` (borrar e insertar las 120, de modo que la segunda corrida siga en 120). Ese reemplazo es solo el registro de la carga. Hace upsert de categorías y subcategorías por `code`. Por cada producto canónico del plan: si no existe ninguna fila en `products` con ese `upc_code`, la inserta; si ya existe, activa o con `deleted_at`, la deja igual y no limpia `deleted_at`. No actualiza descripción, clasificación, fechas ni actores. No borra productos que están en la base y no están en el CSV. `productsUpdated` es 0. Una fila ya presente, aunque esté dada de baja, cuenta en `productsUnchanged` y no en `productsInserted`. Crea o actualiza los dos usuarios con hash bcrypt costo 10 y el rol indicado. `addedBy` de la carga es el texto del CSV, no el email de admin.

- [ ] **Step 1: Escribir la prueba que falla**

En `catalog-plan.spec.ts`, leer `../data/productos.csv` desde `backend/` (`path.resolve(process.cwd(), '../data/productos.csv')`) y afirmar:

```ts
expect(plan.lines).toHaveLength(120)
expect(plan.products).toHaveLength(112)
expect(plan.categories.map(c => c.code).sort()).toEqual(['BEB', 'LAC', 'LIM', 'PAN', 'SNK'])
expect(plan.subcategories).toHaveLength(17)
expect(plan.products.filter(p => p.sourceId === '50')).toHaveLength(2)
expect(plan.products.map(p => p.upcCode)).toEqual(
  expect.arrayContaining(['010433218194', '10433218194', '863794026546', '930103105183']),
)
expect(plan.products.map(p => p.upcCode)).not.toContain('4.24E+11')
expect(plan.products.filter(p => p.upcCode === '731135748917')).toHaveLength(1)
const orange = plan.products.find(p => p.upcCode === '731135748917')
expect(orange).toMatchObject({ sourceId: '9', upcDescription: 'Jugo de Naranja 1L Pack 6' })
expect(plan.products.some(p => p.upcDescription === 'Jugo de Naranja Natural 1L')).toBe(false)
expect(plan.products.some(p => p.upcDescription === 'Pan Dulce Concha 4u')).toBe(false)
expect(plan.lines.filter(l => l.disposition === 'duplicate_exact')).toHaveLength(1)
expect(plan.lines.filter(l => l.disposition === 'duplicate_upc_conflict')).toHaveLength(1)
expect(plan.lines.filter(l => l.disposition === 'invalid').map(l => [l.lineNumber, l.reasons])).toEqual([
  [39, ['invalid_upc']],
  [45, ['invalid_upc']],
  [81, ['subcategory_category_mismatch']],
  [86, ['missing_category']],
  [91, ['missing_subcategory']],
  [101, ['invalid_date']],
])
const cereal = plan.products.find(p => p.upcCode === '930103105183')
expect(cereal?.upcDescription).toBe('Cereal Maíz Azucarado 500g, Pack 2')
expect(plan.lines.find(l => l.lineNumber === 116)?.notes).toContain('reconstructed')
expect(plan.products.find(p => p.sourceId === '116')?.dateAdded).toBe('2026-03-15T10:00:00Z')
expect(plan.subcategories.find(s => s.code === 'LAC-YOG')?.categoryCode).toBe('LAC')
```

- [ ] **Step 2: Correr la prueba y verla fallar**

Run: `npm test -- catalog-plan.spec.ts`
Expected: FAIL porque `buildCatalogPlan` no existe.

- [ ] **Step 3: Implementar el plan puro, el servicio y el comando**

La regla de clasificación vive en `buildCatalogPlan`, no repartida entre el servicio y la prueba. `LoadService` solo persiste. El comando llama `run` con la ruta del CSV por defecto y hace `console.log(JSON.stringify(summary, null, 2))`.

Añadir en `catalog-plan.spec.ts` el caso de fecha ambigua con un CSV de una línea cuyo día sea `02/03/2026 10:00`: la línea queda `invalid` con `invalid_date` y no produce producto. Añadir el caso `15/03/2026 10:00`, que sí normaliza.

- [ ] **Step 4: Correr la prueba y la carga real dos veces**

Run: `npm test -- catalog-plan.spec.ts`
Expected: PASS.

Run: `npm run load` y otra vez `npm run load`.
Expected: la primera impresión tiene `productsInserted: 112`, `productsUpdated: 0` y `productsUnchanged: 0`. Antes de la segunda, cambiar en SQL la `upc_description` del `source_id` `1` y poner `deleted_at = now()` en el producto `930103105183`. La segunda impresión tiene `productsInserted: 0`, `productsUpdated: 0`, `productsUnchanged: 112`, `rawStored: 120`, `duplicateExact: 1` y el conflicto del UPC `731135748917`. La descripción editada sigue igual. El cereal sigue con `deleted_at` no nulo y no aparece una segunda fila con ese UPC. `users.password_hash` de `admin@prueba.local` no contiene `Admin123!`. Después de esa comprobación, dejar `deleted_at` en null y restaurar la descripción del `source_id` `1`, para que el catálogo de las tareas siguientes siga activo.

- [ ] **Step 5: Commit**

```bash
git add backend
git commit -m "feat(load): cargar el CSV sin duplicar ni perder filas"
```

### Task 4: Login y guards

**Files:**
- Create: `backend/src/auth/auth-user.ts`
- Create: `backend/src/auth/dto/login.dto.ts`
- Create: `backend/src/auth/auth.service.ts`
- Create: `backend/src/auth/auth.controller.ts`
- Create: `backend/src/auth/auth.module.ts`
- Create: `backend/src/auth/jwt-auth.guard.ts`
- Create: `backend/src/auth/roles.guard.ts`
- Create: `backend/src/auth/roles.decorator.ts`
- Create: `backend/src/auth/public.decorator.ts`
- Create: `backend/src/auth/current-user.decorator.ts`
- Create: `backend/test/auth.e2e-spec.ts`
- Modify: `backend/src/app.module.ts`
- Modify: `backend/test/jest-e2e.json` si el scaffold no incluye el patrón de esta prueba

**Interfaces:**
- Consumes: `User`, `JWT_SECRET`, `JWT_EXPIRES_IN`, usuarios creados por `LoadService.run`.
- Produces:
  - `AuthService.login(username: string, password: string): Promise<{ accessToken: string }>`
  - `POST /auth/login` público.
  - Guards globales. Un handler sin `@Roles` deja pasar a cualquier `AuthUser`. Un handler con `@Roles('admin')` responde 403 si el rol no está.
  - `CurrentUser(): AuthUser`.

- [ ] **Step 1: Escribir la prueba que falla**

```ts
it('entra y firma rol y caducidad sin usar el secreto del cliente', async () => {
  const res = await request(app.getHttpServer())
    .post('/auth/login')
    .set('X-Jwt-Secret', 'secreto-del-front')
    .send({ username: 'admin@prueba.local', password: 'Admin123!' })
  expect(res.status).toBe(200)
  const payload = JSON.parse(Buffer.from(res.body.accessToken.split('.')[1], 'base64url').toString())
  expect(payload.role).toBe('admin')
  expect(payload.username).toBe('admin@prueba.local')
  expect(payload.exp - payload.iat).toBe(3600)
  const header = JSON.parse(Buffer.from(res.body.accessToken.split('.')[0], 'base64url').toString())
  expect(header.alg).toBe('HS256')
})

it('no revela la causa del fallo', async () => {
  const unknown = await request(app.getHttpServer()).post('/auth/login').send({ username: 'nadie@prueba.local', password: 'Admin123!' })
  const bad = await request(app.getHttpServer()).post('/auth/login').send({ username: 'admin@prueba.local', password: 'no-es' })
  expect(unknown.status).toBe(401)
  expect(bad.status).toBe(401)
  expect(unknown.body).toEqual({ message: 'Credenciales inválidas' })
  expect(bad.body).toEqual(unknown.body)
})

```

El `beforeAll` corre migraciones y `LoadService.run` sobre el CSV real. El rechazo del token en el body queda en la tarea 5, cuando `GET /products` ya existe. Esta tarea no deja una prueba apuntando a una ruta que todavía no está.

- [ ] **Step 2: Correr la prueba y verla fallar**

Run: `npm run test:e2e -- auth.e2e-spec.ts`
Expected: FAIL con 404 en `POST /auth/login`.

- [ ] **Step 3: Implementar auth**

`LoginDto`: `username` y `password` strings no vacíos. Si faltan, 400 del pipe, no 401. `JwtModule.registerAsync` lee `JWT_SECRET` y `JWT_EXPIRES_IN`. El guard lee solo `Authorization`. No registrar estrategia de passport.

- [ ] **Step 4: Correr la prueba y verla pasar**

Run: `npm run test:e2e -- auth.e2e-spec.ts`
Expected: PASS en login correcto, login incorrecto y usuario inexistente.

- [ ] **Step 5: Commit**

```bash
git add backend
git commit -m "feat(auth): agregar login con JWT HS256 que expira"
```

### Task 5: Consultas de catálogo

**Files:**
- Create: `backend/src/catalog/dto/product.response.ts`
- Create: `backend/src/catalog/products.service.ts` con `findAll` y `findOne` solamente en esta tarea; `create`, `update` y `remove` llegan en la tarea 6
- Create: `backend/src/catalog/products.controller.ts` con los dos GET
- Create: `backend/src/catalog/categories.service.ts`
- Create: `backend/src/catalog/categories.controller.ts`
- Create: `backend/src/catalog/catalog.module.ts`
- Modify: `backend/src/app.module.ts`
- Modify: `backend/test/api.e2e-spec.ts` (crearlo)

**Interfaces:**
- Consumes: `AuthUser`, entidades, `toUtcIso`, catálogo ya cargado.
- Produces:
  - `ProductsService.findAll(): Promise<ProductResponse[]>`
  - `ProductsService.findOne(id: number): Promise<ProductResponse>` lanza `NotFoundException` con mensaje `El producto no existe`
  - `CategoriesService.findAll(): Promise<CategoryResponse[]>`
  - `CategoriesService.findByCategory(categoryCode: string): Promise<SubcategoryResponse[]>` lanza `NotFoundException` con mensaje `La categoría no existe` si el código, ya en mayúsculas, no está
  - Rutas GET de la tabla de endpoints, con el guard global

`ProductResponse` incluye `categoryCode` tomado de `product.subcategory.categoryCode`, no de una columna del producto.

- [ ] **Step 1: Escribir la prueba que falla**

```ts
it('lista con fecha UTC y distingue el cero a la izquierda', async () => {
  const res = await agent.get('/products')
  expect(res.status).toBe(200)
  const upcs = res.body.map((p: { upcCode: string }) => p.upcCode)
  expect(upcs).toContain('010433218194')
  expect(upcs).toContain('10433218194')
  expect(upcs).not.toContain('4.24E+11')
  const first = res.body.find((p: { sourceId: string }) => p.sourceId === '1')
  expect(first.dateAdded).toBe('2025-11-26T17:03:38Z')
  expect(first.updatedDate).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
  expect(first.categoryCode).toBe('BEB')
  expect(first.subCategoryCode).toBe('BEB-ENE')
})

it('exige Bearer y no autentica con el body', async () => {
  const token = await login('manager@prueba.local', 'Manager123!')
  expect((await request(app.getHttpServer()).get('/products')).status).toBe(401)
  expect((await request(app.getHttpServer()).get('/products').send({ token })).status).toBe(401)
  expect((await agent.get('/products').set('Authorization', `Bearer ${token}`)).status).toBe(200)
})

it('devuelve 404 de producto y de categoria', async () => {
  expect((await agent.get('/products/999999')).status).toBe(404)
  expect((await agent.get('/products/999999')).body).toEqual({ message: 'El producto no existe' })
  expect((await agent.get('/categories/NO-EXISTE/subcategories')).status).toBe(404)
})

it('lista las subcategorias de la categoria', async () => {
  const res = await agent.get('/categories/LAC/subcategories')
  expect(res.body.map((s: { code: string }) => s.code).sort()).toEqual(['LAC-LEC', 'LAC-QUE', 'LAC-YOG'])
})
```

- [ ] **Step 2: Correr la prueba y verla fallar**

Run: `npm run test:e2e -- api.e2e-spec.ts`
Expected: FAIL con 404 en `GET /products`.

- [ ] **Step 3: Implementar las consultas**

El mapper de producto usa `toUtcIso` y no incluye `deletedAt`. La lista ordena por `id` ASC, carga la subcategoría y la categoría en la misma consulta, y solo devuelve filas con `deleted_at` null. `findOne` aplica el mismo filtro: una baja responde 404. El parámetro de categoría se normaliza con `trim` y mayúsculas antes de buscar.

- [ ] **Step 4: Correr la prueba y verla pasar**

Run: `npm run test:e2e -- api.e2e-spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend
git commit -m "feat(catalog): consultar productos, categorias y subcategorias"
```

### Task 6: Alta, edición y baja

**Files:**
- Create: `backend/src/catalog/dto/upsert-product.dto.ts`
- Modify: `backend/src/catalog/products.service.ts`
- Modify: `backend/src/catalog/products.controller.ts`
- Modify: `backend/test/api.e2e-spec.ts`

**Interfaces:**
- Consumes: `findAll` / `findOne`, `AuthUser`, check de UPC y FK de subcategoría.
- Produces:
  - `ProductsService.create(dto: UpsertProductDto, user: AuthUser): Promise<ProductResponse>`
  - `ProductsService.update(id: number, dto: UpsertProductDto, user: AuthUser): Promise<ProductResponse>`
  - `ProductsService.remove(id: number, user: AuthUser): Promise<void>` escribe `deleted_at` y `updated_date` con la hora UTC y `modified_by` con `user.username`. No borra la fila. Si el id no existe o `deleted_at` ya tiene valor, `NotFoundException` con mensaje `El producto no existe`.
  - `findAll`, `findOne` y `update` solo consideran `deleted_at` null. `create` y `update` tratan como ocupado cualquier `upc_code` de la tabla, también el de una baja.
  - `ProductResponse` no tiene `deletedAt`.
  - `POST /products` 201, `PATCH /products/:id` 200, `DELETE /products/:id` 204, todos con `@Roles('admin')`

Comportamiento que la prueba fija: campos obligatorios ausentes → 400 con `errors[].field`. UPC de otro producto, activo o dado de baja → 409 `{ message: 'El código UPC ya existe' }`. Subcategoría que no es de esa categoría → 400 con el mensaje de la sección Global Constraints. Id ausente, o ya dado de baja, en PATCH o DELETE → 404 `{ message: 'El producto no existe' }`. Manager → 403 en los tres verbos y 200 en GET. `dateAdded`, `addedBy`, `updatedDate`, `modifiedBy` y `token` en el body no cambian el recurso. Tras el POST, `addedBy` y `modifiedBy` son el username del token y las dos fechas cumplen el formato UTC sin milisegundos. Un UPC creado como `000000000099` se lee igual, no como `99`. La respuesta no trae `deletedAt`. Tras el 204, la fila sigue en `products` con `deleted_at` no nulo, `modified_by` igual al username del admin, y no sale en `GET /products` ni en el detalle.

- [ ] **Step 1: Escribir la prueba que falla**

Cubrir en `api.e2e-spec.ts` un producto efímero `upcCode: '000000000099'`:

```ts
it('el manager no escribe y el admin no puede pisar un UPC ni falsear la auditoria', async () => {
  const manager = await login('manager@prueba.local', 'Manager123!')
  const admin = await login('admin@prueba.local', 'Admin123!')
  const forbidden = await request(app.getHttpServer()).post('/products').set('Authorization', `Bearer ${manager}`).send(validBody)
  expect(forbidden.status).toBe(403)
  const created = await request(app.getHttpServer()).post('/products').set('Authorization', `Bearer ${admin}`).send({
    ...validBody,
    upcCode: '000000000099',
    dateAdded: '2000-01-01T00:00:00Z',
    addedBy: 'intruso',
    token: admin,
  })
  expect(created.status).toBe(201)
  expect(created.body.upcCode).toBe('000000000099')
  expect(created.body.addedBy).toBe('admin@prueba.local')
  expect(created.body.dateAdded).not.toBe('2000-01-01T00:00:00Z')
  const clash = await request(app.getHttpServer()).post('/products').set('Authorization', `Bearer ${admin}`).send({ ...validBody, upcCode: '010433218194' })
  expect(clash.status).toBe(409)
  expect(clash.body).toEqual({ message: 'El código UPC ya existe' })
  const removed = await request(app.getHttpServer()).delete(`/products/${created.body.id}`).set('Authorization', `Bearer ${admin}`)
  expect(removed.status).toBe(204)
  expect(created.body.deletedAt).toBeUndefined()
  expect((await request(app.getHttpServer()).get(`/products/${created.body.id}`).set('Authorization', `Bearer ${admin}`)).status).toBe(404)
  expect((await request(app.getHttpServer()).delete(`/products/${created.body.id}`).set('Authorization', `Bearer ${admin}`)).status).toBe(404)
  const occupied = await request(app.getHttpServer()).post('/products').set('Authorization', `Bearer ${admin}`).send({ ...validBody, upcCode: '000000000099' })
  expect(occupied.status).toBe(409)
  expect(occupied.body).toEqual({ message: 'El código UPC ya existe' })
})

it('rechaza la subcategoria de otra categoria y el campo obligatorio', async () => {
  const admin = await login('admin@prueba.local', 'Admin123!')
  const mismatch = await request(app.getHttpServer()).post('/products').set('Authorization', `Bearer ${admin}`).send({
    upcCode: '000000000098', upcDescription: 'x', categoryCode: 'BEB', subCategoryCode: 'LAC-LEC',
  })
  expect(mismatch.status).toBe(400)
  expect(mismatch.body.errors).toEqual(expect.arrayContaining([
    expect.objectContaining({ field: 'subCategoryCode', message: 'La subcategoría no pertenece a la categoría indicada' }),
  ]))
  const missing = await request(app.getHttpServer()).post('/products').set('Authorization', `Bearer ${admin}`).send({ upcDescription: 'x' })
  expect(missing.status).toBe(400)
  expect(missing.body.errors.map((e: { field: string }) => e.field)).toEqual(expect.arrayContaining(['upcCode', 'categoryCode', 'subCategoryCode']))
})
```

`validBody` usa `categoryCode: 'BEB'` y `subCategoryCode: 'BEB-AGU'`. La baja lógica deja el UPC ocupado, así que el `afterEach` borra físicamente solo la fila de prueba (`upc_code` `000000000099` y `000000000098`) con un `DELETE` SQL. No usa la ruta de la API para limpiar, y no toca las filas del CSV. Cada corrida puede usar esos mismos UPC porque el SQL los libera.

- [ ] **Step 2: Correr la prueba y verla fallar**

Run: `npm run test:e2e -- api.e2e-spec.ts`
Expected: FAIL con 404 en `POST /products`.

- [ ] **Step 3: Implementar escritura**

`UpsertProductDto` con class-validator: `upcCode` cumple `^[0-9]{11,12}$` después de transformar con `trim`; `categoryCode` y `subCategoryCode` obligatorios, `trim` y mayúsculas; `upcDescription` opcional, `trim`, máximo 500, default `''`. Mensajes de obligatoriedad: `El código UPC es obligatorio`, `La categoría es obligatoria`, `La subcategoría es obligatoria`. Formato de UPC: `El código UPC debe tener 11 o 12 dígitos`.

El servicio comprueba la pertenencia categoría/subcategoría después del pipe. El 409 sale de la consulta previa sobre toda la tabla, incluidas las bajas, y también del unique de Postgres si hay carrera (`QueryFailedError` de unique → 409 con el mismo mensaje). `remove` no ejecuta `DELETE` SQL: pone `deleted_at`, `updated_date` y `modified_by`. No borra categoría ni subcategoría. Un segundo DELETE del mismo id es 404.

- [ ] **Step 4: Correr la prueba y verla pasar**

Run: `npm run test:e2e -- api.e2e-spec.ts` y `npm test`
Expected: PASS. El catálogo cargado sigue en 112 productos activos después de la prueba, porque las filas efímeras se borran con SQL.

- [ ] **Step 5: Commit**

```bash
git add backend
git commit -m "feat(catalog): crear, editar y eliminar productos con roles"
```

### Task 7: Login y logout en el Front

**Files:**
- Create: `frontend/` con `npx create-next-app@16 frontend --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --disable-git --yes`
- Create: `frontend/src/lib/session.ts`
- Create: `frontend/src/lib/api.ts`
- Create: `frontend/src/app/login/page.tsx`
- Create: `frontend/src/components/auth-gate.tsx`
- Create: `frontend/src/components/nav-bar.tsx`
- Modify: `frontend/src/app/page.tsx`
- Modify: `frontend/package.json` scripts `dev` y `start` para fijar el puerto 3001
- Create: `frontend/.env.example` con `NEXT_PUBLIC_API_URL=http://localhost:3000`
- El `frontend/.env` local se copia de ese ejemplo y no se commitea

**Interfaces:**
- Consumes: `POST /auth/login` y el 401 `{ message: 'Credenciales inválidas' }`.
- Produces:
  - `readSession(): { username: string, role: 'admin' | 'manager' } | null`
  - `saveToken(accessToken: string): void` y `clearToken(): void`, clave `accessToken`
  - `api<T>(path: string, options?: { method?: string, body?: unknown }): Promise<T>` que pone Bearer, no pone `X-Jwt-Secret`, y si la respuesta es 401 borra el token y manda a `/login` salvo cuando `path` es `/auth/login`
  - `login(username: string, password: string): Promise<void>`

Si un flag de `create-next-app` no existe en la 16.5, se quita ese flag y se elige a mano TypeScript, Tailwind, ESLint, App Router y `src/`. No se inicializa otro git.

- [ ] **Step 1: Dejar el cliente y la pantalla**

No hay prueba automática de Front. El criterio comprobable es el del step 4.

`frontend/.env.example` contiene solo `NEXT_PUBLIC_API_URL=http://localhost:3000`. El `.env` del Front se copia de ahí y no entra a git. La pantalla de login tiene usuario, contraseña, botón “Entrar” y pinta `message` del 401. No hay enlace de registro. Al entrar, guarda el token y navega a `/products`.

`page.tsx` redirige según `readSession()`. `auth-gate.tsx` manda a `/login` si no hay token. La barra muestra `username`, `role` y “Cerrar sesión”.

- [ ] **Step 2: Arrancar API y Front**

Run: en `backend/`, `npm run start:dev`. En `frontend/`, `npm run dev`.
Expected: Front en `http://localhost:3001` y API en `http://localhost:3000`.

- [ ] **Step 3: Recorrer login y logout**

En el navegador: abrir `/products` sin sesión lleva a `/login`. Entrar con `admin@prueba.local` / `Admin123!` llega al catálogo y al recargar sigue la sesión. Entrar con la contraseña mala muestra `Credenciales inválidas` y no dice si falló el usuario. “Cerrar sesión” vuelve a `/login` y `/products` ya no abre el catálogo. Repetir el login con `manager@prueba.local` / `Manager123!`.

- [ ] **Step 4: Commit**

```bash
git add frontend
git commit -m "feat(front): agregar login y cierre de sesion"
```

### Task 8: Listado y detalle

**Files:**
- Create: `frontend/src/app/(catalog)/layout.tsx`
- Create: `frontend/src/app/(catalog)/products/page.tsx`
- Create: `frontend/src/app/(catalog)/products/[id]/page.tsx`
- Create: `frontend/src/components/product-table.tsx`

**Interfaces:**
- Consumes: `api`, `readSession`, `GET /products`, `GET /products/:id`, tipo de respuesta de producto.
- Produces: la tabla y el detalle. El layout de `(catalog)` envuelve con `AuthGate` y `NavBar`.

- [ ] **Step 1: Implementar las dos pantallas**

La tabla tiene las columnas Descripción, UPC, Categoría, Subcategoría, Alta y Modificación. Las fechas se escriben como texto de la API, en un elemento con clase mono, sin `new Date`. La descripción vacía se muestra como `Sin descripción`. Cada fila enlaza al detalle. El detalle muestra también `id`, `sourceId`, `addedBy` y `modifiedBy`, más las columnas de la tabla. Un id que la API responde 404 muestra `El producto no existe`.

El admin ve en la tabla un enlace “Nuevo” que puede ir a `/products/new` aunque esa página llegue en la tarea 9. El manager no ve “Nuevo”, “Editar” ni “Eliminar”.

- [ ] **Step 2: Comprobar en el navegador**

Con admin, el listado muestra el agua `010433218194` y el agua `10433218194` como códigos distintos, el cereal `Cereal Maíz Azucarado 500g, Pack 2`, una sola fila de `Jugo de Naranja 1L Pack 6` y ninguna de `Jugo de Naranja Natural 1L` ni de `Queso Crema 200g`. La fecha de alta del primer producto se lee `2025-11-26T17:03:38Z`. El detalle de ese producto muestra `addedBy` `dhernandez`. Con manager, el mismo listado y el mismo detalle, sin acciones de escritura.

- [ ] **Step 3: Commit**

```bash
git add frontend
git commit -m "feat(front): mostrar listado y detalle de productos"
```

### Task 9: Formulario, baja y rol manager

**Files:**
- Create: `frontend/src/components/product-form.tsx`
- Create: `frontend/src/app/(catalog)/products/new/page.tsx`
- Create: `frontend/src/app/(catalog)/products/[id]/edit/page.tsx`
- Modify: `frontend/src/components/product-table.tsx`
- Modify: `frontend/src/app/(catalog)/products/[id]/page.tsx`

**Interfaces:**
- Consumes: `api`, `readSession`, GET de categorías y subcategorías, POST, PATCH y DELETE.
- Produces: el formulario compartido por alta y edición. No envía `dateAdded`, `addedBy`, `updatedDate`, `modifiedBy` ni `token`.

- [ ] **Step 1: Implementar el formulario y la confirmación**

Al montar, `GET /categories`. Al elegir categoría, `GET /categories/:categoryCode/subcategories` y `subCategoryCode` vuelve a `''`. No se envía si falta uno de los tres obligatorios; el mensaje local usa las mismas frases de la API. La descripción puede ir vacía.

Éxito de alta o edición: navegar a `/products` y mostrar `Producto guardado`. Error 409: el texto `El código UPC ya existe` queda junto al campo UPC. Error 400: pintar `errors`. Manager que abre `/products/new` o la ruta de edición vuelve a `/products`.

Eliminar pide `window.confirm('¿Eliminar este producto?')`. Si cancela, el producto sigue. Si acepta, DELETE y el listado ya no lo incluye. No hay papelera. El manager no ve el botón.

- [ ] **Step 2: Comprobar en el navegador**

Como admin: crear un producto con UPC `000000000097`, categoría `SNK` y subcategoría `SNK-GAL`. El listado lo muestra y las fechas vienen en ISO con `Z`, con `addedBy` `admin@prueba.local`. Intentar crear otra vez `010433218194` muestra el mensaje de duplicado. Cambiar la categoría de `SNK` a `BEB` limpia la subcategoría y la lista pasa a subcategorías `BEB-*`. Editar la descripción del producto nuevo y ver el cambio en el detalle. Eliminarlo, cancelar una vez y confirmar después: desaparece.

Como manager: no hay botones de alta, edición ni baja. `GET` del listado sigue funcionando.

- [ ] **Step 3: Commit**

```bash
git add frontend
git commit -m "feat(front): registrar, editar y eliminar con confirmacion"
```

### Task 10: README, ia y prueba de levantado

**Files:**
- Modify: `README.md`
- Create: `ia/README.md`
- Modify: `ia/prompts/01-plan.md` solo si hace falta anotar una corrección de implementación; no borrar el prompt
- Modify: este plan solo para marcar checkboxes hechos, si el implementador los va tildando

**Interfaces:**
- Consumes: los comandos y los desvíos de este archivo.
- Produces: un README con el que un evaluador levanta base, carga, API y Front sin preguntar nada, y un `ia/README.md` con herramienta, prompt, plan, aceptado, modificado y descartado.

- [ ] **Step 1: Escribir los dos README**

Seguir la sección «README e ia/README.md». Incluir el ejemplo:

```http
POST /auth/login
Content-Type: application/json

{"username":"admin@prueba.local","password":"Admin123!"}
```

Y el de consulta:

```http
GET /products
Authorization: Bearer <accessToken>
```

Mencionar `npm test` y `npm run test:e2e` dentro de `backend/` como la cobertura de HU-E1 (campos obligatorios, UPC único, login y roles) y el select dependiente como HU-E3. Decir que HU-E2 no está, salvo que la tarea 11 se haya hecho.

- [ ] **Step 2: Probar el levantado como lo haría el evaluador**

Desde un catálogo vacío (`docker compose down -v`, `docker compose up -d`), arrancar la API, correr `npm run load`, arrancar el Front y repetir el recorrido de las tareas 7 a 9 con admin y con manager. La segunda `npm run load` no aumenta el número de productos.

- [ ] **Step 3: Commit**

```bash
git add README.md ia
git commit -m "docs: explicar como levantar el proyecto y las decisiones"
```

### Task 11: Salud de la API (solo si sobra tiempo)

No empezarla si la tarea 10 no está commiteada antes de las 21:10.

**Files:**
- Create: `backend/src/health/health.controller.ts`
- Create: `backend/src/health/health.module.ts`
- Modify: `backend/src/app.module.ts`
- Modify: `docker-compose.yml`
- Modify: `README.md` con una línea del endpoint

**Interfaces:**
- Consumes: el `DataSource` de TypeORM.
- Produces: `GET /health` público. 200 `{ "status": "ok", "database": "up" }` si `SELECT 1` responde. 503 `{ "status": "error", "database": "down" }` si no. El servicio `api` del compose usa esa ruta como healthcheck y publica el puerto 3000. El Front sigue corriendo en el host en el puerto 3001 para no mover el cierre a Docker.

- [ ] **Step 1: Prueba**

```ts
it('reporta la base', async () => {
  const res = await request(app.getHttpServer()).get('/health')
  expect(res.status).toBe(200)
  expect(res.body).toEqual({ status: 'ok', database: 'up' })
})
```

- [ ] **Step 2: Verla fallar, implementar, verla pasar**

Run: `npm run test:e2e -- api.e2e-spec.ts`
Expected: primero FAIL con 404, después PASS.

- [ ] **Step 3: Commit**

```bash
git add backend docker-compose.yml README.md
git commit -m "feat(health): reportar el estado de la API y la base"
```

---

## Autorevisión

- HU-01 queda en las tareas 2 y 3 (modelo, comando, relaciones, usuarios, segunda corrida). HU-02 en las tareas 5, 6, 8 y 9. HU-03 en las tareas 4 y 7. HU-04 en las tareas 6 y 9 (403 en API y botones ocultos). HU-E1 en las pruebas de las tareas 3 a 6. HU-E3 en la tarea 9. HU-E2 solo en la tarea 11.
- Los nombres `LoadSummary`, `CatalogPlan`, `ProductResponse`, `AuthUser`, `toUtcIso` y los códigos `invalid_upc`, `missing_category`, `missing_subcategory`, `invalid_date`, `subcategory_category_mismatch` se usan igual en diseño y tareas.
- La prueba del UPC con cero, la notación científica, el conflicto 9/101, el 30 de febrero y el token fuera del header están escritas en las tareas 3, 4 y 6.
- El plan no pega el cuerpo de los servicios. Donde hay una regla que el tipo no alcanza a decir (reconstrucción, fecha ambigua, primera fila gana), está escrita en «Decisiones de dato».

## Decisiones para aprobar

Ninguna de las decisiones ya tomadas se cae con el PDF o con el CSV. Las que este plan añade (reconstrucción de la línea 116, primera fila gana el UPC, las seis inválidas, descripción vacía permitida, TypeORM 0.3, comando en vez de `POST /load`, PATCH, pruebas adelantadas, select dependiente dentro de HU-02, recarga que no pisa el CRUD y baja lógica con `deleted_at`) están cerradas arriba.

No quedan decisiones abiertas.
