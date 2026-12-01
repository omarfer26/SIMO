# SIMO

Sistema web para la gestión integral de inventarios, ventas y trazabilidad de pedidos en pequeñas empresas del sector retail (comercio minorista tipo San Andresito / Alejandría). Trabajo de grado — UFPS, Ingeniería de Sistemas.

---

## 💻 Frontend (Aplicación Web)

El frontend de este sistema está desarrollado como una aplicación moderna, responsiva y orientada a la experiencia del usuario (UX).

### Tecnologías y Frameworks Utilizados

| Tecnología / Framework | Descripción |
| :--- | :--- |
| **Next.js (App Router)** | Framework de React para renderizado del lado del servidor (SSR), optimización de rutas y mejor SEO. |
| **React** | Librería principal para la construcción de interfaces de usuario mediante componentes reutilizables. |
| **Tailwind CSS** | Framework de CSS utility-first para diseño rápido, flexible y responsivo, sin necesidad de escribir CSS personalizado extenso. |
| **TypeScript** | Superset de JavaScript que añade tipado estático, reduciendo errores y mejorando la consistencia del código. |

### Características del Frontend
- Interfaz gráfica moderna, ágil y atractiva visualmente.
- Navegación rápida entre los diferentes módulos (Inventario, Ventas, Pedidos, Usuarios).
- Uso de componentes de interfaz modulares.

---

## 🛒 Backend Inventario y Ventas Retail - Guía de Docker

Este proyecto contiene el backend para el sistema de inventario y ventas retail desarrollado en **Node.js (Express)** conectado a una base de datos **PostgreSQL**, totalmente orquestado mediante **Docker y Docker Compose**.

### 🛠️ Tecnologías y Versiones Utilizadas

| Tecnología / Servicio | Versión de Imagen / Runtime | Descripción |
| :--- | :--- | :--- |
| **Node.js** | `node:18-alpine` | Runtime principal del backend (Entorno liviano Alpine) |
| **PostgreSQL** | `postgres:18-alpine` | Motor de Base de Datos Relacional |
| **Express.js** | `^4.x` | Framework Web para la API REST |
| **pg (node-postgres)** | `^8.x` | Cliente nativo de PostgreSQL para Node.js |
| **Docker Compose** | Especificación V2 | Orquestador de contenedores |

### 📁 Archivos de Configuración Docker

El entorno cuenta con los siguientes archivos en la raíz del proyecto:

1. **`Dockerfile`**: Define los pasos de construcción de la imagen de Node.js.
2. **`docker-compose.yml`**: Define y orquesta los servicios `db` (PostgreSQL) y `app` (Node.js API).
3. **`.dockerignore`**: Previene la copia no deseada de `node_modules` y archivos locales hacia la imagen.
4. **`.env`**: Archivo de variables de entorno con las credenciales y puertos del proyecto.

### ⚙️ Variables de Entorno (`.env`)

Asegúrate de tener un archivo `.env` en la raíz con el siguiente formato:

```env
DB_USER=postgres
DB_PASSWORD=123456
DB_HOST=localhost
DB_PORT=5432
DB_NAME=simo_retail
PORT=3000
SIMO_SEED=true
```

Al crear el contenedor por primera vez, PostgreSQL ejecuta automáticamente las migraciones de `backend/db/migrations` y los datos de prueba de `backend/db/seeds` (ver `backend/db/README.md`).

**Requisitos Previos**: Tener Docker Desktop instalado y en ejecución.

#### 1. Construir e Iniciar los Contenedores
Ejecuta el siguiente comando en la terminal desde la raíz del proyecto:

```bash
docker-compose up -d --build
```
*(O utilizando la sintaxis moderna de Docker CLI: `docker compose up -d --build`)*

- `--build`: Fuerza la reconstrucción de la imagen del backend con los cambios más recientes.
- `-d`: Inicia los servicios en segundo plano (detached mode).

