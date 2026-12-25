ALTER TABLE citas ADD COLUMN IF NOT EXISTS fecha_propuesta DATE;
ALTER TABLE citas ADD COLUMN IF NOT EXISTS hora_propuesta TIME;
ALTER TABLE citas ADD COLUMN IF NOT EXISTS propuesta_rechazada BOOLEAN NOT NULL DEFAULT false;

INSERT INTO status_catalogo (texto, habilitado)
SELECT 'Rechazada', true
WHERE NOT EXISTS (SELECT 1 FROM status_catalogo WHERE texto = 'Rechazada');
