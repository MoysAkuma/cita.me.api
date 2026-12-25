import { Router, Request, Response, NextFunction } from 'express';
import { validate } from '../../middleware/validate.middleware';
import { authenticate } from '../../middleware/auth.middleware';
import { createAppointmentSchema, updateAppointmentSchema, updateStatusSchema, createConfirmacionSchema, appointmentActionSchema, appointmentAvailabilitySchema } from './appointment.schema';
import * as appointmentController from './appointment.controller';
import { canAccessCita } from './appointment.repository';
import { errorResponse } from '../../utils/response';
import { z } from 'zod';

const router = Router();

const requireAccess = (ownerOnly: boolean) => async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const id = (req.params['citaId'] ?? req.params['id']) as string;
    if (!z.string().uuid().safeParse(id).success ||
        !await canAccessCita(id, req.user!.sub, ownerOnly)) {
      errorResponse(res, 'Appointment not found', 404); return;
    }
    next();
  } catch (error) { next(error); }
};

router.get('/', authenticate, appointmentController.getCitas);
router.get('/availability', authenticate, validate({ query: appointmentAvailabilitySchema }), appointmentController.checkAvailability);
router.get('/:id', authenticate, requireAccess(false), appointmentController.getCitaById);
router.post('/', authenticate, validate({ body: createAppointmentSchema }), appointmentController.createCita);
router.post('/:id/actions', authenticate, requireAccess(false), validate({ body: appointmentActionSchema }), appointmentController.actOnCita);
router.put('/:id', authenticate, requireAccess(true), validate({ body: updateAppointmentSchema }), appointmentController.updateCita);
router.patch('/:id/status', authenticate, requireAccess(true), validate({ body: updateStatusSchema }), appointmentController.updateCitaStatus);
router.delete('/:id', authenticate, requireAccess(true), appointmentController.deleteCita);
router.get('/:citaId/confirmaciones', authenticate, requireAccess(false), appointmentController.getConfirmaciones);
router.post('/:citaId/confirmaciones', authenticate, requireAccess(false), validate({ body: createConfirmacionSchema }), appointmentController.createConfirmacion);

export default router;