#### 2. Verificar el Estado de los Servicios
Para confirmar que los contenedores están activos y ejecutándose:

```bash
docker ps
```
Deberías ver dos contenedores activos:
- `retail_backend` (Puerto 3000)
- `retail_db` (Puerto 5432)

#### 3. Ver Logs en Tiempo Real
Para revisar la consola y depurar tu aplicación o la base de datos:

- **Logs del Backend (Node.js)**:
  ```bash
  docker logs retail_backend -f
  ```
- **Logs de PostgreSQL**:
  ```bash
  docker logs retail_db -f
  ```

#### 4. Detener los Servicios
Detener los contenedores conservando los datos:
```bash
docker-compose down
```

Detener los contenedores y reiniciar la Base de Datos limpia (elimina volúmenes):
```bash
docker-compose down -v
```

### 🗄️ Conexión a la Base de Datos (DBeaver / pgAdmin / VS Code)
Puedes conectarte desde cualquier cliente local con los siguientes datos:
- **Host**: localhost
- **Puerto**: 5432
- **Base de Datos**: simo_retail
- **Usuario**: postgres
- **Contraseña**: 123456

### 🧪 Prueba del Endpoint (POST `/api/products`)
Una vez levantados los contenedores, puedes probar el endpoint de creación de productos ejecutando la siguiente solicitud:

- **Método**: POST
- **URL**: `http://localhost:3000/api/products`
- **Headers**: `Content-Type: application/json` y `Authorization: Bearer <token>` (rol `INVENTARIO` o `ADMIN`; el token se obtiene en `POST /api/auth/login`)
- **Body**:

```json
{
  "id_categoria": 1,
  "id_unidad": 1,
  "sku": "7701234567890",
  "nombre": "Teclado Mecánico RGB",
  "descripcion": "Teclado para juegos con switches red",
  "precio_compra": 45.00,
  "precio_venta": 75.00,
  "stock_minimo_bodega": 10,
  "stock_minimo_almacen": 5
}
```

> **Catálogo protegido.** `GET /api/products` exige sesión (cualquier rol) y devuelve también `stock_bodega`, `stock_almacen`, `categoria` y `unidad`; al Vendedor le llega `precio_compra: null` (costo confidencial). `POST` y `PUT /api/products/:id` son de `INVENTARIO` y `ADMIN`. Cambiar un precio deja el registro `CAMBIO_PRECIO` en la auditoría (migración 023).

## 👤 Endpoints de Usuarios (SCRUM-22, SCRUM-23)

> Protegidos con JWT (`Authorization: Bearer <token>` de `POST /api/auth/login`). Listar y consultar: `ADMIN` y `GERENTE`; crear, editar y cambiar estado: `ADMIN`.

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| POST | `/api/users` | Crea un usuario. Body: `id_rol`, `nombre_completo`, `correo`, `usuario`, `password` (mín. 8) |
| GET | `/api/users` | Lista paginada (todos los roles: el POS y el formulario de traslados la usan). Query opcional: `page`, `limit` (1-100, por defecto 10), `estado` (`true`/`false`), `id_rol`, `rol` (`ADMIN`, `GERENTE`, `INVENTARIO`, `VENDEDOR`), `q` (busca en nombre, correo o usuario) |
| GET | `/api/users/:id` | Detalle de un usuario |
| PUT | `/api/users/:id` | Edita `id_rol`, `nombre_completo`, `correo` y/o `usuario` (al menos uno). No cambia la contraseña ni el estado. No permite quitar el rol al último administrador activo (`409`) |
| PATCH | `/api/users/:id/status` (alias `/estado`) | Activa o inactiva: `{ "estado": true \| false }`. Inactivar corta de inmediato las sesiones abiertas e impide el login. No permite inactivar al último administrador activo (`409`) |

Ejemplo: `GET /api/users?rol=VENDEDOR&estado=true&page=1&limit=10`

