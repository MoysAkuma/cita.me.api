import { z } from 'zod';

export const createAppointmentSchema = z.object({
  proveedor_id: z.string().uuid(),
  servicio_id: z.string().uuid(),
  fecha_solicitada: z.iso.date(),
  hora_solicitada: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  sucursal_id: z.string().uuid().optional(),
  user_id: z.string().uuid().optional(),
  nombre_solicitante: z.string().trim().min(1).max(100),
  whatsapp_solicitante: z.string().trim().min(1).max(20),
  correo_solicitante: z.string().email().max(100),
  notas: z.string().max(500).optional(),
});

export const appointmentAvailabilitySchema = createAppointmentSchema.pick({
  proveedor_id: true,
  servicio_id: true,
  fecha_solicitada: true,
  hora_solicitada: true,
}).extend({
  cita_id: z.string().uuid().optional(),
});

export type AppointmentAvailabilityInput = z.infer<typeof appointmentAvailabilitySchema>;

export const updateAppointmentSchema = createAppointmentSchema.pick({
  nombre_solicitante: true,
  whatsapp_solicitante: true,
  correo_solicitante: true,
  notas: true,
}).partial().strict();

export const updateStatusSchema = z.object({
  status: z.number().int().positive(),
});

export const appointmentActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('accept') }),
  z.object({ action: z.literal('reject') }),
  z.object({
    action: z.literal('propose'),
    fecha_propuesta: z.iso.date(),
    hora_propuesta: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  }),
  z.object({ action: z.literal('accept_proposal') }),
  z.object({ action: z.literal('reject_proposal') }),
]);

export type AppointmentActionInput = z.infer<typeof appointmentActionSchema>;
export const createConfirmacionSchema = z.object({
  usuarioId: z.string().uuid(),
  proveedorId: z.string().uuid(),
  servicioId: z.string().uuid(),
  telefonoWhatsapp: z.string(),
});

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;
export type UpdateAppointmentInput = z.infer<typeof updateAppointmentSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
export type CreateConfirmacionInput = z.infer<typeof createConfirmacionSchema>;
