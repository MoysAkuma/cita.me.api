import { pool } from '../../config/database';
import { CreateAppointmentInput, UpdateAppointmentInput, UpdateStatusInput, CreateConfirmacionInput, AppointmentActionInput, AppointmentAvailabilityInput } from './appointment.schema';

export const checkAvailability = async (input: AppointmentAvailabilityInput) => {
  const { rows } = await pool.query(
    `SELECT requested.duration,
       EXISTS (
         SELECT 1 FROM citas c
         JOIN servicios existing ON existing.id = c.servicio_id
         LEFT JOIN status_catalogo st ON st.id = c.status
         CROSS JOIN LATERAL (VALUES
           (c.fecha_solicitada + c.hora_solicitada),
           (c.fecha_propuesta + c.hora_propuesta)
         ) AS slot(start_at)
         WHERE c.proveedor_id = $1 AND ($5::uuid IS NULL OR c.id <> $5)
           AND COALESCE(st.texto, 'Pendiente') IN ('Pendiente', 'Confirmada')
           AND slot.start_at < ($3::date + $4::time) + requested.duration * INTERVAL '1 minute'
           AND slot.start_at + existing.duration * INTERVAL '1 minute' > ($3::date + $4::time)
       ) AS occupied,
       EXISTS (
         SELECT 1 FROM citas c JOIN servicios existing ON existing.id = c.servicio_id
         LEFT JOIN status_catalogo st ON st.id = c.status
         WHERE c.proveedor_id = $1 AND ($5::uuid IS NULL OR c.id <> $5)
           AND COALESCE(st.texto, 'Pendiente') IN ('Pendiente', 'Confirmada')
           AND existing.duration <= 0
       ) AS invalid_existing_duration
     FROM servicios requested WHERE requested.id = $2 AND requested.proveedor_id = $1`,
    [input.proveedor_id, input.servicio_id, input.fecha_solicitada, input.hora_solicitada, input.cita_id ?? null]
  );
  if (!rows[0]) return null;
  if (rows[0].duration <= 0 || rows[0].invalid_existing_duration) {
    throw new Error('Appointment service duration must be positive');
  }
  return { available: !rows[0].occupied };
};

export const findCitas = async (
  userId: string,
  page: number,
  limit: number,
  scope: 'requested' | 'received'
) => {
  const offset = (page - 1) * limit;
  const where = scope === 'received' ? 'p.user_id = $1' : 'c.usuario_id = $1';
  const from = `FROM citas c
    JOIN proveedores p ON p.id = c.proveedor_id
    JOIN servicios s ON s.id = c.servicio_id
    LEFT JOIN status_catalogo st ON st.id = c.status
    WHERE ${where}`;
  const { rows: countRows } = await pool.query(`SELECT COUNT(*) ${from}`, [userId]);
  const total = parseInt(countRows[0].count, 10);
  const { rows } = await pool.query(
    `SELECT c.id, c.usuario_id, c.proveedor_id, p.nombre_comercial AS proveedor_nombre,
            c.servicio_id, s.name AS servicio_nombre, c.nombre_solicitante,
            c.tel_whatsapp_solicitante AS whatsapp_solicitante, c.correo_solicitante,
            to_char(c.fecha_solicitada, 'YYYY-MM-DD') AS fecha_solicitada,
            to_char(c.hora_solicitada, 'HH24:MI') AS hora_solicitada,
            to_char(c.fecha_propuesta, 'YYYY-MM-DD') AS fecha_propuesta,
            to_char(c.hora_propuesta, 'HH24:MI') AS hora_propuesta,
            c.propuesta_rechazada,
            COALESCE(st.texto, 'Pendiente') AS status_nombre, c.notas, c.fecha_creacion
     ${from} ORDER BY c.fecha_creacion DESC, c.id DESC LIMIT $2 OFFSET $3`,
    [userId, limit, offset]
  );
  return { citas: rows, total };
};

export const findCitaById = async (id: string) => {
  const { rows } = await pool.query('SELECT * FROM citas WHERE id = $1', [id]);
  return rows[0] ?? null;
};

export const canAccessCita = async (id: string, userId: string, ownerOnly: boolean): Promise<boolean> => {
  const { rowCount } = await pool.query(
    `SELECT 1 FROM citas c JOIN proveedores p ON p.id = c.proveedor_id
     WHERE c.id = $1 AND (p.user_id = $2 OR ($3 = false AND c.usuario_id = $2))`,
    [id, userId, ownerOnly]
  );
  return Boolean(rowCount);
};

export const insertCita = async (usuarioId: string, input: CreateAppointmentInput) => {
  const status = await pool.query(
    "SELECT id FROM status_catalogo WHERE texto = 'Pendiente' AND habilitado = true ORDER BY id LIMIT 1"
  );
  if (!status.rows[0]) throw new Error('Pending appointment status is not configured');
  const { rows } = await pool.query(
    `INSERT INTO citas (usuario_id, proveedor_id, servicio_id, sucursal_id, nombre_solicitante,
       tel_whatsapp_solicitante, correo_solicitante, fecha_solicitada, hora_solicitada, notas, status)
     SELECT $1, $2, s.id, $4, $5, $6, $7, $8, $9, $10, $11
     FROM servicios s
     WHERE s.id = $3 AND s.proveedor_id = $2
       AND ($4::uuid IS NULL OR EXISTS (SELECT 1 FROM sucursales WHERE id = $4 AND proveedor_id = $2))
     RETURNING id`,
    [usuarioId, input.proveedor_id, input.servicio_id, input.sucursal_id ?? null,
     input.nombre_solicitante, input.whatsapp_solicitante, input.correo_solicitante,
     input.fecha_solicitada, input.hora_solicitada, input.notas ?? null, status.rows[0].id]
  );
  return rows[0] ?? null;
};