```json
{
  "data": [
    { "id_usuario": 4, "nombre_completo": "Vendedor SIMO", "correo": "vendedor@simo.local", "usuario": "vendedor",
      "estado": true, "id_rol": 4, "rol_codigo": "VENDEDOR", "rol_nombre": "Vendedor",
      "bloqueado_hasta": null, "ultimo_acceso": null, "creado_en": "...", "actualizado_en": "..." }
  ],
  "pagination": { "page": 1, "limit": 10, "total": 1, "totalPages": 1 }
}
```

Errores: `400` parámetros inválidos, `404` usuario inexistente, `409` correo o usuario duplicado (en `PUT`, si pertenecen a **otro** usuario) o intento de dejar el sistema sin administradores. Formato: `{ "error": "Bad Request", "message": "..." }`. La contraseña nunca se devuelve.

**Pruebas automáticas** (requieren la base creada con el seed): `npm test`

### 📦 Ingreso de mercancía a Bodega (SCRUM-94 / HU-05)

> Pendiente de protección con JWT + roles `INVENTARIO` / `ADMIN` (SCRUM-16 / SCRUM-18). Mientras tanto, el usuario responsable se envía en `id_usuario`.

`POST /api/inventory/entries` registra una compra a proveedor: suma **únicamente** al stock de Bodega y deja el movimiento en el Kardex, todo en una sola operación atómica.

| Campo | Obligatorio | Descripción |
| :--- | :--- | :--- |
| `id_producto` o `sku` | Sí (uno de los dos) | Producto que ingresa; debe existir y estar activo |
| `cantidad` | Sí | Mayor a cero; entera si el producto se maneja por unidad, hasta 3 decimales si es por kg / g / L |
| `id_usuario` | Sí (temporal) | Usuario responsable del ingreso |
| `costo_unitario` | No | Costo de esta compra; por defecto, el precio de compra del producto |
| `id_proveedor` | No | Proveedor de la mercancía |
| `documento_referencia` | No | Número de la factura o remisión del proveedor |
| `observacion` | No | Nota libre (máx. 500 caracteres) |

```json
{ "sku": "ELEC-001", "cantidad": 10, "id_usuario": 3, "id_proveedor": 1, "documento_referencia": "FAC-0001" }
```

Respuesta `201`:

```json
{
  "message": "Ingreso a Bodega registrado exitosamente",
  "movimiento": { "id_movimiento": 1, "tipo_movimiento": "ENTRADA_COMPRA", "ubicacion_destino": "BODEGA",
                  "cantidad": "10.000", "costo_unitario": "58400.00", "saldo_bodega": "10.000", "saldo_almacen": "0.000",
                  "id_usuario": 3, "id_proveedor": 1, "documento_referencia": "FAC-0001", "observacion": null, "fecha_movimiento": "..." },
  "producto": { "id_producto": 1, "sku": "ELEC-001", "nombre": "Audífonos Bluetooth X200",
                "stock_bodega": "10.000", "stock_almacen": "0.000", "stock_total": "10.000" }
}
```

Errores: `400` datos inválidos (p. ej. "La cantidad ingresada debe ser mayor a cero"), `404` producto inexistente, `409` producto inactivo.

### 🧾 Compras a proveedor (SCRUM-45)

> Protegido con JWT; roles `INVENTARIO` / `ADMIN` (consulta también `GERENTE`).

`POST /api/inventory/purchases` registra una compra con varias líneas y, por defecto, la **confirma**: todas las líneas ingresan a Bodega en una sola operación con el procedimiento `sp_confirmar_compra`. Si una línea es inválida no se registra nada.

```json
{ "id_proveedor": 1, "documento_referencia": "FAC-0001",
  "lineas": [ { "sku": "ELEC-001", "cantidad": 10, "costo_unitario": 58000 }, { "id_producto": 3, "cantidad": 2.5 } ] }
```

