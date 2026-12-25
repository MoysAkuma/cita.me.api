import { z } from 'zod';

export const createProviderSchema = z.object({
  user_id: z.string().uuid(),
  categoria: z.number().int().positive(),
  nombre_legal: z.string().min(1).max(255),
  nombre_comercial: z.string().min(1).max(255),
  rfc: z.string().max(20).optional(),
  descripcion: z.string().optional(),
  ubicacion: z.object({
    ciudad: z.number().int(),
    estado: z.number().int(),
    direccion: z.string().optional(),
    codigo_postal: z.string().optional(),
  }),
  ranking: z.string().optional(),
  contacto: z.object({
    email: z.string().email().optional(),
    telefono: z.string().optional(),
    whatsapp: z.string().optional(),
  }),
});

export const createOnboardingSchema = z.object({
  nombre_comercial : z.string().min(1).max(255),
  categoria: z.number().int().positive(),
  descripcion: z.string().optional(),
  ciudad : z.number().int().optional(),
  estado: z.number().int().optional(),
  direccion: z.string().optional(),
  codigo_postal: z.string().optional(),
  telefono: z.string().optional(),
  whatsapp: z.string().optional(),
  email: z.string().email().optional(),
  servicios : z.array(z.object({
    nombre: z.string().min(1).max(255),
    duracion: z.number().int().positive(),
    precio: z.number().positive(),
    descripcion: z.string().optional(),
  })).optional(),
  horarios : z.array(z.object({
    hora_apertura: z.string(),
    hora_cierre: z.string(),
    dia_semana: z.number().int().min(0).max(6),
    disponibilidad: z.string().max(20).optional(),
  })).optional(),
  datos_legales : z.object({
    razon_social: z.string().optional(),
    representante_legal: z.string().optional(),
    rfc: z.string().max(20).optional(),
  }),
});

export const updateProviderSchema = createProviderSchema.partial();

const profileScheduleSchema = z.object({
  id: z.number().int().positive().optional(),
  dia_semana: z.number().int().min(0).max(6),
  hora_apertura: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  hora_cierre: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  disponibilidad: z.string().min(1).max(20),
}).refine((schedule) => schedule.hora_apertura < schedule.hora_cierre, {
  message: 'Closing time must be after opening time',
});

export const updateProfileSchema = z.object({
  nombre_comercial: z.string().trim().min(1).max(100),
  descripcion: z.string().max(500),
  direccion: z.string().max(200),
  telefono: z.string().max(20),
  whatsapp: z.string().max(20),
  categoria: z.number().int().positive().optional(),
  servicios: z.array(z.object({
    name: z.string().trim().min(1).max(100),
    descripcion: z.string().max(500),
    duration: z.number().int().positive(),
    precio: z.number().positive(),
  })).max(50),
  horarios: z.array(profileScheduleSchema).max(7),
}).refine((profile) => new Set(profile.horarios.map((schedule) => schedule.dia_semana)).size === profile.horarios.length, {
  message: 'Schedules must have unique days',
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const createSucursalSchema = z.object({
  nombre: z.string().min(1).max(255),
  direccion: z.string().optional(),
  numeroInterior: z.string().max(50).optional(),
  numeroExterior: z.string().max(50).optional(),
  codigoPostal: z.string().max(20).optional(),
  ciudad: z.string().max(100).optional(),
  estado: z.string().max(100).optional(),
  pais: z.string().max(100).optional(),
});

export const updateSucursalSchema = createSucursalSchema.partial();

export const createEmpleadoSchema = z.object({
  userId: z.string().uuid(),
  sucursalId: z.string().uuid().optional(),
  nombre: z.string().min(1).max(255),
});

export const createServicioSchema = z.object({
  name: z.string().min(1).max(255),
  duration: z.number().int().positive(),
  descripcion: z.string().optional(),
  precio: z.number().positive(),
});

export const updateServicioSchema = createServicioSchema.partial();

export const createHorarioSchema = z.object({
  dia_semana: z.number().int().min(1).max(7),
  hora_apertura: z.string(),
  hora_cierre: z.string(),
  status: z.boolean().optional(),
  disponibilidad: z.string().optional(),
});

export const updateHorarioSchema = createHorarioSchema.partial();

export const createDocumentacionSchema = z.object({
  category: z.number().int().positive(),
  tipo: z.string().min(1).max(255),
});

export type CreateProviderInput = z.infer<typeof createProviderSchema>;
export type UpdateProviderInput = z.infer<typeof updateProviderSchema>;
export type CreateSucursalInput = z.infer<typeof createSucursalSchema>;
export type UpdateSucursalInput = z.infer<typeof updateSucursalSchema>;
export type CreateEmpleadoInput = z.infer<typeof createEmpleadoSchema>;
export type CreateServicioInput = z.infer<typeof createServicioSchema>;
export type UpdateServicioInput = z.infer<typeof updateServicioSchema>;
export type CreateHorarioInput = z.infer<typeof createHorarioSchema>;
export type UpdateHorarioInput = z.infer<typeof updateHorarioSchema>;
export type CreateDocumentacionInput = z.infer<typeof createDocumentacionSchema>;
export type CreateOnboardingInput = z.infer<typeof createOnboardingSchema>;