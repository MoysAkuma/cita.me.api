import { Router, Request, Response, NextFunction } from 'express';
import { validate } from '../../middleware/validate.middleware';
import { authenticate } from '../../middleware/auth.middleware';
import {
  createOnboardingSchema, createProviderSchema, updateProviderSchema, updateProfileSchema,
  createSucursalSchema, updateSucursalSchema,
  createEmpleadoSchema, createServicioSchema, updateServicioSchema,
  createHorarioSchema, updateHorarioSchema, createDocumentacionSchema,
} from './provider.schema';
import * as providerController from './provider.controller';
import { isProviderOwner } from './provider.repository';
import { errorResponse } from '../../utils/response';

const router = Router();

const requireOwner = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user?.sub;
    if (!userId) { errorResponse(res, 'Unauthorized', 401); return; }
    const providerId = (req.params['proveedorId'] ?? req.params['id']) as string;
    if (!await isProviderOwner(providerId, userId)) {
      errorResponse(res, 'Provider not found', 404);
      return;
    }
    next();
  } catch (error) { next(error); }
};

// Onboarding
router.post('/onboarding', authenticate, validate({ body: createOnboardingSchema }), providerController.onboarding);
// Proveedores
router.get('/', providerController.getProveedores);
router.get('/:id', providerController.getProveedorById);
router.post('/', authenticate, validate({ body: createProviderSchema }), providerController.createProveedor);
router.put('/:id/profile', authenticate, validate({ body: updateProfileSchema }), providerController.updateProfile);
router.put('/:id', authenticate, requireOwner, validate({ body: updateProviderSchema }), providerController.updateProveedor);
router.delete('/:id', authenticate, requireOwner, providerController.deleteProveedor);

// Sucursales
router.get('/:proveedorId/sucursales', authenticate, providerController.getSucursales);
router.get('/:proveedorId/sucursales/:id', authenticate, providerController.getSucursalById);
router.post('/:proveedorId/sucursales', authenticate, validate({ body: createSucursalSchema }), providerController.createSucursal);
router.put('/:proveedorId/sucursales/:id', authenticate, validate({ body: updateSucursalSchema }), providerController.updateSucursal);
router.delete('/:proveedorId/sucursales/:id', authenticate, providerController.deleteSucursal);

// Empleados
router.get('/:proveedorId/empleados', authenticate, providerController.getEmpleados);
router.post('/:proveedorId/empleados', authenticate, validate({ body: createEmpleadoSchema }), providerController.createEmpleado);
router.delete('/:proveedorId/empleados/:id', authenticate, providerController.deleteEmpleado);

// Servicios
router.get('/:proveedorId/servicios', authenticate, providerController.getServicios);
router.post('/:proveedorId/servicios', authenticate, requireOwner, validate({ body: createServicioSchema }), providerController.createServicio);
router.put('/:proveedorId/servicios/:id', authenticate, requireOwner, validate({ body: updateServicioSchema }), providerController.updateServicio);
router.delete('/:proveedorId/servicios/:id', authenticate, requireOwner, providerController.deleteServicio);

// Horarios
router.get('/:proveedorId/horarios', authenticate, providerController.getHorarios);
router.post('/:proveedorId/horarios', authenticate, requireOwner, validate({ body: createHorarioSchema }), providerController.createHorario);
router.put('/:proveedorId/horarios/:id', authenticate, requireOwner, validate({ body: updateHorarioSchema }), providerController.updateHorario);
router.delete('/:proveedorId/horarios/:id', authenticate, requireOwner, providerController.deleteHorario);

// Documentacion
router.get('/:proveedorId/documentacion', authenticate, providerController.getDocumentacion);
router.post('/:proveedorId/documentacion', authenticate, validate({ body: createDocumentacionSchema }), providerController.createDocumentacion);
router.delete('/:proveedorId/documentacion/:id', authenticate, providerController.deleteDocumentacion);

export default router;