- `confirmar: false` la deja en `BORRADOR` sin mover el stock.
- Sin `costo_unitario`, la línea usa el precio de compra del producto.
- `GET /api/inventory/purchases/:id` devuelve la compra con sus líneas y el stock actual de cada producto.
- Errores: `400` datos inválidos o producto repetido, `404` producto o compra inexistente, `409` producto inactivo.
- Una compra confirmada no se puede modificar (lo impide la base de datos).

### 🔧 Ajustes manuales de stock (SCRUM-42)

> Protegido con JWT; roles `INVENTARIO` / `ADMIN`. Contrato del formulario del frontend (SCRUM-38).

`POST /api/inventory/adjustments` (alias `/api/inventory/adjust`) corrige el stock de **una** ubicación por mermas, daños o sobrantes de conteo:

```json
{ "id_producto": 1, "tipo_movimiento": "AJUSTE_NEGATIVO", "ubicacion": "ALMACEN", "cantidad": 3, "motivo": "3 unidades llegaron con la caja rota" }
```

Responde `201`:

```json
{ "message": "Ajuste registrado",
  "ajuste": { "id_movimiento": 123, "fecha_movimiento": "...", "tipo_movimiento": "AJUSTE_NEGATIVO", "ubicacion": "ALMACEN",
              "cantidad": "3.000", "saldo_bodega": "8.000", "saldo_almacen": "1.000", "costo_unitario": "...", "motivo": "...", "id_usuario": 3, "id_producto": 1 } }
```

- `motivo` es obligatorio (se acepta también `justificacion`); el responsable sale del token.
- Opcional `costo_unitario` (si no, se usa el precio de compra del producto).
- La función `fn_registrar_ajuste` (migración 014) bloquea el producto, cambia el stock, deja el movimiento en el Kardex y el registro `AJUSTE_INVENTARIO` en `log_auditoria`, todo o nada.
- Errores: `400` dato inválido o motivo vacío, `404` producto inexistente, `409` stock insuficiente en esa ubicación o producto inactivo.

### 📒 Kardex de un producto (SCRUM-43)

> Protegido con JWT; roles `INVENTARIO` / `ADMIN` / `GERENTE` (el Vendedor no ve costos). Contrato de la tabla del frontend (SCRUM-39).

`GET /api/inventory/kardex/:id_producto` devuelve el historial **completo y en orden cronológico**, con los saldos y la valorización que recalcula `fn_kardex_producto` (migración 012):

```json
{ "producto": { "id_producto": 1, "sku": "ELEC-001", "nombre": "...", "unidad": "und", "stock_bodega": "8.000", "stock_almacen": "4.000",
                "stock_total": "12.000", "valor_inventario": "717619.20", "consistente": true },
  "movimientos": [ { "id_movimiento": 101, "fecha_movimiento": "...", "tipo_movimiento": "SALIDA_VENTA",
                     "entrada_bodega": "0", "salida_bodega": "0", "entrada_almacen": "0", "salida_almacen": "3.000",
                     "saldo_bodega": "8.000", "saldo_almacen": "4.000", "saldo_total": "12.000",
                     "costo_unitario": "59801.60", "costo_promedio": "59801.60", "saldo_valorizado": "717619.20",
                     "saldo_coincide": true, "documento_referencia": null, "motivo": null,
                     "id_usuario": 4, "nombre_usuario": "Vendedor SIMO", "id_venta": 1112, "id_pedido": null, "id_compra": null } ] }
```

- Filtros opcionales `?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` (inclusivos, hora de Colombia) o fecha y hora ISO 8601. Filtrar no cambia los saldos: siempre se calculan desde el primer movimiento.
- `saldo_coincide: false` marca un movimiento cuyo saldo guardado no cuadra; `producto.consistente` resume la auditoría del producto.
- Errores: `400` id o fechas inválidas, `404` producto inexistente.

