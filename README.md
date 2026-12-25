# cita.me.api

API REST de Cita.me para autenticacion, gestion de usuarios, proveedores, catalogos y citas.

## Descripcion

Este proyecto expone los endpoints backend del ecosistema Cita.me.

- Registro/login con JWT (access + refresh token)
- Gestion de usuarios y foto de perfil
- Gestion completa de proveedores (sucursales, empleados, servicios, horarios, documentacion)
- Gestion de citas y confirmaciones
- Catalogos de categorias, ciudades, estados y status
- Documentacion OpenAPI con Swagger UI

## Stack Tecnologico

- Node.js + TypeScript
- Express
- PostgreSQL (`pg`)
- Redis (`ioredis`) para blacklist de JWT
- Zod para validacion de payloads
- Swagger (`swagger-ui-express`, `swagger-jsdoc`)

## Arquitectura

El proyecto esta organizado por features:

- `controller`: capa HTTP
- `service`: logica de negocio
- `repository`: acceso a datos (queries SQL)
- `schema`: validacion y tipos con Zod
- `routes`: definicion de rutas

Tambien incluye:

- middlewares (`auth`, `validate`, `error`)
- configuracion (`env`, `database`, `redis`, `swagger`)
- utilidades (`logger`, `response`)

## Requisitos

- Node.js 18+
- npm 9+
- PostgreSQL 13+
- Redis 6+

## Variables de Entorno

Crear archivo `.env` en la raiz del proyecto (`cita.me.api/.env`) con:

```env
PORT=3000
NODE_ENV=development

DATABASE_URL=postgresql://usuario:password@localhost:5432/citame
REDIS_URL=redis://localhost:6379

JWT_SECRET=tu_jwt_secret
JWT_REFRESH_SECRET=tu_jwt_refresh_secret
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
```

## Instalacion

```bash
npm install
```

## Comandos Disponibles

### Desarrollo

```bash
npm run dev
```

Levanta el servidor con recarga automatica en cambios (`ts-node-dev`).

### Build

```bash
npm run build
```

Compila TypeScript a `dist/`.

### Produccion

```bash
npm run start
```

Ejecuta la app compilada desde `dist/server.js`.

### Lint

```bash
npm run lint
```

Ejecuta ESLint sobre `src`.

## Comandos de Base de Datos

Este proyecto incluye el script:

- `migrations/001_initial_schema.sql`

Ejemplo para ejecutar la migracion inicial manualmente:

```bash
psql "postgresql://usuario:password@localhost:5432/citame" -f migrations/001_initial_schema.sql
psql "postgresql://usuario:password@localhost:5432/citame" -f migrations/002_appointment_rescheduling.sql
```

En bases de datos existentes, ejecuta la migracion `002` antes de usar las propuestas de cambio de cita.

## Correr la API

1. Levanta PostgreSQL y Redis
2. Configura `.env`
3. Ejecuta migraciones SQL
4. Inicia la API:

```bash
npm run dev
```

Servidor por defecto:

- API: `http://localhost:3001`
- Healthcheck: `GET /health`
- Swagger UI: `http://localhost:3001/docs`

## Seguridad y Middlewares

- `helmet` para headers de seguridad
- `cors` habilitado globalmente
- `morgan` para logging HTTP
- Rate limiting:
	- Global: 100 requests / 15 min / IP
	- Auth: 20 requests / 15 min / IP
- Auth JWT con middleware `authenticate`
- Blacklist de tokens revocados en Redis

## Endpoints Principales

### Edicion de perfil de proveedor

`PUT /proveedores/:id/profile` requiere un bearer token del propietario. Guarda
en una transaccion el nombre comercial, descripcion, direccion, telefono,
WhatsApp, nuevos servicios y cambios de horarios. Los horarios nuevos omiten
`id`; los existentes deben incluir el `id` devuelto por `GET /proveedores/:id`.
Los dias se numeran del 0 (domingo) al 6 (sabado). Un horario existente que ya
no corresponde al proveedor o un horario nuevo para un dia ya registrado
produce un error 409 y no guarda ningun cambio.

```json
{
  "nombre_comercial": "Mi negocio",
  "descripcion": "Descripcion",
  "direccion": "Direccion",
  "telefono": "1234567890",
  "whatsapp": "1234567890",
  "servicios": [{ "name": "Servicio", "descripcion": "", "duration": 30, "precio": 100 }],
  "horarios": [{ "dia_semana": 1, "hora_apertura": "09:00", "hora_cierre": "18:00", "disponibilidad": "Normal" }]
}
```

