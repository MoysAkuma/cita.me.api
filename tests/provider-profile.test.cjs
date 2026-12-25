const test = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://localhost/test';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_SECRET = 'test';
process.env.JWT_REFRESH_SECRET = 'test';

const { pool } = require('../dist/config/database');
const { updateProfile } = require('../dist/features/providers/provider.repository');
const { updateProfileSchema } = require('../dist/features/providers/provider.schema');

const input = {
  nombre_comercial: 'Negocio',
  categoria: 2,
  descripcion: '',
  direccion: '',
  telefono: '',
  whatsapp: '',
  servicios: [{ name: 'Servicio', descripcion: '', duration: 30, precio: 100 }],
  horarios: [{ dia_semana: 0, hora_apertura: '09:00', hora_cierre: '18:00', disponibilidad: 'Normal' }],
};

test('profile validation accepts Sunday and rejects invalid or duplicate schedules', () => {
  assert.equal(updateProfileSchema.safeParse(input).success, true);
  assert.equal(updateProfileSchema.safeParse({
    ...input, horarios: [input.horarios[0], input.horarios[0]],
  }).success, false);
  assert.equal(updateProfileSchema.safeParse({
    ...input, horarios: [{ ...input.horarios[0], hora_cierre: '08:00' }],
  }).success, false);
});

test('profile save checks ownership and rolls back conflicting schedules', async () => {
  const originalConnect = pool.connect;
  const queries = [];
  let owner = false;
  let conflict = false;
  let released = 0;
  pool.connect = async () => ({
    query: async (sql, values) => {
      queries.push({ sql, values });
      if (sql.includes('FOR UPDATE')) return { rowCount: owner ? 1 : 0 };
      if (sql.startsWith('SELECT id FROM horarios')) return { rowCount: conflict ? 1 : 0 };
      if (sql.startsWith('UPDATE horarios')) return { rowCount: conflict ? 0 : 1 };
      if (sql.startsWith('SELECT id, name')) return { rows: [{ name: 'Servicio' }] };
      if (sql.startsWith('SELECT id, dia_semana')) return { rows: [{ id: 1, dia_semana: 0 }] };
      return { rowCount: 1, rows: [] };
    },
    release: () => { released += 1; },
  });
  try {
    assert.equal(await updateProfile('provider', 'other-user', input), 'not_found');
    assert.deepEqual(queries.map(({ sql }) => sql.split(' ')[0]), ['BEGIN', 'SELECT', 'ROLLBACK']);
    assert.deepEqual(queries[1].values, ['provider', 'other-user']);
    queries.length = 0;

    owner = true;
    conflict = true;
    assert.equal(await updateProfile('provider', 'owner', input), 'invalid_schedule');
    assert.ok(queries.some(({ sql }) => sql.includes('INSERT INTO servicios')));
    assert.equal(queries.at(-1).sql, 'ROLLBACK');
    assert.ok(!queries.some(({ sql }) => sql === 'COMMIT'));
    queries.length = 0;

    assert.equal(await updateProfile('provider', 'owner', {
      ...input, horarios: [{ ...input.horarios[0], id: 99 }],
    }), 'invalid_schedule');
    assert.equal(queries.at(-1).sql, 'ROLLBACK');
    queries.length = 0;

    conflict = false;
    const result = await updateProfile('provider', 'owner', input);
    assert.equal(result.servicios[0].name, 'Servicio');
    assert.equal(result.horario[0].dia_semana, 0);
    assert.ok(queries.some(({ sql, values }) =>
      sql.includes('categoria = $6') && values.includes(2)
    ));
    assert.equal(queries.at(-1).sql, 'COMMIT');
    assert.equal(released, 4);
  } finally {
    pool.connect = originalConnect;
    await pool.end();
  }
});