`GET /api/inventory/kardex-audit` (roles `INVENTARIO` / `ADMIN` / `GERENTE`, SCRUM-169) audita todo el Kardex: el saldo de cada producto contra su stock y cada movimiento contra su documento (ventas, anulaciones, pedidos, cancelaciones, compras y ajustes). Responde `{ resumen: { consistente, productos_revisados, movimientos_revisados, productos_inconsistentes, documentos_inconsistentes, observaciones }, productos_inconsistentes: [...], documentos: [ { documento, id_documento, id_producto, sku, ubicacion, problema, esperado, registrado } ] }`, con un máximo de 500 observaciones por lista. La misma auditoría corre todas las noches a las 00:30 y deja una alerta en el registro del servidor si encuentra diferencias.

### 📝 Pedidos de clientes (SCRUM-81 / HU-10)

> Protegido con JWT. Opera el `VENDEDOR`; el `INVENTARIO` alista y consulta; `GERENTE` y `ADMIN` son de solo lectura (matriz EP-04).

`POST /api/orders` registra el pedido en estado `REGISTRADO`:

```json
{ "id_cliente": 1, "fecha_entrega_pactada": "2026-10-30", "direccion_entrega": "Calle 10 # 5-20", "observaciones": "En la mañana",
  "lineas": [ { "id_producto": 1, "cantidad": 3 }, { "sku": "FERR-001", "cantidad": 1.25 } ] }
```

- Responde `201` con `{ message, pedido }`: cabecera, `lineas` (con `disponible` según el stock de hoy) e `historial` de estados.
- El precio de cada línea es el **precio de venta vigente** del producto; el total lo calcula la base (migración 015).
- Una fecha sin hora se pacta para el final de ese día (hora de Colombia) y no puede estar en el pasado.
- **No descuenta stock**: eso ocurre al pasar a `EN_PREPARACION` (SCRUM-61). Si hoy no alcanza, la respuesta trae `advertencia`.
- Errores: `400` datos inválidos o producto repetido, `404` cliente o producto inexistente, `409` cliente o producto inactivo.

Consulta:

- `GET /api/orders?desde=AAAA-MM-DD&hasta=AAAA-MM-DD&estado=&id_cliente=` → `{ data: [ { id_pedido, nombre_cliente, nombre_usuario, estado, fecha_solicitud, fecha_entrega_pactada, total, vencido, cantidad_productos, ... } ] }` (contrato de la lista del frontend, SCRUM-125), más recientes primero. **Sin `desde`, `hasta` ni `id_cliente`** trae los últimos 180 días más todos los pedidos abiertos, aunque sean más antiguos (SCRUM-168); para pedidos cerrados más viejos se usa el rango de fechas o el historial del cliente.
- `GET /api/orders/:id` → `{ pedido }` con líneas e historial.
- Desde `EN_PREPARACION` las líneas del pedido ya no se pueden modificar (lo impide la base de datos).

#### Cambio de estado (SCRUM-61)

`PATCH /api/orders/:id/status` (alias `/estado`), roles `VENDEDOR` (ciclo completo) e `INVENTARIO` (solo `EN_PREPARACION` y `LISTO`):

```json
{ "estado": "EN_PREPARACION" }
{ "estado": "CANCELADO", "motivo": "El cliente desistió" }
```

- Ciclo de un paso a la vez: `REGISTRADO → CONFIRMADO → EN_PREPARACION → LISTO → ENTREGADO`; `CANCELADO` desde cualquier estado antes de `ENTREGADO`, **con motivo**.
- Al pasar a `EN_PREPARACION` se **descuenta el stock** de cada línea: primero del Almacén y luego de Bodega (RN-02), con movimientos `SALIDA_PEDIDO` en el Kardex. Si a una línea no le alcanza, no se descuenta nada y el pedido no avanza.
- Al cancelar un pedido que ya descontó, cada cantidad vuelve a su ubicación (`REVERSO_PEDIDO`) y la cancelación queda en `log_auditoria`.
- Responde `200` con `{ message, id_pedido, estado, pedido }` (el frontend lee `estado`).
- Errores: `400` estado inválido o cancelación sin motivo, `403` el rol no puede llevar el pedido a ese estado, `404` pedido inexistente, `409` transición fuera del ciclo o stock insuficiente.
- Todo ocurre en la función `fn_cambiar_estado_pedido` (migración 016), en una sola transacción.