export const actOnCita = async (id: string, userId: string, input: AppointmentActionInput) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT c.usuario_id, p.user_id AS owner_id, COALESCE(st.texto, 'Pendiente') AS status_nombre,
              c.fecha_propuesta, (c.fecha_propuesta + c.hora_propuesta) > LOCALTIMESTAMP AS propuesta_futura
       FROM citas c JOIN proveedores p ON p.id = c.proveedor_id
       LEFT JOIN status_catalogo st ON st.id = c.status
       WHERE c.id = $1 FOR UPDATE OF c`,
      [id]
    );
    const cita = rows[0];
    const isProviderAction = input.action === 'accept' || input.action === 'reject' || input.action === 'propose';
    if (!cita || (isProviderAction ? cita.owner_id !== userId : cita.usuario_id !== userId)) {
      await client.query('ROLLBACK');
      return 'not_found' as const;
    }
    if (cita.status_nombre !== 'Pendiente' ||
        (isProviderAction ? cita.fecha_propuesta !== null : cita.fecha_propuesta === null)) {
      await client.query('ROLLBACK');
      return 'conflict' as const;
    }
    if (input.action === 'accept_proposal' && !cita.propuesta_futura) {
      await client.query('ROLLBACK');
      return 'invalid_date' as const;
    }

    if (input.action === 'propose') {
      const { rows: dateRows } = await client.query(
        'SELECT ($1::date + $2::time) > LOCALTIMESTAMP AS valid', [input.fecha_propuesta, input.hora_propuesta]
      );
      if (!dateRows[0].valid) {
        await client.query('ROLLBACK');
        return 'invalid_date' as const;
      }
      await client.query('UPDATE citas SET fecha_propuesta = $1, hora_propuesta = $2, propuesta_rechazada = false WHERE id = $3',
        [input.fecha_propuesta, input.hora_propuesta, id]);
    } else if (input.action === 'reject_proposal') {
      await client.query('UPDATE citas SET fecha_propuesta = NULL, hora_propuesta = NULL, propuesta_rechazada = true WHERE id = $1', [id]);
    } else {
      const statusName = input.action === 'reject' ? 'Rechazada' : 'Confirmada';
      const status = await client.query(
        'SELECT id FROM status_catalogo WHERE texto = $1 AND habilitado = true ORDER BY id LIMIT 1',
        [statusName]
      );
      if (!status.rows[0]) throw new Error(`Appointment status ${statusName} is not configured`);
      if (input.action === 'accept_proposal') {
        await client.query(
          `UPDATE citas SET fecha_solicitada = fecha_propuesta, hora_solicitada = hora_propuesta,
           fecha_propuesta = NULL, hora_propuesta = NULL, propuesta_rechazada = false, status = $1 WHERE id = $2`,
          [status.rows[0].id, id]
        );
      } else {
        await client.query('UPDATE citas SET status = $1, propuesta_rechazada = false WHERE id = $2', [status.rows[0].id, id]);
      }
    }
    await client.query('COMMIT');
    return 'updated' as const;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const updateCitaById = async (id: string, input: UpdateAppointmentInput) => {
  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (input.nombre_solicitante !== undefined) { fields.push(`nombre_solicitante = $${idx++}`); values.push(input.nombre_solicitante); }
  if (input.whatsapp_solicitante !== undefined) { fields.push(`tel_whatsapp_solicitante = $${idx++}`); values.push(input.whatsapp_solicitante); }
  if (input.correo_solicitante !== undefined) { fields.push(`correo_solicitante = $${idx++}`); values.push(input.correo_solicitante); }
  if (input.notas !== undefined) { fields.push(`notas = $${idx++}`); values.push(input.notas); }

  if (fields.length === 0) return findCitaById(id);

  values.push(id);
  const { rows } = await pool.query(
    `UPDATE citas SET ${fields.join(', ')} WHERE id = $${idx} AND fecha_propuesta IS NULL RETURNING *`,
    values
  );
  return rows[0] ?? null;
};

export const updateCitaStatusById = async (id: string, input: UpdateStatusInput) => {
  const { rows } = await pool.query(
    'UPDATE citas SET status = $1, propuesta_rechazada = false WHERE id = $2 AND fecha_propuesta IS NULL RETURNING *',
    [input.status, id]
  );
  return rows[0] ?? null;
};

export const deleteCitaById = async (id: string): Promise<boolean> => {
  const { rowCount } = await pool.query('DELETE FROM citas WHERE id = $1', [id]);
  return (rowCount ?? 0) > 0;
};

export const findConfirmaciones = async (citaId: string) => {
  const { rows } = await pool.query('SELECT * FROM confirmaciones WHERE cita_id = $1', [citaId]);
  return rows;
};

export const insertConfirmacion = async (citaId: string, input: CreateConfirmacionInput) => {
  const { rows } = await pool.query(
    `INSERT INTO confirmaciones (cita_id, usuario_id, proveedor_id, servicio_id, telefono_whatsapp)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [citaId, input.usuarioId, input.proveedorId, input.servicioId, input.telefonoWhatsapp]
  );
  return rows[0];
};
