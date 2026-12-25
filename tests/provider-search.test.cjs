const test = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://localhost/test';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_SECRET = 'test';
process.env.JWT_REFRESH_SECRET = 'test';

const { pool } = require('../dist/config/database');
const service = require('../dist/features/providers/provider.service');
const { getProveedores } = require('../dist/features/providers/provider.controller');

test('provider search returns 404 only when there are no matches', async () => {
  const original = service.getProveedores;
  let result = { proveedores: [], total: 0 };
  let received;
  service.getProveedores = async (...args) => {
    received = args;
    return result;
  };
  const response = () => ({
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  });
  const request = { query: { categoria: '3', page: '1', limit: '20' } };
  const next = (error) => { throw error; };

  try {
    const empty = response();
    await getProveedores(request, empty, next);
    assert.deepEqual(received, [1, 20, { categoria: 3, ciudad: undefined, estado: undefined }]);
    assert.equal(empty.statusCode, 404);
    assert.deepEqual(empty.body, { success: false, message: 'No providers found' });

    result = { proveedores: [{ id: 'provider' }], total: 1 };
    const found = response();
    await getProveedores(request, found, next);
    assert.equal(found.statusCode, 200);
    assert.deepEqual(found.body.data, result.proveedores);

    result = { proveedores: [], total: 1 };
    const pageBeyondResults = response();
    await getProveedores({ query: { page: '2', limit: '20' } }, pageBeyondResults, next);
    assert.equal(pageBeyondResults.statusCode, 200);
    assert.deepEqual(pageBeyondResults.body.data, []);
  } finally {
    service.getProveedores = original;
    await pool.end();
  }
});
