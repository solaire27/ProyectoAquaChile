import React, { useEffect, useMemo, useState } from 'react';
import {
    FiMessageSquare, FiMail, FiActivity, FiSend,
    FiPlus, FiClock, FiUser, FiCheckCircle, FiAlertCircle
} from 'react-icons/fi';
import api from '../services/api';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PLANTILLAS_CORREO = {
    PERSONALIZADO: {
        label: 'Correo personalizado',
        asunto: '',
        mensaje: ''
    },
    INVITACION_ENTREVISTA: {
        label: 'Invitación a entrevista psicolaboral',
        asunto: 'Invitación a Entrevista Psicolaboral — AquaChile',
        mensaje:
            'Estimado/a postulante, junto con saludar, te invitamos a participar de tu entrevista psicolaboral en el marco del proceso de selección de AquaChile. Por favor confírmanos tu disponibilidad por esta misma vía.'
    },
    SOLICITUD_ANTECEDENTES: {
        label: 'Solicitud de antecedentes adicionales',
        asunto: 'Solicitud de Antecedentes — Proceso de Selección AquaChile',
        mensaje:
            'Estimado/a postulante, para continuar con tu evaluación psicolaboral necesitamos que nos envíes tus certificados laborales o referencias actualizadas.'
    },
    CIERRE_PROCESO: {
        label: 'Notificación de cierre de etapa',
        asunto: 'Actualización de tu Postulación — AquaChile',
        mensaje:
            'Estimado/a postulante, te informamos que hemos concluido la revisión de tu etapa de evaluación psicolaboral. Nuestro equipo de Selección se pondrá en contacto contigo a la brevedad.'
    }
};

const construirEventosBaseDesdeSolicitud = (sol) => {
    if (!sol) return [];
    const base = [];

    if (sol.fechaSolicitud) {
        base.push({
            id: `sys-creacion-${sol.id}`,
            tipo: 'SISTEMA',
            titulo: 'Postulación ingresada al sistema',
            mensaje: `Postulación #SOL-${sol.id} registrada para el cargo ${sol.cargo} (${sol.familiaCargo || 'General'}).`,
            autor: sol.nombreCandidato || 'Portal Postulantes',
            fecha: sol.fechaSolicitud
        });
    }

    if (sol.nombreResponsable) {
        base.push({
            id: `sys-asignacion-${sol.id}`,
            tipo: 'SISTEMA',
            titulo: 'Caso asignado a evaluador',
            mensaje: `Responsable asignado: ${sol.nombreResponsable}.`,
            autor: sol.nombreResponsable,
            fecha: sol.fechaAsignacion || sol.fechaSolicitud || new Date().toISOString()
        });
    }

    if (sol.fechaEntrevista) {
        const infoReserva = sol.estadoReserva ? ` · Estado: ${sol.estadoReserva}` : '';
        base.push({
            id: `mail-entrevista-${sol.id}`,
            tipo: 'CORREO',
            titulo: 'Invitación y cita de entrevista programada',
            asunto: `Entrevista Psicolaboral — ${sol.cargo}`,
            destinatario: sol.correoCandidato || 'Candidato',
            estadoEnvio: sol.estadoReserva === 'ERROR_CALENDAR' ? 'CORREO_ENVIADO_SIN_CALENDAR' : 'ENVIADO',
            mensaje: `Entrevista programada para el ${new Date(sol.fechaEntrevista).toLocaleString('es-CL')} (${sol.modalidadEntrevista || 'Online'}${infoReserva}).`,
            autor: sol.nombreResponsable || 'Sistema AquaChile',
            fecha: sol.fechaEntrevista
        });
    }

    if (sol.estado === 'FINALIZADA' || sol.resultadoEvaluacion) {
        base.push({
            id: `sys-finalizada-${sol.id}`,
            tipo: 'SISTEMA',
            titulo: `Dictamen registrado: ${sol.resultadoEvaluacion || 'Finalizada'}`,
            mensaje: sol.observacionEvaluacion || 'Proceso de evaluación psicolaboral finalizado.',
            autor: sol.nombreResponsable || 'Evaluador',
            fecha: sol.fechaEvaluacion || new Date().toISOString()
        });
    }

    return base;
};