#### Cancelación de pedidos (SCRUM-100 / HU-11 / CU-13)

`POST /api/orders/:id/cancel` (alias `/cancelar`), rol `VENDEDOR`, para el modal "Cancelar pedido":

```json
{ "causa": "El cliente ya no lo necesita" }
```

- Antes de `ENTREGADO`. Si el pedido ya descontó stock (`EN_PREPARACION` o `LISTO`), cada cantidad vuelve a su ubicación de origen (`REVERSO_PEDIDO` en el Kardex).
- Responde `200` con `{ message, id_pedido, estado, comprobante, pedido }`. `message` es *"Pedido cancelado e inventario devuelto"* (o *"Pedido cancelado"* si no había stock que devolver) y `comprobante` = `{ fecha, nombre_usuario, causa, estado_anterior, reversion: [ { sku, ubicacion, cantidad, saldo_bodega, saldo_almacen } ] }`.
- El comprobante sale del registro inalterable `CANCELACION_PEDIDO` de `log_auditoria` (CU-13 RB-3).
- Errores con los mensajes del CU: `400` *"La causa de cancelación es obligatoria."* (EX-2), `409` *"No se puede cancelar un pedido ya entregado. Utilice el módulo de anulación si aplica."* (EX-1) o pedido ya cancelado, `404` pedido inexistente.
- `PATCH /api/orders/:id/status` con `{ "estado": "CANCELADO", "motivo": "..." }` hace lo mismo y también responde el comprobante.

#### Pedido entregado a venta (SCRUM-62 / HU-12)

`POST /api/orders/:id/convert-to-sale` (alias `/convertir-venta`), rol `VENDEDOR`:

```json
{ "metodo_pago": "NEQUI", "descuento": 1000 }
```

- Solo para pedidos `ENTREGADO`, una sola vez. La venta toma el cliente y las líneas del pedido y queda enlazada a él.
- **No mueve stock**: ya se descontó al pasar el pedido a `EN_PREPARACION`.
- `metodo_pago` es el código (`EFECTIVO`, `NEQUI`, `DAVIPLATA`, `TRANSFERENCIA`, `TARJETA`, `OTRO`); también se acepta `id_metodo_pago`. Precios con IVA incluido: `impuestos = 0`, `total = subtotal − descuento`.
- Responde `201` con `{ message, venta }` (sin costos). El pedido muestra `id_venta` en `GET /api/orders` y `GET /api/orders/:id`.
- Errores: `400` método de pago o descuento inválido, `404` pedido inexistente, `409` pedido no entregado o ya convertido.

### 🧑‍🤝‍🧑 Gestión de clientes (SCRUM-98 / HU-09)

> Pendiente de protección con JWT + roles `VENDEDOR` / `GERENTE` / `ADMIN` (SCRUM-16 / SCRUM-18).

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| POST | `/api/customers` | Registra un cliente. Body: `identificacion` y `nombre` (obligatorios), `tipo_identificacion` (`CC` por defecto; `CE`, `NIT`, `TI`, `PAS`), `telefono`, `correo`, `direccion` |
| GET | `/api/customers` | Lista paginada. Query: `q` (documento por prefijo, aunque se escriba con puntos, o nombre), `estado` (`true`/`false`), `page`, `limit` (1-100, por defecto 10). Pensado para el autocompletado del POS |
| GET | `/api/customers/document/:documento` | Busca por documento exacto |
| GET | `/api/customers/:id` | Detalle del cliente |
| PUT | `/api/customers/:id` | Edita `nombre`, `telefono`, `correo`, `direccion` o `estado`. **El documento no se puede modificar** |
| GET | `/api/customers/:id/history` | Historial: resumen (compras completadas, total comprado, última compra, pedidos abiertos) y las últimas compras y pedidos (`limit`, por defecto 20) |

