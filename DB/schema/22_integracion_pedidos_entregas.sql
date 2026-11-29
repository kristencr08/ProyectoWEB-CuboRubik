
-- =========================================================
-- 22 - INTEGRACION DE PEDIDOS, COCINA Y ENTREGAS
-- RESTAURANTE ORIGENES SV
-- =========================================================

BEGIN;


-- =========================================================
-- 1. AGREGAR ESTADO OPERATIVO A LAS VENTAS
-- =========================================================

ALTER TABLE core.ventas
ADD COLUMN IF NOT EXISTS estado_pedido VARCHAR(30);


-- =========================================================
-- 2. IDENTIFICAR VENTAS HISTORICAS
-- =========================================================

-- Las ventas que ya existen no tienen trazabilidad
-- de cocina ni de entrega.
-- No debemos asumir que fueron entregadas.

UPDATE core.ventas
SET estado_pedido = 'NO_APLICA_HISTORICO'
WHERE estado_pedido IS NULL;


-- Los pedidos nuevos comenzarán pendientes de pago.

ALTER TABLE core.ventas
ALTER COLUMN estado_pedido
SET DEFAULT 'PENDIENTE_PAGO';

ALTER TABLE core.ventas
ALTER COLUMN estado_pedido
SET NOT NULL;


-- =========================================================
-- 3. AGREGAR TRAZABILIDAD DE PREPARACION
-- =========================================================

ALTER TABLE core.ventas
ADD COLUMN IF NOT EXISTS usuario_preparacion_id BIGINT;

ALTER TABLE core.ventas
ADD COLUMN IF NOT EXISTS fecha_inicio_preparacion TIMESTAMP;

ALTER TABLE core.ventas
ADD COLUMN IF NOT EXISTS fecha_listo TIMESTAMP;


-- =========================================================
-- 4. AGREGAR TRAZABILIDAD DE ENTREGA
-- =========================================================

ALTER TABLE core.ventas
ADD COLUMN IF NOT EXISTS usuario_entrega_id BIGINT;

ALTER TABLE core.ventas
ADD COLUMN IF NOT EXISTS fecha_entrega TIMESTAMP;


-- =========================================================
-- 5. RELACIONAR USUARIOS CON LA PREPARACION Y ENTREGA
-- =========================================================

DO $$
BEGIN

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_venta_usuario_preparacion'
          AND conrelid = 'core.ventas'::regclass
    ) THEN

        ALTER TABLE core.ventas
        ADD CONSTRAINT fk_venta_usuario_preparacion
        FOREIGN KEY (usuario_preparacion_id)
        REFERENCES core.usuarios(usuario_id);

    END IF;


    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_venta_usuario_entrega'
          AND conrelid = 'core.ventas'::regclass
    ) THEN

        ALTER TABLE core.ventas
        ADD CONSTRAINT fk_venta_usuario_entrega
        FOREIGN KEY (usuario_entrega_id)
        REFERENCES core.usuarios(usuario_id);

    END IF;

END;
$$;


-- =========================================================
-- 6. VALIDAR ESTADOS OPERATIVOS
-- =========================================================

DO $$
BEGIN

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_ventas_estado_pedido'
          AND conrelid = 'core.ventas'::regclass
    ) THEN

        ALTER TABLE core.ventas
        ADD CONSTRAINT chk_ventas_estado_pedido
        CHECK (
            estado_pedido IN (
                'NO_APLICA_HISTORICO',
                'PENDIENTE_PAGO',
                'PENDIENTE_PREPARACION',
                'EN_PREPARACION',
                'LISTO_PARA_ENTREGA',
                'ENTREGADO',
                'CANCELADO'
            )
        );

    END IF;

END;
$$;


-- =========================================================
-- 7. INDICE PARA CONSULTAR PEDIDOS POR ESTADO
-- =========================================================

CREATE INDEX IF NOT EXISTS idx_ventas_estado_pedido
ON core.ventas(estado_pedido);


-- =========================================================
-- 8. INDICE PARA CONSULTAR PEDIDOS PENDIENTES POR TURNO
-- =========================================================

CREATE INDEX IF NOT EXISTS idx_ventas_turno_estado_pedido
ON core.ventas(turno_id, estado_pedido);


COMMIT;


-- =========================================================
-- FIN DE MIGRACION 22
-- =========================================================
