-- ================================================
-- Script de Inicialización de Base de Datos CitaMe
-- ================================================
-- Este script se ejecuta automáticamente cuando se inicia
-- el contenedor de PostgreSQL por primera vez
-- Homologado con tablas.puml

-- Enable pgcrypto for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ================================================
-- CATÁLOGOS (sin dependencias)
-- ================================================

CREATE TABLE IF NOT EXISTS categorias_proveedores (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    descripcion VARCHAR(500),
    icon_url VARCHAR(200),
    es_profesionista BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS categorias_servicios (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    descripcion VARCHAR(100),
    icon_url VARCHAR(200)
);

CREATE TABLE IF NOT EXISTS estados (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS ciudades (
    id SERIAL PRIMARY KEY,
    estadoid INT REFERENCES estados(id),
    name VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS idiomas (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS dias_semana (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(20) NOT NULL
);

CREATE TABLE IF NOT EXISTS status_catalogo (
    id SERIAL PRIMARY KEY,
    texto VARCHAR(100) NOT NULL,
    habilitado BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS cat_tipo_dato (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL
);

-- ================================================
-- USUARIOS
-- ================================================

CREATE TABLE IF NOT EXISTS usuarios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre VARCHAR(100) NOT NULL,
    segundo_nombre VARCHAR(100),
    apellido_paterno VARCHAR(100) NOT NULL,
    apellido_materno VARCHAR(100),
    acerca_de_mi VARCHAR(500),
    correo VARCHAR(100) NOT NULL UNIQUE,
    contraseña VARCHAR(100) NOT NULL,
    telefono VARCHAR(20),
    telefono_whatsapp VARCHAR(20),
    fecha_nacimiento DATE,
    sexo VARCHAR(1),
    profile_photo_url VARCHAR(200)
);

-- ================================================
-- PROVEEDORES Y RECURSOS
-- ================================================

CREATE TABLE IF NOT EXISTS proveedores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    categoria INT REFERENCES categorias_proveedores(id),
    ciudad INT,
    estado INT,
    pais INT,
    nombre_legal VARCHAR(100) NOT NULL,
    nombre_comercial VARCHAR(100) NOT NULL,
    rfc VARCHAR(13),
    descripcion VARCHAR(500),
    rating VARCHAR(4),
    direccion VARCHAR(200),
    codigo_postal VARCHAR(10),
    telefono VARCHAR(20),
    telefono_whatsapp VARCHAR(20)
);

CREATE INDEX IF NOT EXISTS idx_proveedores_user_id ON proveedores(user_id);
CREATE INDEX IF NOT EXISTS idx_proveedores_categoria ON proveedores(categoria);

CREATE TABLE IF NOT EXISTS idiomas_proveedores (
    id SERIAL PRIMARY KEY,
    proveedor_id UUID NOT NULL REFERENCES proveedores(id) ON DELETE CASCADE,
    idioma_id INT REFERENCES idiomas(id),
    nivel VARCHAR(20),
    certificado_url VARCHAR(200)
);

CREATE INDEX IF NOT EXISTS idx_idiomas_proveedores_proveedor_id ON idiomas_proveedores(proveedor_id);

CREATE TABLE IF NOT EXISTS sucursales (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES usuarios(id),
    proveedor_id UUID NOT NULL REFERENCES proveedores(id) ON DELETE CASCADE,
    nombre VARCHAR(100) NOT NULL,
    direccion VARCHAR(200),
    numero_interior INT,
    numero_exterior INT,
    codigo_postal VARCHAR(10),
    ciudad INT,
    estado INT,
    pais INT
);

CREATE INDEX IF NOT EXISTS idx_sucursales_proveedor_id ON sucursales(proveedor_id);

CREATE TABLE IF NOT EXISTS empleados (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES usuarios(id),
    proveedor_id UUID NOT NULL REFERENCES proveedores(id) ON DELETE CASCADE,
    sucursal_id UUID REFERENCES sucursales(id),
    nombre VARCHAR(100) NOT NULL,
    fecha_creacion TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_empleados_proveedor_id ON empleados(proveedor_id);

CREATE TABLE IF NOT EXISTS servicios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proveedor_id UUID NOT NULL REFERENCES proveedores(id) ON DELETE CASCADE,
    categoria_id INT REFERENCES categorias_servicios(id),
    name VARCHAR(100) NOT NULL,
    duration INT NOT NULL,
    descripcion VARCHAR(500),
    precio FLOAT NOT NULL,
    precio_maximo FLOAT,
    rating VARCHAR(4),
    es_destacado BOOLEAN DEFAULT FALSE,
    orden INT
);

CREATE INDEX IF NOT EXISTS idx_servicios_proveedor_id ON servicios(proveedor_id);

CREATE TABLE IF NOT EXISTS sucursales_servicios (
    id SERIAL PRIMARY KEY,
    sucursal_id UUID NOT NULL REFERENCES sucursales(id) ON DELETE CASCADE,
    servicio_id UUID NOT NULL REFERENCES servicios(id) ON DELETE CASCADE,
    precio FLOAT
);

CREATE INDEX IF NOT EXISTS idx_sucursales_servicios_sucursal_id ON sucursales_servicios(sucursal_id);
CREATE INDEX IF NOT EXISTS idx_sucursales_servicios_servicio_id ON sucursales_servicios(servicio_id);

CREATE TABLE IF NOT EXISTS empleados_servicios (
    id SERIAL PRIMARY KEY,
    empleado_id UUID NOT NULL REFERENCES empleados(id) ON DELETE CASCADE,
    servicio_id UUID NOT NULL REFERENCES servicios(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_empleados_servicios_empleado_id ON empleados_servicios(empleado_id);
CREATE INDEX IF NOT EXISTS idx_empleados_servicios_servicio_id ON empleados_servicios(servicio_id);

CREATE TABLE IF NOT EXISTS empleados_idiomas (
    id SERIAL PRIMARY KEY,
    empleado_id UUID NOT NULL REFERENCES empleados(id) ON DELETE CASCADE,
    idioma_id INT REFERENCES idiomas(id),
    nivel VARCHAR(20),
    certificado_url VARCHAR(200)
);

CREATE INDEX IF NOT EXISTS idx_empleados_idiomas_empleado_id ON empleados_idiomas(empleado_id);

CREATE TABLE IF NOT EXISTS avisos_servicios (
    id SERIAL PRIMARY KEY,
    proveedor_id UUID NOT NULL REFERENCES proveedores(id) ON DELETE CASCADE,
    servicio_id UUID NOT NULL REFERENCES servicios(id) ON DELETE CASCADE,
    text VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_avisos_servicios_proveedor_id ON avisos_servicios(proveedor_id);
CREATE INDEX IF NOT EXISTS idx_avisos_servicios_servicio_id ON avisos_servicios(servicio_id);

CREATE TABLE IF NOT EXISTS horarios (
    id SERIAL PRIMARY KEY,
    proveedor_id UUID NOT NULL REFERENCES proveedores(id) ON DELETE CASCADE,
    dia_semana INT REFERENCES dias_semana(id),
    hora_apertura VARCHAR(5) NOT NULL,
    hora_cierre VARCHAR(5) NOT NULL,
    status BOOLEAN DEFAULT TRUE,
    disponibilidad VARCHAR(20)
);

CREATE INDEX IF NOT EXISTS idx_horarios_proveedor_id ON horarios(proveedor_id);

CREATE TABLE IF NOT EXISTS documentacion (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proveedor_id UUID NOT NULL REFERENCES proveedores(id) ON DELETE CASCADE,
    categoria_id INT REFERENCES categorias_proveedores(id),
    url VARCHAR(200),
    nombre VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_documentacion_proveedor_id ON documentacion(proveedor_id);

CREATE TABLE IF NOT EXISTS solicitudes_onboarding (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creador_id UUID NOT NULL REFERENCES usuarios(id),
    representante_legal_id UUID REFERENCES usuarios(id),
    categoria INT REFERENCES categorias_proveedores(id),
    nombre_legal VARCHAR(100) NOT NULL,
    nombre_comercial VARCHAR(100) NOT NULL,
    direccion_legal VARCHAR(200),
    telefono_legal VARCHAR(20),
    rfc VARCHAR(13),
    descripcion VARCHAR(500),
    ciudad INT,
    estado INT,
    pais INT,
    codigo_postal VARCHAR(10),
    telefono VARCHAR(20),
    telefono_whatsapp VARCHAR(20),
    hora_apertura VARCHAR(5),
    hora_cierre VARCHAR(5),
    agrego_documentacion BOOLEAN DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_solicitudes_onboarding_creador_id ON solicitudes_onboarding(creador_id);

CREATE TABLE IF NOT EXISTS documentacion_solicitudes (
    id SERIAL PRIMARY KEY,
    solicitud_id UUID NOT NULL REFERENCES solicitudes_onboarding(id) ON DELETE CASCADE,
    category INT REFERENCES categorias_proveedores(id),
    nombre VARCHAR(100),
    url VARCHAR(255)
);

CREATE INDEX IF NOT EXISTS idx_documentacion_solicitudes_solicitud_id ON documentacion_solicitudes(solicitud_id);

CREATE TABLE IF NOT EXISTS anticipaciones_proveedores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proveedor_id UUID NOT NULL REFERENCES proveedores(id) ON DELETE CASCADE,
    anticipacion_horas INT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_anticipaciones_proveedores_proveedor_id ON anticipaciones_proveedores(proveedor_id);

-- ================================================
-- CITAS Y CONFIRMACIONES
-- ================================================

CREATE TABLE IF NOT EXISTS citas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL REFERENCES usuarios(id),
    proveedor_id UUID NOT NULL REFERENCES proveedores(id),
    servicio_id UUID NOT NULL REFERENCES servicios(id),
    sucursal_id UUID REFERENCES sucursales(id),
    nombre_solicitante VARCHAR(100),
    tel_whatsapp_solicitante VARCHAR(20),
    correo_solicitante VARCHAR(100),
    fecha_creacion TIMESTAMP NOT NULL DEFAULT NOW(),
    fecha_solicitada DATE NOT NULL,
    hora_solicitada TIME NOT NULL,
    hora_finalizacion_deseada TIME,
    status INT REFERENCES status_catalogo(id),
    notas VARCHAR(500),
    calificacion INT
);

CREATE INDEX IF NOT EXISTS idx_citas_usuario_id ON citas(usuario_id);
CREATE INDEX IF NOT EXISTS idx_citas_proveedor_id ON citas(proveedor_id);
CREATE INDEX IF NOT EXISTS idx_citas_servicio_id ON citas(servicio_id);

CREATE TABLE IF NOT EXISTS form_solicitud (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cita_id UUID NOT NULL REFERENCES citas(id) ON DELETE CASCADE,
    tipo_dato INT REFERENCES cat_tipo_dato(id),
    pregunta VARCHAR(50)
);

CREATE INDEX IF NOT EXISTS idx_form_solicitud_cita_id ON form_solicitud(cita_id);

CREATE TABLE IF NOT EXISTS confirmaciones (
    id SERIAL PRIMARY KEY,
    cita_id UUID NOT NULL REFERENCES citas(id) ON DELETE CASCADE,
    usuario_id UUID NOT NULL REFERENCES usuarios(id),
    proveedor_id UUID NOT NULL REFERENCES proveedores(id),
    servicio_id UUID NOT NULL REFERENCES servicios(id),
    telefono_whatsapp VARCHAR(10) NOT NULL,
    correo VARCHAR(100),
    confirmo_proveedor BOOLEAN DEFAULT FALSE,
    confirmo_solicitante BOOLEAN DEFAULT FALSE,
    mando_notificacion_proveedor BOOLEAN DEFAULT FALSE,
    mando_notificacion_solicitante BOOLEAN DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_confirmaciones_cita_id ON confirmaciones(cita_id);

CREATE TABLE IF NOT EXISTS cancelaciones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proveedor_id UUID NOT NULL REFERENCES proveedores(id),
    solicitante_id UUID NOT NULL REFERENCES usuarios(id),
    user_id UUID REFERENCES usuarios(id),
    anticipacion_horas INT,
    motivo VARCHAR(244),
    cancelo_proveedor BOOLEAN DEFAULT FALSE,
    hora_creacion TIMESTAMP NOT NULL DEFAULT NOW(),
    mando_notificacion_proveedor BOOLEAN DEFAULT FALSE,
    mando_notificacion_solicitante BOOLEAN DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_cancelaciones_proveedor_id ON cancelaciones(proveedor_id);
CREATE INDEX IF NOT EXISTS idx_cancelaciones_solicitante_id ON cancelaciones(solicitante_id);

CREATE TABLE IF NOT EXISTS reprogramaciones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proveedor_id UUID NOT NULL REFERENCES proveedores(id),
    solicitante_id UUID NOT NULL REFERENCES usuarios(id),
    user_id UUID REFERENCES usuarios(id),
    anticipacion_horas INT,
    motivo VARCHAR(244),
    hora_creacion TIMESTAMP NOT NULL DEFAULT NOW(),
    mando_notificacion_proveedor BOOLEAN DEFAULT FALSE,
    mando_notificacion_solicitante BOOLEAN DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_reprogramaciones_proveedor_id ON reprogramaciones(proveedor_id);
CREATE INDEX IF NOT EXISTS idx_reprogramaciones_solicitante_id ON reprogramaciones(solicitante_id);

CREATE TABLE IF NOT EXISTS eventos_calendario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proveedor_id UUID NOT NULL REFERENCES proveedores(id) ON DELETE CASCADE,
    titulo VARCHAR(100) NOT NULL,
    descripcion VARCHAR(500),
    fecha_inicio TIMESTAMP NOT NULL,
    fecha_fin TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_eventos_calendario_proveedor_id ON eventos_calendario(proveedor_id);

-- ================================================
-- LOGS DEL SISTEMA
-- ================================================

CREATE TABLE IF NOT EXISTS log_login (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message VARCHAR(500) NOT NULL
);

CREATE TABLE IF NOT EXISTS log_emails (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID REFERENCES usuarios(id),
    usuario_remitente UUID REFERENCES usuarios(id),
    usuario_destinatario UUID REFERENCES usuarios(id),
    message VARCHAR(500),
    html TEXT,
    correo_remitente VARCHAR(100),
    correo_destinatario VARCHAR(100),
    hora_envio TIMESTAMP NOT NULL DEFAULT NOW(),
    status INT
);

CREATE TABLE IF NOT EXISTS log_notificaciones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID REFERENCES usuarios(id),
    proveedor_id UUID REFERENCES proveedores(id),
    message VARCHAR(500),
    hora_envio TIMESTAMP NOT NULL DEFAULT NOW(),
    status INT,
    tipo_notificacion INT,
    titulo VARCHAR(100),
    descripcion VARCHAR(500)
);

CREATE INDEX IF NOT EXISTS idx_log_notificaciones_usuario_id ON log_notificaciones(usuario_id);
CREATE INDEX IF NOT EXISTS idx_log_notificaciones_proveedor_id ON log_notificaciones(proveedor_id);

-- ================================================
-- DATOS INICIALES
-- ================================================

-- Días de la semana
INSERT INTO dias_semana (id, nombre) VALUES
    (0, 'Domingo'),
    (1, 'Lunes'),
    (2, 'Martes'),
    (3, 'Miércoles'),
    (4, 'Jueves'),
    (5, 'Viernes'),
    (6, 'Sábado')
ON CONFLICT DO NOTHING;

-- Estados de citas
INSERT INTO status_catalogo (texto, habilitado) VALUES
    ('Pendiente', true),
    ('Confirmada', true),
    ('Cancelada', true),
    ('Completada', true),
    ('No Asistió', true)
ON CONFLICT DO NOTHING;

-- Tipos de datos para formularios
INSERT INTO cat_tipo_dato (nombre) VALUES
    ('Texto'),
    ('Número'),
    ('Fecha'),
    ('Hora'),
    ('Booleano'),
    ('Selección Múltiple')
ON CONFLICT DO NOTHING;

--Tipos de proveedores
INSERT INTO categorias_proveedores (nombre, descripcion, es_profesionista) VALUES
    ('Médico', 'Proveedor de servicios médicos',true),
    ('Dentista', 'Proveedor de servicios dentales', true),
    ('Psicólogo', 'Proveedor de servicios psicológicos', true),
    ('Nutricionista', 'Proveedor de servicios de nutrición', true),
    ('Consultor', 'Proveedor de servicios de consultoría', true),
    ('Manicurista', 'Proveedor de servicios de manicura', false),
    ('Estilista', 'Proveedor de servicios de estilismo', false)
ON CONFLICT DO NOTHING;

--estados de la república mexicana
INSERT INTO estados (name) VALUES
    ('Sinaloa'),
    ('Ciudad de México'),
    ('Jalisco'),
    ('Nuevo León')
ON CONFLICT DO NOTHING;

--ciudades
INSERT INTO ciudades (name, estadoid) VALUES
    ('Culiacán', (SELECT id FROM estados WHERE name = 'Sinaloa')),
    ('Mazatlán', (SELECT id FROM estados WHERE name = 'Sinaloa')),
    ('Los Mochis', (SELECT id FROM estados WHERE name = 'Sinaloa')),
    ('Guadalajara', (SELECT id FROM estados WHERE name = 'Jalisco')),
    ('Monterrey', (SELECT id FROM estados WHERE name = 'Nuevo León')),
    ('Ciudad de México', (SELECT id FROM estados WHERE name = 'Ciudad de México')),
    ('Zapopan', (SELECT id FROM estados WHERE name = 'Jalisco'))

ON CONFLICT DO NOTHING;
-- ================================================
-- FIN DEL SCRIPT
-- ================================================