- El documento se guarda sin puntos ni espacios: `1.090.123.456` → `1090123456`.
- Si el documento ya existe, `POST` responde `409` con el mensaje *"El documento de identidad ya se encuentra registrado."* y devuelve el cliente existente en `cliente`, para cargarlo en pantalla.
- Errores: `400` datos inválidos, `404` cliente inexistente, `409` documento duplicado.

---

### 🔁 Traslados Bodega → Almacén (HU-06 / SCRUM-95)

> Roles `INVENTARIO` / `ADMIN`. Contrato del formulario del frontend (SCRUM-124).

`POST /api/inventory/transfers` con `{ "id_producto": 1, "cantidad": 3, "id_responsable": 2, "motivo": "Surtir vitrina" }`. Resta de Bodega, suma al Almacén y registra `TRASLADO_INTERNO` en el Kardex (función `fn_registrar_traslado`, migración 021). Responde `201` con `{ message, traslado: { id_movimiento, fecha_movimiento, cantidad, saldo_bodega, saldo_almacen, id_responsable, ... } }`. Errores: `400` dato inválido, `404` producto inexistente, `409` stock insuficiente en Bodega o producto inactivo.

### 🛒 Ventas POS y anulación (HU-07, CU-11 / SCRUM-53, SCRUM-54, SCRUM-96)

`POST /api/sales` (roles `VENDEDOR`, `ADMIN`), contrato del POS:

```json
{ "metodo_pago": "NEQUI", "id_cliente": null, "descuento": 0, "referencia_pago": "M1234567",
  "detalles": [ { "id_producto": 1, "cantidad": 2 } ] }
```

- La venta completa ocurre en `fn_registrar_venta` (migración 020): valida contra el stock total (RN-01), descuenta primero del Almacén y luego de Bodega (RN-02) y deja el Kardex, todo o nada.
- **Los precios y totales los calcula el servidor**: `precio_unitario`, `subtotal` y `total` que mande el navegador se ignoran. Precios con IVA incluido (`impuestos = 0`).
- `id_vendedor` opcional: vendedor en turno de una caja compartida.
- Responde `201` con `{ message, venta: { id_venta, fecha_venta, total, detalles: [...] } }`. Errores: `400` dato inválido, `404` producto inexistente, `409` stock insuficiente.

Consulta: `GET /api/sales?desde=&hasta=&estado=` (roles `VENDEDOR`, `GERENTE`, `ADMIN`; últimos 180 días por defecto) devuelve `{ data: [...] }` en el formato `VentaHistorial` del frontend; `GET /api/sales/:id`; `GET /api/sales/daily-summary?fecha=` (arqueo de caja por método de pago).

Anulación: `POST /api/sales/:id/cancel` (alias `/annul`) con `{ "motivo": "...", "auth_email": "gerente@...", "auth_password": "..." }`. La autoriza un Gerente o Administrador con sus credenciales (o su propia sesión). Devuelve cada cantidad a su ubicación de origen y deja `ANULACION_VENTA` en la auditoría. Errores: `400` sin motivo, `401` credenciales del autorizador incorrectas, `403` el autorizador no es Gerente/Administrador, `404` venta inexistente, `409` ya anulada.

### 💳 Pagos por billetera virtual y conciliación (SCRUM-78)

