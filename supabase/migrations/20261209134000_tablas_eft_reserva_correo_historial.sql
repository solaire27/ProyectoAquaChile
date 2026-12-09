-- Migración consolidada EFT: tablas reserva, envio_correo e historial_estado

CREATE TABLE IF NOT EXISTS reserva (
                                       id BIGSERIAL PRIMARY KEY,
                                       solicitud_id BIGINT NOT NULL UNIQUE REFERENCES solicitud_evaluacion(id) ON DELETE CASCADE,
    evento_google_id VARCHAR(255) NOT NULL,
    fecha_entrevista TIMESTAMP NOT NULL,
    duracion_minutos INTEGER NOT NULL DEFAULT 45,
    estado VARCHAR(50) NOT NULL DEFAULT 'AGENDADA',
    url_meet VARCHAR(500),
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

CREATE TABLE IF NOT EXISTS envio_correo (
                                            id BIGSERIAL PRIMARY KEY,
                                            solicitud_id BIGINT REFERENCES solicitud_evaluacion(id) ON DELETE SET NULL,
    destinatario VARCHAR(150) NOT NULL,
    tipo_evento VARCHAR(80) NOT NULL,
    asunto VARCHAR(255) NOT NULL,
    resultado VARCHAR(30) NOT NULL,
    mensaje_error TEXT,
    fecha_envio TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

CREATE TABLE IF NOT EXISTS historial_estado (
                                                id BIGSERIAL PRIMARY KEY,
                                                solicitud_id BIGINT NOT NULL REFERENCES solicitud_evaluacion(id) ON DELETE CASCADE,
    estado_anterior VARCHAR(50),
    estado_nuevo VARCHAR(50) NOT NULL,
    fecha_cambio TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    responsable_id BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,
    responsable_correo VARCHAR(150),
    observacion TEXT
    );