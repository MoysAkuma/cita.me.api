import { Request, Response, NextFunction } from 'express';
import * as appointmentService from './appointment.service';
import { successResponse, errorResponse, paginatedResponse } from '../../utils/response';
import { appointmentAvailabilitySchema, CreateAppointmentInput } from './appointment.schema';
import { canAccessCita, findCitaById } from './appointment.repository';

const buildResourceUrl = (req: Request, id: string | number): string => {
  const basePath = req.originalUrl.replace(/\/$/, '');
  return `${req.protocol}://${req.get('host')}${basePath}/${id}`;
};

export const checkAvailability = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const input = appointmentAvailabilitySchema.parse(req.query);
    if (input.cita_id) {
      if (!await canAccessCita(input.cita_id, req.user!.sub, true)) {
        errorResponse(res, 'Appointment not found', 404); return;
      }
      const cita = await findCitaById(input.cita_id);
      if (!cita || cita.proveedor_id !== input.proveedor_id || cita.servicio_id !== input.servicio_id) {
        errorResponse(res, 'Appointment not found', 404); return;
      }
    }
    const availability = await appointmentService.checkAvailability(input);
    if (!availability) { errorResponse(res, 'Service does not belong to provider', 400); return; }
    successResponse(res, availability);
  } catch (err) { next(err); }
};

export const getCitas = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const page = parseInt(req.query['page'] as string) || 1;
    const limit = parseInt(req.query['limit'] as string) || 20;
    const scope = req.query['scope'] ?? 'requested';
    if ((scope !== 'requested' && scope !== 'received') || page < 1 || limit < 1 || limit > 100) {
      errorResponse(res, 'Invalid appointment query', 400); return;
    }
    const { citas, total } = await appointmentService.getCitas(req.user!.sub, page, limit, scope);
    paginatedResponse(res, citas, total, page, limit);
  } catch (err) { next(err); }
};

export const actOnCita = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await appointmentService.actOnCita(req.params['id'] as string, req.user!.sub, req.body);
    if (result === 'not_found') { errorResponse(res, 'Appointment not found', 404); return; }
    if (result === 'conflict') { errorResponse(res, 'Appointment has changed; reload and try again', 409); return; }
    if (result === 'invalid_date') { errorResponse(res, 'Proposed date and time must be in the future', 400); return; }
    successResponse(res, null, 'Appointment updated');
  } catch (err) { next(err); }
};

export const getCitaById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const cita = await appointmentService.getCitaById(req.params['id'] as string);
    if (!cita) { errorResponse(res, 'Appointment not found', 404); return; }
    successResponse(res, cita);
  } catch (err) { next(err); }
};

export const createCita = async (req: Request<Record<string, string>, unknown, CreateAppointmentInput>, res: Response, next: NextFunction): Promise<void> => {
  try {
    const cita = await appointmentService.createCita(req.user!.sub, req.body);
    if (!cita) { errorResponse(res, 'Service or branch does not belong to provider', 400); return; }
    successResponse(res, { id: cita.id, url: buildResourceUrl(req, cita.id) }, 'Appointment created', 201);
  } catch (err) { next(err); }
};

export const updateCita = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const cita = await appointmentService.updateCita(req.params['id'] as string, req.body);
    if (!cita) {
      const current = await appointmentService.getCitaById(req.params['id'] as string);
      if (current?.fecha_propuesta != null) { errorResponse(res, 'Appointment has a pending proposal', 409); return; }
      errorResponse(res, 'Appointment not found', 404); return;
    }
    successResponse(res, cita, 'Appointment updated');
  } catch (err) { next(err); }
};

export const updateCitaStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const cita = await appointmentService.updateCitaStatus(req.params['id'] as string, req.body);
    if (!cita) {
      const current = await appointmentService.getCitaById(req.params['id'] as string);
      if (current?.fecha_propuesta != null) { errorResponse(res, 'Appointment has a pending proposal', 409); return; }
      errorResponse(res, 'Appointment not found', 404); return;
    }
    successResponse(res, cita, 'Appointment status updated');
  } catch (err) { next(err); }
};

export const deleteCita = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const deleted = await appointmentService.deleteCita(req.params['id'] as string);
    if (!deleted) { errorResponse(res, 'Appointment not found', 404); return; }
    successResponse(res, null, 'Appointment cancelled');
  } catch (err) { next(err); }
};

export const getConfirmaciones = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const confirmaciones = await appointmentService.getConfirmaciones(req.params['citaId'] as string);
    successResponse(res, confirmaciones);
  } catch (err) { next(err); }
};

export const createConfirmacion = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const confirmacion = await appointmentService.createConfirmacion(req.params['citaId'] as string, req.body);
    successResponse(
      res,
      { id: confirmacion.id, url: buildResourceUrl(req, confirmacion.id) },
      'Confirmation created',
      201
    );
  } catch (err) { next(err); }
};