const normalizarEntradaApi = (item, idx) => {
    const tipoRaw = (item.tipo || item.tipoEvento || 'NOTA').toUpperCase();
    const tipo = tipoRaw.includes('CORREO') || tipoRaw.includes('EMAIL')
        ? 'CORREO'
        : tipoRaw.includes('SISTEMA') || tipoRaw.includes('ESTADO')
            ? 'SISTEMA'
            : 'NOTA';

    return {
        id: item.id ?? `api-${idx}-${Date.now()}`,
        tipo,
        titulo:
            item.titulo ||
            (tipo === 'CORREO'
                ? 'Correo enviado al candidato'
                : tipo === 'SISTEMA'
                    ? 'Evento de flujo'
                    : 'Nota interna del evaluador'),
        asunto: item.asunto || '',
        destinatario: item.destinatario || '',
        estadoEnvio: item.estadoEnvio || (tipo === 'CORREO' ? 'ENVIADO' : null),
        mensaje: item.mensaje || item.contenido || item.detalle || '',
        autor: item.autorNombre || item.autor || item.usuarioNombre || 'Equipo Selección',
        fecha: item.fecha || item.fechaCreacion || item.createdAt || new Date().toISOString()
    };
};

const BitacoraSolicitud = ({
    solicitud,
    usuario,
    soloLectura = false,
    onNotificar
}) => {
    const [entradasApi, setEntradasApi] = useState([]);
    const [cargando, setCargando] = useState(false);
    const [filtroTipo, setFiltroTipo] = useState('TODOS');
    const [modoFormulario, setModoFormulario] = useState('NOTA');

    // Estado formulario nota interna
    const [textoNota, setTextoNota] = useState('');
    const [errorNota, setErrorNota] = useState('');
    const [guardandoNota, setGuardandoNota] = useState(false);

    // Estado formulario correo
    const [plantillaSeleccionada, setPlantillaSeleccionada] = useState('PERSONALIZADO');
    const [destinatarioCorreo, setDestinatarioCorreo] = useState(solicitud?.correoCandidato || '');
    const [asuntoCorreo, setAsuntoCorreo] = useState('');
    const [mensajeCorreo, setMensajeCorreo] = useState('');
    const [erroresCorreo, setErroresCorreo] = useState({});
    const [enviandoCorreo, setEnviandoCorreo] = useState(false);

    useEffect(() => {
        setDestinatarioCorreo(solicitud?.correoCandidato || '');
        setTextoNota('');
        setErrorNota('');
        setAsuntoCorreo('');
        setMensajeCorreo('');
        setErroresCorreo({});
        setPlantillaSeleccionada('PERSONALIZADO');
    }, [solicitud?.id, solicitud?.correoCandidato]);

    useEffect(() => {
        if (!solicitud?.id) return;
        let activo = true;

        const cargarBitacora = async () => {
            setCargando(true);
            try {
                const res = await api.get(`/solicitudes/${solicitud.id}/bitacora`);
                if (!activo) return;
                const lista = Array.isArray(res?.data) ? res.data : [];
                setEntradasApi(lista.map(normalizarEntradaApi));
            } catch {
                if (activo) setEntradasApi([]);
            } finally {
                if (activo) setCargando(false);
            }
        };

        cargarBitacora();
        return () => {
            activo = false;
        };
    }, [solicitud?.id]);

    const timelineCompleta = useMemo(() => {
        const base = construirEventosBaseDesdeSolicitud(solicitud);
        const combinada = [...entradasApi, ...base];
        return combinada.sort((a, b) => new Date(b.fecha || 0) - new Date(a.fecha || 0));
    }, [entradasApi, solicitud]);

    const entradasFiltradas = useMemo(() => {
        if (filtroTipo === 'TODOS') return timelineCompleta;
        return timelineCompleta.filter(e => e.tipo === filtroTipo);
    }, [timelineCompleta, filtroTipo]);

    const handleSeleccionarPlantilla = (clave) => {
        setPlantillaSeleccionada(clave);
        const tpl = PLANTILLAS_CORREO[clave];
        if (tpl && clave !== 'PERSONALIZADO') {
            setAsuntoCorreo(tpl.asunto);
            setMensajeCorreo(tpl.mensaje);
            setErroresCorreo(prev => ({ ...prev, asunto: '', mensaje: '' }));
        }
    };

    const handleGuardarNota = async (e) => {
        e.preventDefault();
        const limpio = textoNota.trim();
        if (!limpio) {
            setErrorNota('El contenido de la nota interna es obligatorio.');
            return;
        }

        setErrorNota('');
        setGuardandoNota(true);
        try {
            const payload = {
                tipo: 'NOTA',
                mensaje: limpio,
                autorNombre: usuario?.nombre || 'Evaluador'
            };
            const res = await api.post(`/solicitudes/${solicitud.id}/bitacora`, payload);
            const nuevaEntrada = res?.data
                ? normalizarEntradaApi({ ...payload, ...res.data }, 0)
                : normalizarEntradaApi({ ...payload, fecha: new Date().toISOString() }, 0);

            setEntradasApi(prev => [nuevaEntrada, ...prev]);
            setTextoNota('');
            onNotificar?.('Nota agregada a la bitácora.', 'success');
        } catch (error) {
            const msg = error?.response?.data?.message || 'No se pudo guardar la nota en la bitácora.';
            onNotificar?.(msg, 'error');
        } finally {
            setGuardandoNota(false);
        }
    };

    const validarCorreo = () => {
        const errores = {};
        const destinatario = destinatarioCorreo.trim();
        const asunto = asuntoCorreo.trim();
        const mensaje = mensajeCorreo.trim();

        if (!destinatario) {
            errores.destinatario = 'El correo del destinatario es obligatorio.';
        } else if (!EMAIL_REGEX.test(destinatario)) {
            errores.destinatario = 'Ingresa un correo destinatario válido.';
        }

        if (!asunto) {
            errores.asunto = 'El asunto del correo es obligatorio.';
        }

        if (!mensaje) {
            errores.mensaje = 'El mensaje del correo es obligatorio.';
        }

        setErroresCorreo(errores);
        return Object.keys(errores).length === 0;
    };

    const handleEnviarCorreo = async (e) => {
        e.preventDefault();
        if (!validarCorreo()) {
            return;
        }

        const asunto = asuntoCorreo.trim();
        const mensaje = mensajeCorreo.trim();
        const destinatario = destinatarioCorreo.trim();

        setEnviandoCorreo(true);
        try {
            const payload = {
                destinatario,
                asunto,
                mensaje,
                remitenteNombre: usuario?.nombre || 'Equipo Selección AquaChile'
            };
            const res = await api.post(`/solicitudes/${solicitud.id}/correos`, payload);

            const registroCorreo = normalizarEntradaApi(
                {
                    id: res?.data?.id ?? `mail-manual-${Date.now()}`,
                    tipo: 'CORREO',
                    titulo: 'Correo enviado al candidato',
                    asunto: payload.asunto,
                    destinatario: payload.destinatario,
                    estadoEnvio: res?.data?.estadoEnvio || 'ENVIADO',
                    mensaje: payload.mensaje,
                    autorNombre: payload.remitenteNombre,
                    fecha: res?.data?.fecha || new Date().toISOString()
                },
                0
            );

            setEntradasApi(prev => [registroCorreo, ...prev]);
            setAsuntoCorreo('');
            setMensajeCorreo('');
            setErroresCorreo({});
            setPlantillaSeleccionada('PERSONALIZADO');
            onNotificar?.('Correo enviado y registrado en la bitácora.', 'success');
        } catch (error) {
            const msg = error?.response?.data?.message || 'No se pudo enviar el correo al candidato.';
            onNotificar?.(msg, 'error');
        } finally {
            setEnviandoCorreo(false);
        }
    };

    const renderIconoEntrada = (tipo) => {
        if (tipo === 'CORREO') return <FiMail style={{ color: '#38bdf8' }} />;
        if (tipo === 'SISTEMA') return <FiActivity style={{ color: '#a855f7' }} />;
        return <FiMessageSquare style={{ color: '#10b981' }} />;
    };

    return (
        <div className="trello-section-block bitacora-section-block">
            <div
                className="section-block-title"
                style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <FiMessageSquare />
                    <h4>Bitácora y Correos ({timelineCompleta.length})</h4>
                </div>

                <div className="date-segmented-group" role="tablist" aria-label="Filtrar bitácora">
                    {[
                        { key: 'TODOS', label: 'Todos' },
                        { key: 'NOTA', label: 'Notas' },
                        { key: 'CORREO', label: 'Correos' },
                        { key: 'SISTEMA', label: 'Flujo' }
                    ].map(tab => (
                        <button
                            key={tab.key}
                            type="button"
                            className={`date-pill-btn ${filtroTipo === tab.key ? 'active' : ''}`}
                            onClick={() => setFiltroTipo(tab.key)}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            {!soloLectura && (
                <div
                    className="bitacora-composer-box"
                    style={{
                        backgroundColor: 'rgba(15, 23, 42, 0.55)',
                        border: '1px solid rgba(148, 163, 184, 0.18)',
                        borderRadius: '10px',
                        padding: '12px',
                        marginBottom: '14px'
                    }}
                >
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                        <button
                            type="button"
                            className={`date-pill-btn ${modoFormulario === 'NOTA' ? 'active' : ''}`}
                            onClick={() => setModoFormulario('NOTA')}
                        >
                            <FiPlus style={{ verticalAlign: '-2px', marginRight: '4px' }} />
                            Agregar nota interna
                        </button>
                        <button
                            type="button"
                            className={`date-pill-btn ${modoFormulario === 'CORREO' ? 'active' : ''}`}
                            onClick={() => setModoFormulario('CORREO')}
                        >
                            <FiMail style={{ verticalAlign: '-2px', marginRight: '4px' }} />
                            Enviar correo al candidato
                        </button>
                    </div>

                    {modoFormulario === 'NOTA' ? (
                        <form onSubmit={handleGuardarNota} noValidate>
                            <textarea
                                className={`modal-textarea ${errorNota ? 'field-input-error' : ''}`}
                                rows="2"
                                value={textoNota}
                                onChange={(e) => {
                                    setTextoNota(e.target.value);
                                    if (errorNota) setErrorNota('');
                                }}
                                placeholder="Registra acuerdos de llamada, observaciones de seguimiento o recordatorios..."
                                aria-invalid={Boolean(errorNota)}
                            />
                            {errorNota && (
                                <span className="field-inline-error" role="alert" style={{ display: 'flex', marginTop: '4px' }}>
                                    <FiAlertCircle /> {errorNota}
                                </span>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                                <button
                                    type="submit"
                                    disabled={guardandoNota}
                                    className="btn-guardar-modern"
                                    style={{ padding: '7px 14px', fontSize: '13px' }}
                                >
                                    {guardandoNota ? 'Guardando...' : 'Guardar Nota'}
                                </button>
                            </div>
                        </form>
                    ) : (
                        <form onSubmit={handleEnviarCorreo} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }} noValidate>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                                <div>
                                    <label style={{ fontSize: '11.5px', color: '#94a3b8', display: 'block', marginBottom: '3px' }}>
                                        Plantilla rápida
                                    </label>
                                    <select
                                        className="modal-select"
                                        aria-label="Plantilla de correo"
                                        value={plantillaSeleccionada}
                                        onChange={(e) => handleSeleccionarPlantilla(e.target.value)}
                                    >
                                        {Object.entries(PLANTILLAS_CORREO).map(([key, tpl]) => (
                                            <option key={key} value={key}>
                                                {tpl.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label style={{ fontSize: '11.5px', color: '#94a3b8', display: 'block', marginBottom: '3px' }}>
                                        Destinatario
                                    </label>
                                    <input
                                        type="email"
                                        className={`modal-select ${erroresCorreo.destinatario ? 'field-input-error' : ''}`}
                                        value={destinatarioCorreo}
                                        onChange={(e) => {
                                            setDestinatarioCorreo(e.target.value);
                                            if (erroresCorreo.destinatario) {
                                                setErroresCorreo(prev => ({ ...prev, destinatario: '' }));
                                            }
                                        }}
                                        placeholder="correo@candidato.cl"
                                        aria-invalid={Boolean(erroresCorreo.destinatario)}
                                    />
                                    {erroresCorreo.destinatario && (
                                        <span className="field-inline-error" role="alert" style={{ display: 'flex', marginTop: '4px' }}>
                                            <FiAlertCircle /> {erroresCorreo.destinatario}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div>
                                <input
                                    type="text"
                                    className={`modal-select ${erroresCorreo.asunto ? 'field-input-error' : ''}`}
                                    value={asuntoCorreo}
                                    onChange={(e) => {
                                        setAsuntoCorreo(e.target.value);
                                        if (erroresCorreo.asunto) {
                                            setErroresCorreo(prev => ({ ...prev, asunto: '' }));
                                        }
                                    }}
                                    placeholder="Asunto del correo..."
                                    aria-invalid={Boolean(erroresCorreo.asunto)}
                                />
                                {erroresCorreo.asunto && (
                                    <span className="field-inline-error" role="alert" style={{ display: 'flex', marginTop: '4px' }}>
                                        <FiAlertCircle /> {erroresCorreo.asunto}
                                    </span>
                                )}
                            </div>

                            <div>
                                <textarea
                                    className={`modal-textarea ${erroresCorreo.mensaje ? 'field-input-error' : ''}`}
                                    rows="3"
                                    value={mensajeCorreo}
                                    onChange={(e) => {
                                        setMensajeCorreo(e.target.value);
                                        if (erroresCorreo.mensaje) {
                                            setErroresCorreo(prev => ({ ...prev, mensaje: '' }));
                                        }
                                    }}
                                    placeholder="Redacta el correo que se enviará y quedará registrado en la bitácora..."
                                    aria-invalid={Boolean(erroresCorreo.mensaje)}
                                />
                                {erroresCorreo.mensaje && (
                                    <span className="field-inline-error" role="alert" style={{ display: 'flex', marginTop: '4px' }}>
                                        <FiAlertCircle /> {erroresCorreo.mensaje}
                                    </span>
                                )}
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                <button
                                    type="submit"
                                    disabled={enviandoCorreo}
                                    className="btn-guardar-modern"
                                    style={{ padding: '7px 14px', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <FiSend /> {enviandoCorreo ? 'Enviando correo...' : 'Enviar Correo'}
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            )}

            {cargando ? (
                <p style={{ fontSize: '13px', color: '#94a3b8' }}>Cargando historial de bitácora...</p>
            ) : entradasFiltradas.length === 0 ? (
                <div className="eval-pending-box">
                    <p>No hay registros en la bitácora para el filtro seleccionado.</p>
                </div>
            ) : (
                <div
                    className="bitacora-timeline-list"
                    style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '260px', overflowY: 'auto' }}
                >
                    {entradasFiltradas.map((item) => (
                        <div
                            key={item.id}
                            className={`bitacora-entry-card bitacora-${item.tipo.toLowerCase()}`}
                            style={{
                                backgroundColor: 'rgba(15, 23, 42, 0.45)',
                                border: '1px solid rgba(148, 163, 184, 0.16)',
                                borderRadius: '8px',
                                padding: '10px 12px'
                            }}
                        >
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: '8px',
                                    marginBottom: '4px',
                                    flexWrap: 'wrap'
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 700 }}>
                                    {renderIconoEntrada(item.tipo)}
                                    <span>{item.titulo}</span>
                                    {item.tipo === 'CORREO' && (
                                        <span
                                            style={{
                                                fontSize: '10.5px',
                                                padding: '1px 7px',
                                                borderRadius: '999px',
                                                backgroundColor: 'rgba(56, 189, 248, 0.15)',
                                                color: '#7dd3fc',
                                                border: '1px solid rgba(56, 189, 248, 0.35)'
                                            }}
                                        >
                                            {item.estadoEnvio === 'ERROR_ENVIO' ? (
                                                <><FiAlertCircle /> Error envío</>
                                            ) : (
                                                <><FiCheckCircle /> Enviado</>
                                            )}
                                        </span>
                                    )}
                                </div>

                                <span style={{ fontSize: '11.5px', color: '#94a3b8', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <FiClock />
                                    {item.fecha
                                        ? new Date(item.fecha).toLocaleString('es-CL', {
                                              day: '2-digit',
                                              month: 'short',
                                              hour: '2-digit',
                                              minute: '2-digit'
                                          })
                                        : 'Reciente'}
                                </span>
                            </div>

                            {item.asunto && (
                                <div style={{ fontSize: '12px', color: '#cbd5e1', marginBottom: '3px' }}>
                                    <strong>Asunto:</strong> {item.asunto}
                                    {item.destinatario ? ` · Para: ${item.destinatario}` : ''}
                                </div>
                            )}

                            <p style={{ margin: '4px 0', fontSize: '13px', color: '#e2e8f0', whiteSpace: 'pre-line' }}>
                                {item.mensaje}
                            </p>

                            <div style={{ fontSize: '11px', color: '#94a3b8', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <FiUser /> {item.autor}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default BitacoraSolicitud;