La respuesta incluye los servicios y horarios actuales. La modificacion o
eliminacion por los endpoints existentes de proveedor, servicios y horarios
tambien requiere ser propietario.

### Auth

- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/logout` (requiere bearer token)
- `POST /auth/refresh`

### Usuarios

- `GET /user`
- `GET /user/:id`
- `PUT /user/:id`
- `DELETE /user/:id`
- `PATCH /user/:id/photo`

### Proveedores

- `GET /proveedores`
- `GET /proveedores/:id`
- `POST /proveedores`
- `PUT /proveedores/:id`
- `DELETE /proveedores/:id`

Subrecursos:

- Sucursales: `/proveedores/:proveedorId/sucursales`
- Empleados: `/proveedores/:proveedorId/empleados`
- Servicios: `/proveedores/:proveedorId/servicios`
- Horarios: `/proveedores/:proveedorId/horarios`
- Documentacion: `/proveedores/:proveedorId/documentacion`

### Citas

- `GET /citas`
- `GET /citas/availability`
- `GET /citas/:id`
- `POST /citas`
- `PUT /citas/:id`
- `PATCH /citas/:id/status`
- `DELETE /citas/:id`
- `GET /citas/:citaId/confirmaciones`
- `POST /citas/:citaId/confirmaciones`

`GET /citas?scope=requested` devuelve las citas solicitadas por el usuario autenticado;
`scope=received` devuelve las solicitudes de sus negocios. Ambos aceptan `page` y `limit`.
`GET /citas/availability` requiere autenticacion y los parametros `proveedor_id`,
`servicio_id`, `fecha_solicitada` (`YYYY-MM-DD`) y `hora_solicitada` (`HH:mm`).
Devuelve `data.available`, considerando las duraciones en minutos de ambos servicios:
las citas pendientes y confirmadas y las propuestas pendientes ocupan el horario;
los intervalos contiguos no se cruzan. El propietario puede enviar `cita_id` para
excluir esa cita al proponer otro horario. La consulta es informativa y no reserva
el horario ni impide solicitudes simultaneas desde la API.
`POST /citas/:id/actions` acepta `accept`, `reject` o `propose` del proveedor;
para `propose`, incluye `fecha_propuesta` (`YYYY-MM-DD`) y `hora_propuesta` (`HH:mm`).
El solicitante responde con `accept_proposal` o `reject_proposal`. Una propuesta aceptada
confirma la cita con la nueva fecha; al rechazarla, la cita original permanece pendiente.
Las propuestas se muestran en la aplicacion; no se envian notificaciones por correo.
Para preservar la aceptacion del solicitante, `PUT /citas/:id` solo modifica datos de
contacto y notas; las fechas se cambian mediante el flujo de propuesta.

### Catalogos

- `GET /catalogues/categorias-proveedores`
- `GET /catalogues/categorias-servicios`
- `GET /catalogues/ciudades`
- `GET /catalogues/estados`
- `GET /catalogues/status`

Y CRUD protegido para categorias y status.

## Autenticacion

Rutas protegidas requieren header:

```http
Authorization: Bearer <access_token>
```

El `access_token` se obtiene en login/register. Para renovarlo usa `/auth/refresh` con `refreshToken`.

## Formato de Respuesta

Exitos:

```json
{
	"success": true,
	"message": "Success",
	"data": {}
}
```

Errores:

```json
{
	"success": false,
	"message": "Validation error",
	"errors": []
}
```

Paginacion:

```json
{
	"success": true,
	"message": "Success",
	"data": [],
	"pagination": {
		"total": 100,
		"page": 1,
		"limit": 20,
		"totalPages": 5
	}
}
```

## Codigos de Error Comunes

- `400` validacion o foreign key invalida
- `401` token invalido/expirado/no enviado
- `404` recurso no encontrado
- `409` violacion de unicidad (ej. correo duplicado)
- `429` rate limit excedido
- `500` error interno

## Estructura del Proyecto

```txt
src/
	app.ts
	server.ts
	config/
		database.ts
		env.ts
		redis.ts
		swagger.ts
	features/
		auth/
		users/
		providers/
		appointments/
		catalogues/
	middleware/
	utils/
migrations/
	001_initial_schema.sql
```

## Documentacion API (Swagger)

Swagger UI esta disponible en:

- `http://localhost:3000/docs`

Incluye schemas, seguridad Bearer JWT y cobertura de endpoints del sistema.
