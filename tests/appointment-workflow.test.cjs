const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');

const databaseUrl = process.env.TEST_DATABASE_URL;
const redisUrl = process.env.TEST_REDIS_URL;

test('appointment requests and rescheduling are scoped to their participants', {
  skip: !databaseUrl || !redisUrl,
}, async () => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = databaseUrl;
  process.env.REDIS_URL = redisUrl;
  process.env.JWT_SECRET = 'appointment-test-secret';
  process.env.JWT_REFRESH_SECRET = 'appointment-test-refresh-secret';
  const { pool } = require('../dist/config/database');
  const { redis } = require('../dist/config/redis');
  const app = require('../dist/app').default;
  const owner = randomUUID();
  const customer = randomUUID();
  const stranger = randomUUID();
  const provider = randomUUID();
  const service = randomUUID();
  const longService = randomUUID();
  const ids = [];
  let server;

  const token = (id) => jwt.sign({ sub: id, jti: randomUUID() }, process.env.JWT_SECRET);
  const auth = { owner: token(owner), customer: token(customer), stranger: token(stranger) };
  const request = async (path, actor, method = 'GET', body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: { Authorization: `Bearer ${auth[actor]}`, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
  };
  const create = async (date = '2099-01-02', time = '10:00') => {
    const response = await request('/citas', 'customer', 'POST', {
      proveedor_id: provider, servicio_id: service, nombre_solicitante: 'Cliente',
      whatsapp_solicitante: '5555555555', correo_solicitante: 'customer@example.invalid',
      fecha_solicitada: date, hora_solicitada: time,
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    ids.push(response.body.data.id);
    return response.body.data.id;
  };
  const availability = (date, time, options = {}) => {
    const query = new URLSearchParams({
      proveedor_id: provider, servicio_id: service,
      fecha_solicitada: date, hora_solicitada: time, ...options,
    });
    return request(`/citas/availability?${query}`, 'owner');
  };

  try {
    for (const id of [owner, customer, stranger]) {
      await pool.query(
        'INSERT INTO usuarios (id, nombre, apellido_paterno, correo, contraseña) VALUES ($1, $2, $3, $4, $5)',
        [id, 'Test', 'User', `${id}@example.invalid`, 'test']
      );
    }
    await pool.query(
      'INSERT INTO proveedores (id, user_id, nombre_legal, nombre_comercial) VALUES ($1, $2, $3, $4)',
      [provider, owner, 'Test', 'Business']
    );
    await pool.query(
      'INSERT INTO servicios (id, proveedor_id, name, duration, precio) VALUES ($1, $2, $3, $4, $5)',
      [service, provider, 'Service', 30, 100]
    );
    await pool.query(
      'INSERT INTO servicios (id, proveedor_id, name, duration, precio) VALUES ($1, $2, $3, $4, $5)',
      [longService, provider, 'Long service', 60, 100]
    );
    server = await new Promise((resolve) => {
      const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
    });

    const id = await create();
    assert.equal((await availability('2099-01-02', '09:30')).body.data.available, true);
    assert.equal((await availability('2099-01-02', '09:31')).body.data.available, false);
    assert.equal((await availability('2099-01-02', '10:29')).body.data.available, false);
    assert.equal((await availability('2099-01-02', '10:30')).body.data.available, true);
    assert.equal((await availability('2099-01-02', '09:15', { servicio_id: longService })).body.data.available, false);
    assert.equal((await availability('2099-01-02', '10:00', { cita_id: id })).body.data.available, true);
    assert.equal((await request(`/citas/availability?${new URLSearchParams({
      proveedor_id: provider, servicio_id: service, fecha_solicitada: '2099-01-02',
      hora_solicitada: '10:00', cita_id: id,
    })}`, 'stranger')).status, 404);
    assert.equal((await availability('2099-01-02', '10:00', { servicio_id: randomUUID() })).status, 400);
    assert.equal((await availability('invalid', '10:00')).status, 400);
    const overnightId = await create('2099-01-06', '23:45');
    assert.equal((await availability('2099-01-07', '00:00')).body.data.available, false);
    assert.equal((await availability('2099-01-07', '00:15')).body.data.available, true);
    await pool.query('DELETE FROM citas WHERE id = $1', [overnightId]);
    const received = await request('/citas?scope=received', 'owner');
    assert.equal(received.status, 200);
    assert.equal(received.body.data[0].id, id);
    assert.equal(received.body.data[0].hora_solicitada, '10:00');
    assert.equal((await request('/citas?scope=received', 'stranger')).body.data.length, 0);
    assert.equal((await request('/citas?scope=requested', 'customer')).body.data[0].id, id);
    assert.equal((await request(`/citas/${id}`, 'stranger')).status, 404);
    assert.equal((await request(`/citas/${id}/status`, 'stranger', 'PATCH', { status: 2 })).status, 404);
    assert.equal((await request(`/citas/${id}/actions`, 'customer', 'POST', { action: 'accept' })).status, 404);
    assert.equal((await request(`/citas/${id}/actions`, 'owner', 'POST', {
      action: 'propose', fecha_propuesta: '2000-01-01', hora_propuesta: '09:00',
    })).status, 400);
    assert.equal((await request(`/citas/${id}/actions`, 'owner', 'POST', {
      action: 'propose', fecha_propuesta: '2099-01-03', hora_propuesta: '11:30',
    })).status, 200);
    assert.equal((await availability('2099-01-02', '10:00')).body.data.available, false);
    assert.equal((await availability('2099-01-03', '11:30')).body.data.available, false);
    assert.equal((await availability('2099-01-03', '11:30', { cita_id: id })).body.data.available, true);
    const proposal = (await request('/citas?scope=requested', 'customer')).body.data[0];
    assert.equal(proposal.fecha_solicitada, '2099-01-02');
    assert.equal(proposal.fecha_propuesta, '2099-01-03');
    assert.equal(proposal.hora_propuesta, '11:30');
    assert.equal((await request(`/citas/${id}`, 'owner', 'PUT', { fecha_solicitada: '2099-01-04' })).status, 400);
    assert.equal((await request(`/citas/${id}/status`, 'owner', 'PATCH', { status: 2 })).status, 409);
    assert.equal((await request(`/citas/${id}/actions`, 'owner', 'POST', { action: 'accept' })).status, 409);
    assert.equal((await request(`/citas/${id}/actions`, 'stranger', 'POST', { action: 'accept_proposal' })).status, 404);
    assert.equal((await request(`/citas/${id}/actions`, 'customer', 'POST', { action: 'accept_proposal' })).status, 200);
    const confirmed = (await request('/citas?scope=received', 'owner')).body.data.find((item) => item.id === id);
    assert.equal(confirmed.status_nombre, 'Confirmada');
    assert.equal(confirmed.fecha_solicitada, '2099-01-03');
    assert.equal(confirmed.hora_solicitada, '11:30');
    assert.equal(confirmed.fecha_propuesta, null);
    assert.equal((await availability('2099-01-02', '10:00')).body.data.available, true);
    assert.equal((await availability('2099-01-03', '11:30')).body.data.available, false);
    assert.equal((await request(`/citas/${id}/actions`, 'customer', 'POST', { action: 'accept_proposal' })).status, 409);

    const rejectedProposalId = await create();
    assert.equal((await request(`/citas/${rejectedProposalId}/actions`, 'owner', 'POST', {
      action: 'propose', fecha_propuesta: '2099-01-04', hora_propuesta: '12:00',
    })).status, 200);
    assert.equal((await request(`/citas/${rejectedProposalId}/actions`, 'customer', 'POST', { action: 'reject_proposal' })).status, 200);
    const pending = (await request('/citas?scope=requested', 'customer')).body.data.find((item) => item.id === rejectedProposalId);
    assert.equal(pending.fecha_solicitada, '2099-01-02');
    assert.equal(pending.fecha_propuesta, null);
    assert.equal(pending.status_nombre, 'Pendiente');
    assert.equal(pending.propuesta_rechazada, true);
    assert.equal((await request(`/citas/${rejectedProposalId}/actions`, 'owner', 'POST', { action: 'reject' })).status, 200);
    const rejected = (await request('/citas?scope=received', 'owner')).body.data.find((item) => item.id === rejectedProposalId);
    assert.equal(rejected.status_nombre, 'Rechazada');
    assert.equal((await availability('2099-01-02', '10:00')).body.data.available, true);

    const expiredId = await create();
    assert.equal((await request(`/citas/${expiredId}/actions`, 'owner', 'POST', {
      action: 'propose', fecha_propuesta: '2099-01-04', hora_propuesta: '12:00',
    })).status, 200);
    await pool.query("UPDATE citas SET fecha_propuesta = '2000-01-01' WHERE id = $1", [expiredId]);
    assert.equal((await request(`/citas/${expiredId}/actions`, 'customer', 'POST', { action: 'accept_proposal' })).status, 400);
    assert.equal((await request(`/citas/${expiredId}/actions`, 'customer', 'POST', { action: 'reject_proposal' })).status, 200);

    const acceptedId = await create();
    assert.equal((await request(`/citas/${acceptedId}/actions`, 'owner', 'POST', { action: 'accept' })).status, 200);
    assert.equal((await request('/citas?scope=received', 'owner')).body.data.find((item) => item.id === acceptedId).status_nombre, 'Confirmada');
  } finally {
    if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    for (const id of ids) await pool.query('DELETE FROM citas WHERE id = $1', [id]);
    await pool.query('DELETE FROM servicios WHERE id = ANY($1::uuid[])', [[service, longService]]);
    await pool.query('DELETE FROM proveedores WHERE id = $1', [provider]);
    for (const id of [owner, customer, stranger]) await pool.query('DELETE FROM usuarios WHERE id = $1', [id]);
    if (redis.status === 'ready') await redis.quit();
    else redis.disconnect();
    await pool.end();
  }
});