Cada venta con `NEQUI`, `DAVIPLATA` o `TRANSFERENCIA` (del POS o de un pedido convertido) crea un pago `PENDIENTE` con su `referencia_pago` (migración 022). No hay integración bancaria: se guarda el soporte y el resultado de la revisión manual.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/payments/wallet?estado=&metodo=&desde=&hasta=&referencia=` | Pagos digitales con su estado y un `resumen` (pendientes, conciliados, rechazados y montos). `GERENTE`, `ADMIN` |
| POST | `/api/payments/wallet-conciliation` | `{ "id_venta": 10, "estado": "CONCILIADO" \| "RECHAZADO" \| "PENDIENTE", "observacion": "...", "referencia": "..." }`. Rechazar exige observación; una venta anulada no se concilia (`409`). `GERENTE`, `ADMIN` |
| PUT | `/api/payments/wallet/:id_venta/receipt?nombre=archivo.pdf` | Sube el comprobante: el cuerpo es el archivo (JPG, PNG, WEBP o PDF, máx. 5 MB) con su `Content-Type`. Alias: `POST /api/sales/:id/comprobante`. `VENDEDOR`, `GERENTE`, `ADMIN` |
| GET | `/api/payments/wallet/:id_venta/receipt` | Descarga el comprobante. `GERENTE`, `ADMIN` |

### 📊 Dashboard, alertas, reportes y auditoría (SCRUM-67, 68, 69, 76, 77 / HU-13, HU-14, HU-15)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/dashboard/metrics` | Ventas del mes y del día, valor del inventario, 5 productos más vendidos, pedidos abiertos y vencidos, pagos por conciliar. `ADMIN`, `GERENTE` |
| GET | `/api/dashboard/alerts` | Alertas duales: `SURTIR` (Almacén en su mínimo y hay en Bodega) y `COMPRAR` (Bodega en su mínimo). Gerente y Administrador reciben además `pedidos_vencidos` (los 100 más atrasados) y `total_pedidos_vencidos`. `ADMIN`, `GERENTE`, `INVENTARIO` |
| GET | `/api/reports` | Catálogo de reportes `{ data: [ { id_reporte, nombre, descripcion, categoria, formato, periodo, fecha_generacion, tamano_bytes, nombre_archivo } ] }`. Responde al instante: los archivos se generan en segundo plano y al descargarlos; uno aún no generado llega con `tamano_bytes: null`. `ADMIN`, `GERENTE` |
| GET | `/api/reports/:id/download` | Descarga el Excel o PDF, generado con los datos del momento y los datos de la empresa en el encabezado |
| GET | `/api/audit?desde=&hasta=&accion=` | Log de auditoría `{ data: [ { id_log, fecha, nombre_usuario, nombre_autorizador, accion, entidad, id_entidad, justificacion, datos_anteriores, datos_nuevos, direccion_ip } ] }`. Solo lectura. `ADMIN`, `GERENTE` |

- El log lo escriben las funciones de la base en la misma transacción de la operación: `AJUSTE_INVENTARIO`, `CANCELACION_PEDIDO`, `ANULACION_VENTA` y `CAMBIO_PRECIO`.
- Tarea de medianoche (`cron/auditarPedidos.js`, SCRUM-69): consolida los pedidos vencidos. "Vencido" no es un estado: se calcula con la fecha pactada.

## 🚀 Despliegue

El despliegue del sistema (PostgreSQL, API, frontend, respaldos diarios y Cloudflare Tunnel) está en la carpeta `deploy/`. Ver `deploy/README.md` para la operación, `deploy/DRP.md` para el plan de recuperación ante desastres (respaldos, restauración verificada, RPO/RTO) y `deploy/GUIA_EQUIPO.md` para conectarse a la base de datos compartida.

**Integración continua (SCRUM-172):** cada Pull Request ejecuta en GitHub Actions las 251 pruebas SQL, las pruebas de integración y unitarias de la API y la compilación del frontend; al llegar a `main` se aplican las migraciones en Neon, se audita el inventario y se despliega la API (`.github/workflows/ci.yml`, detalles en `deploy/README.md`).

**Producción con Docker (SCRUM-173):** la API se publica en Render con la imagen de `backend/Dockerfile` (`render.yaml`) enlazada a Neon; `docker-compose.prod.yml` levanta esa misma imagen en cualquier servidor y aplica las migraciones (perfil `migraciones`). En producción `JWT_SECRET` es obligatoria.
```
