import React, { useMemo, useState } from 'react';
import {
    FiTrello, FiUsers, FiActivity, FiCheckCircle,
    FiCpu, FiBriefcase, FiAward, FiAlertTriangle,
    FiClock, FiUserCheck, FiSearch, FiBarChart2,
    FiAlertCircle, FiArrowRight, FiTrendingUp, FiCalendar
} from 'react-icons/fi';
import { analizarEstadoIa } from '../utils/iaHelper';

const SLA_DIAS_POR_ETAPA = {
    NUEVA_POSTULACION: 2,
    PENDIENTE: 3,
    EN_PROCESO: 5
};

const MS_POR_DIA = 86400000;

export const calcularEstadoPlazo = (sol, ahora = new Date()) => {
    if (!sol || sol.estado === 'FINALIZADA') {
        return {
            nivel: 'FINALIZADA',
            diasTranscurridos: 0,
            diasLimite: 0,
            diasAtraso: 0,
            diasRestantes: null,
            etiqueta: 'Finalizada'
        };
    }

    const fechaInicio = sol.fechaSolicitud ? new Date(sol.fechaSolicitud) : ahora;
    const msTranscurridos = Math.max(0, ahora.getTime() - fechaInicio.getTime());
    const diasTranscurridos = Math.floor(msTranscurridos / MS_POR_DIA);

    if (sol.fechaLimite) {
        const limite = new Date(sol.fechaLimite);
        const diffMs = limite.getTime() - ahora.getTime();
        if (diffMs < 0) {
            const diasAtraso = Math.max(1, Math.ceil(Math.abs(diffMs) / MS_POR_DIA));
            return {
                nivel: 'ATRASADA',
                diasTranscurridos,
                diasLimite: null,
                diasAtraso,
                diasRestantes: 0,
                etiqueta: `Atrasada (${diasAtraso} ${diasAtraso === 1 ? 'día' : 'días'})`
            };
        }
        const diasRestantes = Math.ceil(diffMs / MS_POR_DIA);
        if (diasRestantes <= 1) {
            return {
                nivel: 'POR_VENCER',
                diasTranscurridos,
                diasLimite: null,
                diasAtraso: 0,
                diasRestantes,
                etiqueta: diasRestantes === 0 ? 'Vence hoy' : 'Vence en 1 día'
            };
        }
        return {
            nivel: 'EN_PLAZO',
            diasTranscurridos,
            diasLimite: null,
            diasAtraso: 0,
            diasRestantes,
            etiqueta: `En plazo (${diasRestantes} d restantes)`
        };
    }

    const diasLimite = SLA_DIAS_POR_ETAPA[sol.estado] ?? 3;
    const fechaVencimiento = new Date(fechaInicio.getTime() + diasLimite * MS_POR_DIA);
    const diffMs = fechaVencimiento.getTime() - ahora.getTime();

    // Si está en evaluación y la entrevista ya pasó hace más de 24h sin cerrarse, también se marca atrasada
    const entrevistaVencidaMs =
        sol.estado === 'EN_PROCESO' && sol.fechaEntrevista
            ? ahora.getTime() - new Date(sol.fechaEntrevista).getTime()
            : 0;

    if (diffMs < 0 || entrevistaVencidaMs > MS_POR_DIA) {
        const atrasoPorSla = diffMs < 0 ? Math.max(1, Math.ceil(Math.abs(diffMs) / MS_POR_DIA)) : 0;
        const atrasoPorEntrevista =
            entrevistaVencidaMs > MS_POR_DIA ? Math.floor(entrevistaVencidaMs / MS_POR_DIA) : 0;
        const diasAtraso = Math.max(1, atrasoPorSla, atrasoPorEntrevista);
        return {
            nivel: 'ATRASADA',
            diasTranscurridos,
            diasLimite,
            diasAtraso,
            diasRestantes: 0,
            etiqueta: `Atrasada (${diasAtraso} ${diasAtraso === 1 ? 'día' : 'días'})`
        };
    }

    const diasRestantes = Math.ceil(diffMs / MS_POR_DIA);
    if (diasRestantes <= 1) {
        return {
            nivel: 'POR_VENCER',
            diasTranscurridos,
            diasLimite,
            diasAtraso: 0,
            diasRestantes,
            etiqueta: diasRestantes === 0 ? 'Vence hoy' : 'Vence en 1 día'
        };
    }

    return {
        nivel: 'EN_PLAZO',
        diasTranscurridos,
        diasLimite,
        diasAtraso: 0,
        diasRestantes,
        etiqueta: `En plazo (${diasRestantes} d restantes)`
    };
};

const obtenerEstadoCarga = (cargaActiva) => {
    if (cargaActiva === 0) return { label: 'Disponible', clase: 'load-free' };
    if (cargaActiva <= 5) return { label: 'Carga Óptima', clase: 'load-ok' };
    if (cargaActiva <= 10) return { label: 'Carga Alta', clase: 'load-warn' };
    return { label: 'Sobrecargado', clase: 'load-high' };
};

const describirActividadPsicologo = (sol) => {
    const responsable = sol?.nombreResponsable;

    if (!responsable) {
        return {
            responsable: 'Sin asignar',
            accion: 'Ingresó en Bandeja sin Asignar',
            sinAsignar: true
        };
    }

    if (sol.estado === 'NUEVA_POSTULACION') {
        return {
            responsable,
            accion: 'Aceptó la postulación en su tablero',
            sinAsignar: false
        };
    }

    if (sol.estado === 'PENDIENTE') {
        return {
            responsable,
            accion: 'Movió a Pendientes de Revisión',
            sinAsignar: false
        };
    }

    if (sol.estado === 'EN_PROCESO') {
        return {
            responsable,
            accion: sol.fechaEntrevista
                ? 'Agendó entrevista y pasó a Evaluación'
                : 'Inició Evaluación Psicológica',
            sinAsignar: false
        };
    }

    if (sol.estado === 'FINALIZADA') {
        return {
            responsable,
            accion: `Finalizó evaluación (${sol.resultadoEvaluacion || 'Dictamen emitido'})`,
            sinAsignar: false
        };
    }

    return {
        responsable,
        accion: 'Gestionó la postulación',
        sinAsignar: false
    };
};

const AnilloProgreso = ({ porcentaje }) => {
    const pct = Math.min(100, Math.max(0, Number(porcentaje) || 0));
    const radio = 36;
    const circunferencia = 2 * Math.PI * radio;
    const offset = circunferencia - (pct / 100) * circunferencia;

    return (
        <div className="ring-container">
            <svg width="92" height="92" viewBox="0 0 92 92" className="ring-svg">
                <circle
                    cx="46"
                    cy="46"
                    r={radio}
                    className="ring-track"
                    strokeWidth="8"
                    fill="none"
                />
                <circle
                    cx="46"
                    cy="46"
                    r={radio}
                    className="ring-progress"
                    strokeWidth="8"
                    fill="none"
                    strokeDasharray={circunferencia}
                    strokeDashoffset={offset}
                    strokeLinecap="round"
                />
            </svg>
            <div className="ring-center-text">
                <strong>{pct}%</strong>
                <span>Cierre</span>
            </div>
        </div>
    );
};

const MetricasPsicologo = ({
    esAdmin,
    metricasEquipo,
    solicitudes,
    solicitudesFiltradas,
    columnas,
    areasDisponibles,
    obtenerColorFamilia,
    obtenerIniciales,
    onIrAlTablero,
    onIrABandeja,
    onSeleccionarSolicitud
}) => {
    const [subVista, setSubVista] = useState('general'); // 'general' | 'plazos' | 'equipo'
    const [busquedaPsi, setBusquedaPsi] = useState('');
    const [ordenPsi, setOrdenPsi] = useState('carga'); // 'carga' | 'finalizadas' | 'tasa' | 'nombre'
    const [filtroFechaTabla, setFiltroFechaTabla] = useState('TODAS');
    const [mostrarTodosTabla, setMostrarTodosTabla] = useState(false);

    // Filtros de la subvista Plazos y Atrasados
    const [filtroNivelPlazo, setFiltroNivelPlazo] = useState('TODAS'); // 'TODAS' | 'ATRASADA' | 'POR_VENCER' | 'EN_PLAZO'
    const [filtroEtapaPlazo, setFiltroEtapaPlazo] = useState('TODAS');
    const [busquedaPlazo, setBusquedaPlazo] = useState('');

    const cumpleFecha = (fechaIso, rango) => {
        if (rango === 'TODAS' || !fechaIso) return true;
        const fecha = new Date(fechaIso);
        const ahora = new Date();
        if (rango === 'HOY') {
            return fecha.toDateString() === ahora.toDateString();
        }
        if (rango === 'SEMANA') {
            return (ahora - fecha) <= 7 * 86400000;
        }
        if (rango === 'MES') {
            return fecha.getMonth() === ahora.getMonth() && fecha.getFullYear() === ahora.getFullYear();
        }
        return true;
    };

    const candidatosRecientes = [...solicitudesFiltradas]
        .filter(s => cumpleFecha(s.fechaSolicitud, filtroFechaTabla))
        .sort((a, b) => new Date(b.fechaSolicitud || 0) - new Date(a.fechaSolicitud || 0));

    const candidatosVisibles = mostrarTodosTabla
        ? candidatosRecientes
        : candidatosRecientes.slice(0, 6);

    const totalSolicitudes = solicitudes.length;
    const totalNuevas = solicitudes.filter(s => s.estado === 'NUEVA_POSTULACION').length;
    const totalPendientes = solicitudes.filter(s => s.estado === 'PENDIENTE').length;
    const totalEnProceso = solicitudes.filter(s => s.estado === 'EN_PROCESO').length;
    const totalFinalizadas = solicitudes.filter(s => s.estado === 'FINALIZADA').length;
    const tasaFinalizacion = totalSolicitudes > 0 ? Math.round((totalFinalizadas / totalSolicitudes) * 100) : 0;

    // Análisis de plazos sobre postulaciones activas (no finalizadas)
    const analisisPlazos = useMemo(() => {
        const ahora = new Date();
        const activas = solicitudes
            .filter(s => s.estado !== 'FINALIZADA')
            .map(sol => ({
                sol,
                plazo: calcularEstadoPlazo(sol, ahora)
            }));

        const prioridad = { ATRASADA: 0, POR_VENCER: 1, EN_PLAZO: 2 };
        activas.sort((a, b) => {
            const pA = prioridad[a.plazo.nivel] ?? 3;
            const pB = prioridad[b.plazo.nivel] ?? 3;
            if (pA !== pB) return pA - pB;
            if (a.plazo.nivel === 'ATRASADA') {
                return b.plazo.diasAtraso - a.plazo.diasAtraso;
            }
            return (a.plazo.diasRestantes ?? 99) - (b.plazo.diasRestantes ?? 99);
        });

        const atrasadas = activas.filter(item => item.plazo.nivel === 'ATRASADA');
        const porVencer = activas.filter(item => item.plazo.nivel === 'POR_VENCER');
        const enPlazo = activas.filter(item => item.plazo.nivel === 'EN_PLAZO');

        const promedioDiasActivas =
            activas.length > 0
                ? Math.round(
                      activas.reduce((acc, item) => acc + item.plazo.diasTranscurridos, 0) /
                          activas.length
                  )
                : 0;

        return {
            activas,
            atrasadas,
            porVencer,
            enPlazo,
            promedioDiasActivas
        };
    }, [solicitudes]);

    const plazosFiltrados = useMemo(() => {
        const q = busquedaPlazo.trim().toLowerCase();
        return analisisPlazos.activas.filter(({ sol, plazo }) => {
            const okNivel = filtroNivelPlazo === 'TODAS' || plazo.nivel === filtroNivelPlazo;
            const okEtapa = filtroEtapaPlazo === 'TODAS' || sol.estado === filtroEtapaPlazo;
            const okTexto =
                !q ||
                (sol.nombreCandidato || '').toLowerCase().includes(q) ||
                (sol.cargo || '').toLowerCase().includes(q) ||
                (sol.nombreResponsable || '').toLowerCase().includes(q) ||
                `#sol-${sol.id}`.includes(q);
            return okNivel && okEtapa && okTexto;
        });
    }, [analisisPlazos.activas, filtroNivelPlazo, filtroEtapaPlazo, busquedaPlazo]);

    const conIaExitosa = solicitudes.filter(
        s => (s.estado === 'PENDIENTE' || s.estado === 'EN_PROCESO' || s.estado === 'FINALIZADA') &&
            analizarEstadoIa(s.recomendacionIa).estado === 'ok'
    ).length;

    const conErrorIa = solicitudes.filter(
        s => (s.estado === 'PENDIENTE' || s.estado === 'EN_PROCESO' || s.estado === 'FINALIZADA') &&
            analizarEstadoIa(s.recomendacionIa).estado === 'error'
    ).length;

    const aptosCount = solicitudes.filter(s => s.resultadoEvaluacion === 'Apto').length;
    const aptosObsCount = solicitudes.filter(s => s.resultadoEvaluacion === 'Apto con Observaciones').length;
    const noAptosCount = solicitudes.filter(s => s.resultadoEvaluacion === 'No Apto').length;

    const listaPsicologos = Array.isArray(metricasEquipo?.psicologos) ? metricasEquipo.psicologos : [];
    const totalPsicologos = metricasEquipo?.totalPsicologos ?? listaPsicologos.length;
    const totalAsignadasEquipo = metricasEquipo?.totalAsignadasPsicologos ?? 0;
    const sinAsignar = metricasEquipo?.sinAsignar ?? 0;
    const promedioDiasEquipo = metricasEquipo?.promedioDiasEquipo;
    const pctAsignacionGlobal = totalSolicitudes > 0
        ? Math.round((totalAsignadasEquipo / totalSolicitudes) * 100)
        : 0;

    const psicologosFiltrados = listaPsicologos
        .filter(psi => {
            const q = busquedaPsi.trim().toLowerCase();
            if (!q) return true;
            return (
                (psi.nombre || '').toLowerCase().includes(q) ||
                (psi.correo || '').toLowerCase().includes(q)
            );
        })
        .sort((a, b) => {
            if (ordenPsi === 'finalizadas') return (b.finalizadas || 0) - (a.finalizadas || 0);
            if (ordenPsi === 'tasa') return (b.tasaFinalizacion || 0) - (a.tasaFinalizacion || 0);
            if (ordenPsi === 'nombre') return (a.nombre || '').localeCompare(b.nombre || '');
            const cargaA = (a.pendientes || 0) + (a.enEvaluacion || 0);
            const cargaB = (b.pendientes || 0) + (b.enEvaluacion || 0);
            return cargaB - cargaA;
        });

    const maxCargaEquipo = Math.max(
        1,
        ...listaPsicologos.map(p => (p.totalAsignadas || 0))
    );

    const renderBadgePlazo = (plazo) => {
        if (plazo.nivel === 'ATRASADA') {
            return (
                <span
                    className="plazo-badge plazo-atrasada"
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '3px 9px',
                        borderRadius: '999px',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        backgroundColor: 'rgba(239, 68, 68, 0.16)',
                        color: '#fca5a5',
                        border: '1px solid rgba(239, 68, 68, 0.45)'
                    }}
                >
                    <FiAlertTriangle /> {plazo.etiqueta}
                </span>
            );
        }
        if (plazo.nivel === 'POR_VENCER') {
            return (
                <span
                    className="plazo-badge plazo-por-vencer"
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '3px 9px',
                        borderRadius: '999px',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        backgroundColor: 'rgba(245, 158, 11, 0.16)',
                        color: '#fcd34d',
                        border: '1px solid rgba(245, 158, 11, 0.45)'
                    }}
                >
                    <FiClock /> {plazo.etiqueta}
                </span>
            );
        }
        return (
            <span
                className="plazo-badge plazo-en-plazo"
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '3px 9px',
                    borderRadius: '999px',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    backgroundColor: 'rgba(16, 185, 129, 0.16)',
                    color: '#6ee7b7',
                    border: '1px solid rgba(16, 185, 129, 0.4)'
                }}
            >
                <FiCheckCircle /> {plazo.etiqueta}
            </span>
        );
    };

    return (
        <main className="overview-container">
            {/* CABECERA PRINCIPAL + SELECTOR DE SUBVISTAS */}
            <div className="overview-welcome-pro">
                <div className="welcome-top-row">
                    <div>
                        <h1>
                            {subVista === 'equipo' && esAdmin
                                ? 'Rendimiento del Equipo de Psicólogos'
                                : subVista === 'plazos'
                                    ? 'Control de Plazos y Postulaciones Atrasadas'
                                    : 'Panel de Control de Selección'}
                        </h1>
                        <p>
                            {subVista === 'equipo' && esAdmin
                                ? 'Supervisa la distribución de carga laboral, velocidad de cierre y calidad de dictámenes por psicólogo.'
                                : subVista === 'plazos'
                                    ? 'Monitorea el cumplimiento de tiempos SLA por etapa e identifica postulaciones vencidas o próximas a vencer.'
                                    : 'Resumen en tiempo real del flujo de postulaciones, evaluaciones psicológicas y análisis de CV con IA.'}
                        </p>
                    </div>
                    <button className="btn-go-board" onClick={onIrAlTablero}>
                        <FiTrello /> Ir al Tablero Kanban
                    </button>
                </div>

                <div className="metrics-subtabs">
                    <button
                        className={`metrics-subtab-btn ${subVista === 'general' ? 'active' : ''}`}
                        onClick={() => setSubVista('general')}
                    >
                        <FiBarChart2 /> Panorama General
                    </button>

                    <button
                        className={`metrics-subtab-btn ${subVista === 'plazos' ? 'active' : ''}`}
                        onClick={() => setSubVista('plazos')}
                    >
                        <FiClock /> Plazos y Atrasados
                        <span className="subtab-count">{analisisPlazos.activas.length}</span>
                        {analisisPlazos.atrasadas.length > 0 && (
                            <span
                                className="subtab-alert-dot"
                                title={`${analisisPlazos.atrasadas.length} postulaciones atrasadas`}
                            >
                                {analisisPlazos.atrasadas.length} atrasadas
                            </span>
                        )}
                    </button>

                    {esAdmin && (
                        <button
                            className={`metrics-subtab-btn ${subVista === 'equipo' ? 'active' : ''}`}
                            onClick={() => setSubVista('equipo')}
                        >
                            <FiUserCheck /> Rendimiento del Equipo
                            <span className="subtab-count">{totalPsicologos}</span>
                            {sinAsignar > 0 && (
                                <span className="subtab-alert-dot" title={`${sinAsignar} postulaciones sin asignar`}>
                                    {sinAsignar} sin asignar
                                </span>
                            )}
                        </button>
                    )}
                </div>
            </div>

            {/* =========================================================
                SUBVISTA A: PANORAMA GENERAL
               ========================================================= */}
            {subVista === 'general' && (
                <>
                    <section className="kpi-grid">
                        <div className="kpi-card">
                            <div className="kpi-icon-box blue"><FiUsers /></div>
                            <div className="kpi-details">
                                <span className="kpi-label">Total Postulaciones</span>
                                <h2 className="kpi-value">{totalSolicitudes}</h2>
                                <span className="kpi-sub">{totalNuevas} nuevas sin revisar</span>
                            </div>
                        </div>

                        <div className="kpi-card">
                            <div className="kpi-icon-box purple"><FiActivity /></div>
                            <div className="kpi-details">
                                <span className="kpi-label">En Evaluación Activa</span>
                                <h2 className="kpi-value">{totalEnProceso}</h2>
                                <span className="kpi-sub">{totalPendientes} pendientes de revisión</span>
                            </div>
                        </div>

                        <div className="kpi-card">
                            <div className="kpi-icon-box green"><FiCheckCircle /></div>
                            <div className="kpi-details">
                                <span className="kpi-label">Tasa de Finalización</span>
                                <h2 className="kpi-value">{tasaFinalizacion}%</h2>
                                <span className="kpi-sub">{totalFinalizadas} procesos cerrados</span>
                            </div>
                        </div>

                        <div className="kpi-card">
                            <div className="kpi-icon-box cyan"><FiCpu /></div>
                            <div className="kpi-details">
                                <span className="kpi-label">CVs Evaluados con IA</span>
                                <h2 className="kpi-value">{conIaExitosa}</h2>
                                <span className="kpi-sub">
                                    {conErrorIa > 0
                                        ? `${conErrorIa} con error al procesar`
                                        : 'Análisis exitosos de Gemini'}
                                </span>
                            </div>
                        </div>
                    </section>

                    {/* TARJETA RESUMEN DE PLAZOS Y ATRASADOS */}
                    <section className="recent-candidates-card" style={{ marginBottom: '20px' }}>
                        <div className="recent-header recent-header-flex">
                            <div>
                                <h3><FiClock /> Control de Plazos y SLA Activo</h3>
                                <p>
                                    Estado de cumplimiento según tiempos objetivo por etapa (Nuevas: 2d · Revisión: 3d · Evaluación: 5d).
                                </p>
                            </div>
                            <button
                                type="button"
                                className="btn-table-view"
                                onClick={() => setSubVista('plazos')}
                            >
                                Ver panel de plazos <FiArrowRight />
                            </button>
                        </div>

                        <div className="evaluation-summary-boxes">
                            <div
                                className="eval-stat-box no-apto"
                                style={{ cursor: 'pointer' }}
                                onClick={() => {
                                    setFiltroNivelPlazo('ATRASADA');
                                    setSubVista('plazos');
                                }}
                            >
                                <span className="eval-num">{analisisPlazos.atrasadas.length}</span>
                                <span className="eval-title">Atrasadas</span>
                            </div>
                            <div
                                className="eval-stat-box obs"
                                style={{ cursor: 'pointer' }}
                                onClick={() => {
                                    setFiltroNivelPlazo('POR_VENCER');
                                    setSubVista('plazos');
                                }}
                            >
                                <span className="eval-num">{analisisPlazos.porVencer.length}</span>
                                <span className="eval-title">Por Vencer (≤ 24h)</span>
                            </div>
                            <div
                                className="eval-stat-box apto"
                                style={{ cursor: 'pointer' }}
                                onClick={() => {
                                    setFiltroNivelPlazo('EN_PLAZO');
                                    setSubVista('plazos');
                                }}
                            >
                                <span className="eval-num">{analisisPlazos.enPlazo.length}</span>
                                <span className="eval-title">En Plazo</span>
                            </div>
                        </div>
                    </section>

                    <section className="charts-grid">
                        <div className="chart-card">
                            <div className="chart-header">
                                <h3><FiActivity /> Embudo del Proceso (Pipeline)</h3>
                                <span className="chart-subtitle">Candidatos por etapa actual</span>
                            </div>
                            <div className="pipeline-bars">
                                {columnas.map(col => {
                                    const count = solicitudes.filter(s => s.estado === col.key).length;
                                    const pct = totalSolicitudes > 0 ? Math.round((count / totalSolicitudes) * 100) : 0;
                                    return (
                                        <div key={col.key} className="pipeline-row">
                                            <div className="pipeline-row-label">
                                                <div className="pipeline-label-left">
                                                    <span className="dot" style={{ backgroundColor: col.color }}></span>
                                                    <span>{col.titulo}</span>
                                                </div>
                                                <strong>{count} ({pct}%)</strong>
                                            </div>
                                            <div className="pipeline-track">
                                                <div
                                                    className="pipeline-fill"
                                                    style={{ width: `${Math.max(pct, 6)}%`, backgroundColor: col.color }}
                                                ></div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="chart-card">
                            <div className="chart-header">
                                <h3><FiBriefcase /> Postulaciones por Área</h3>
                                <span className="chart-subtitle">Volumen según familia de cargo</span>
                            </div>
                            <div className="familia-distribution">
                                {areasDisponibles.map(familia => {
                                    const count = solicitudes.filter(s => s.familiaCargo === familia).length;
                                    const pct = totalSolicitudes > 0 ? Math.round((count / totalSolicitudes) * 100) : 0;
                                    const colorInfo = obtenerColorFamilia(familia);
                                    return (
                                        <div key={familia} className="familia-stat-item">
                                            <div className="familia-stat-top">
                                                <span
                                                    className="trello-label-pill"
                                                    style={{ backgroundColor: colorInfo.bg, color: colorInfo.text }}
                                                >
                                                    {familia}
                                                </span>
                                                <span className="familia-stat-number">{count} candidatos</span>
                                            </div>
                                            <div className="pipeline-track">
                                                <div
                                                    className="pipeline-fill"
                                                    style={{ width: `${Math.max(pct, 6)}%`, backgroundColor: colorInfo.bg }}
                                                ></div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="chart-card">
                            <div className="chart-header">
                                <h3><FiAward /> Dictámenes Psicolaborales</h3>
                                <span className="chart-subtitle">Desglose de candidatos evaluados</span>
                            </div>
                            <div className="evaluation-summary-boxes">
                                <div className="eval-stat-box apto">
                                    <span className="eval-num">{aptosCount}</span>
                                    <span className="eval-title">Aptos</span>
                                </div>
                                <div className="eval-stat-box obs">
                                    <span className="eval-num">{aptosObsCount}</span>
                                    <span className="eval-title">Con Observaciones</span>
                                </div>
                                <div className="eval-stat-box no-apto">
                                    <span className="eval-num">{noAptosCount}</span>
                                    <span className="eval-title">No Aptos</span>
                                </div>
                            </div>
                            <p className="eval-helper-note">
                                Al mover un candidato a <strong>Pendientes de Revisión</strong>, Gemini analiza su CV automáticamente en segundo plano.
                            </p>
                        </div>
                    </section>

                    <section className="recent-candidates-card">
                        <div className="recent-header recent-header-flex">
                            <div>
                                <h3>Actividad Reciente ({candidatosRecientes.length})</h3>
                                <p>Últimas postulaciones, psicólogo responsable y acción realizada. Haz clic en una fila para abrir la ficha.</p>
                            </div>
                            <div className="date-segmented-group">
                                {[
                                    { key: 'TODAS', label: 'Todas' },
                                    { key: 'HOY', label: 'Hoy' },
                                    { key: 'SEMANA', label: '7 días' },
                                    { key: 'MES', label: 'Este mes' }
                                ].map(op => (
                                    <button
                                        key={op.key}
                                        type="button"
                                        className={`date-pill-btn ${filtroFechaTabla === op.key ? 'active' : ''}`}
                                        onClick={() => {
                                            setFiltroFechaTabla(op.key);
                                            setMostrarTodosTabla(false);
                                        }}
                                    >
                                        {op.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="table-responsive">
                            <table className="ats-table">
                                <thead>
                                    <tr>
                                        <th>Candidato</th>
                                        <th>Cargo / Familia</th>
                                        <th>Psicólogo / Acción</th>
                                        <th>Etapa Actual</th>
                                        <th>Análisis IA (Gemini)</th>
                                        <th>Fecha</th>
                                        <th>Acción</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {candidatosVisibles.length === 0 ? (
                                        <tr>
                                            <td colSpan="7" style={{ textAlign: 'center', padding: '24px', color: '#94a3b8' }}>
                                                No hay postulaciones registradas en el rango de fecha seleccionado.
                                            </td>
                                        </tr>
                                    ) : (
                                        candidatosVisibles.map(sol => {
                                            const colInfo = columnas.find(c => c.key === sol.estado) || columnas[0];
                                            const famColor = obtenerColorFamilia(sol.familiaCargo);
                                            const etapaConIa =
                                                sol.estado === 'PENDIENTE' ||
                                                sol.estado === 'EN_PROCESO' ||
                                                sol.estado === 'FINALIZADA';
                                            const infoIa = analizarEstadoIa(sol.recomendacionIa);
                                            const actividad = describirActividadPsicologo(sol);

                                            return (
                                                <tr key={sol.id} onClick={() => onSeleccionarSolicitud(sol)}>
                                                    <td>
                                                        <div className="table-candidate-cell">
                                                            <div className="mini-avatar">{obtenerIniciales(sol.nombreCandidato)}</div>
                                                            <div>
                                                                <div className="candidate-strong">{sol.nombreCandidato}</div>
                                                                <div className="candidate-sub">
                                                                    #SOL-{sol.id}{sol.rutCandidato ? ` · ${sol.rutCandidato}` : ''}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span
                                                            className="trello-label-pill small"
                                                            style={{ backgroundColor: famColor.bg, color: famColor.text }}
                                                        >
                                                            {sol.familiaCargo || 'General'}
                                                        </span>
                                                        <div className="table-cargo-text">{sol.cargo}</div>
                                                    </td>
                                                    <td>
                                                        <div className="activity-psi-cell">
                                                            <span className={`activity-psi-name ${actividad.sinAsignar ? 'is-unassigned' : ''}`}>
                                                                <FiUserCheck /> {actividad.responsable}
                                                            </span>
                                                            <span className="activity-psi-action">{actividad.accion}</span>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span className="stage-badge" style={{ borderColor: colInfo.color, color: colInfo.color }}>
                                                            <span className="dot" style={{ backgroundColor: colInfo.color }}></span>
                                                            {colInfo.titulo}
                                                        </span>
                                                    </td>
                                                    <td className="ia-snippet-cell">
                                                        {!etapaConIa ? (
                                                            <span className="no-ia-text">Se genera al pasar a "Pendientes de Revisión"</span>
                                                        ) : infoIa.estado === 'error' ? (
                                                            <span className="ia-error-preview">
                                                                <FiAlertTriangle className="ia-inline-icon error" />
                                                                Error al procesar CV con IA
                                                            </span>
                                                        ) : infoIa.estado === 'sin_cv' ? (
                                                            <span className="no-ia-text">Sin CV adjunto para analizar</span>
                                                        ) : infoIa.estado === 'ok' ? (
                                                            <span className="ia-preview-text">
                                                                {infoIa.puntaje !== null && (
                                                                    <span className="trello-badge ia-score-badge">
                                                                        {infoIa.puntaje}/10
                                                                    </span>
                                                                )}
                                                                {sol.recomendacionIa.length > 70
                                                                    ? `${sol.recomendacionIa.substring(0, 70)}...`
                                                                    : sol.recomendacionIa}
                                                            </span>
                                                        ) : (
                                                            <span className="no-ia-text">Analizando CV en segundo plano...</span>
                                                        )}
                                                    </td>
                                                    <td className="date-cell">
                                                        {sol.fechaSolicitud ? new Date(sol.fechaSolicitud).toLocaleDateString('es-CL') : 'Reciente'}
                                                    </td>
                                                    <td>
                                                        <button
                                                            className="btn-table-view"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                onSeleccionarSolicitud(sol);
                                                            }}
                                                        >
                                                            Ver Ficha
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {candidatosRecientes.length > 6 && (
                            <div className="table-show-more-wrap">
                                <button
                                    type="button"
                                    className="btn-show-more-rows"
                                    onClick={() => setMostrarTodosTabla(!mostrarTodosTabla)}
                                >
                                    {mostrarTodosTabla
                                        ? 'Mostrar solo las 6 más recientes'
                                        : `Ver todas las postulaciones (${candidatosRecientes.length})`}
                                </button>
                            </div>
                        )}
                    </section>
                </>
            )}

            {/* =========================================================
                SUBVISTA B: PANEL DE PLAZOS Y ATRASADOS
               ========================================================= */}
            {subVista === 'plazos' && (
                <>
                    {analisisPlazos.atrasadas.length > 0 && (
                        <div className="unassigned-alert-banner">
                            <div className="unassigned-alert-left">
                                <div className="unassigned-icon-circle"><FiAlertTriangle /></div>
                                <div>
                                    <h4>
                                        Atención: {analisisPlazos.atrasadas.length}{' '}
                                        {analisisPlazos.atrasadas.length === 1
                                            ? 'postulación supera el plazo SLA esperado'
                                            : 'postulaciones superan el plazo SLA esperado'}
                                    </h4>
                                    <p>
                                        Prioriza el avance o dictamen de estos candidatos desde su ficha para evitar cuellos de botella en selección.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="btn-assign-now"
                                onClick={() => setFiltroNivelPlazo('ATRASADA')}
                            >
                                Filtrar atrasadas ({analisisPlazos.atrasadas.length}) <FiArrowRight />
                            </button>
                        </div>
                    )}

                    <section className="kpi-grid">
                        <div className={`kpi-card ${analisisPlazos.atrasadas.length > 0 ? 'kpi-card-warn' : ''}`}>
                            <div className="kpi-icon-box amber"><FiAlertTriangle /></div>
                            <div className="kpi-details">
                                <span className="kpi-label">Atrasadas (Vencidas)</span>
                                <h2 className="kpi-value">{analisisPlazos.atrasadas.length}</h2>
                                <span className="kpi-sub">Fuera de plazo objetivo</span>
                            </div>
                        </div>

                        <div className="kpi-card">
                            <div className="kpi-icon-box purple"><FiClock /></div>
                            <div className="kpi-details">
                                <span className="kpi-label">Por Vencer (≤ 24h)</span>
                                <h2 className="kpi-value">{analisisPlazos.porVencer.length}</h2>
                                <span className="kpi-sub">Requieren gestión hoy</span>
                            </div>
                        </div>

                        <div className="kpi-card">
                            <div className="kpi-icon-box green"><FiCheckCircle /></div>
                            <div className="kpi-details">
                                <span className="kpi-label">En Plazo</span>
                                <h2 className="kpi-value">{analisisPlazos.enPlazo.length}</h2>
                                <span className="kpi-sub">Dentro de tiempos SLA</span>
                            </div>
                        </div>

                        <div className="kpi-card">
                            <div className="kpi-icon-box blue"><FiCalendar /></div>
                            <div className="kpi-details">
                                <span className="kpi-label">Antigüedad Promedio</span>
                                <h2 className="kpi-value">{analisisPlazos.promedioDiasActivas} d</h2>
                                <span className="kpi-sub">En procesos activos</span>
                            </div>
                        </div>
                    </section>

                    <section className="recent-candidates-card">
                        <div className="recent-header recent-header-flex" style={{ flexWrap: 'wrap', gap: '12px' }}>
                            <div>
                                <h3>Seguimiento de Plazos por Postulación ({plazosFiltrados.length})</h3>
                                <p>Ordenadas por urgencia. Haz clic en cualquier fila para abrir su ficha o bitácora.</p>
                            </div>

                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                                <div className="kanban-search-box">
                                    <FiSearch className="search-icon" />
                                    <input
                                        type="text"
                                        placeholder="Buscar candidato, cargo o responsable..."
                                        value={busquedaPlazo}
                                        onChange={(e) => setBusquedaPlazo(e.target.value)}
                                    />
                                </div>

                                <select
                                    className="team-sort-select"
                                    aria-label="Filtrar por estado de plazo"
                                    value={filtroNivelPlazo}
                                    onChange={(e) => setFiltroNivelPlazo(e.target.value)}
                                >
                                    <option value="TODAS">Todos los plazos ({analisisPlazos.activas.length})</option>
                                    <option value="ATRASADA">Atrasadas ({analisisPlazos.atrasadas.length})</option>
                                    <option value="POR_VENCER">Por vencer ({analisisPlazos.porVencer.length})</option>
                                    <option value="EN_PLAZO">En plazo ({analisisPlazos.enPlazo.length})</option>
                                </select>

                                <select
                                    className="team-sort-select"
                                    aria-label="Filtrar por etapa"
                                    value={filtroEtapaPlazo}
                                    onChange={(e) => setFiltroEtapaPlazo(e.target.value)}
                                >
                                    <option value="TODAS">Todas las etapas activas</option>
                                    {columnas
                                        .filter(c => c.key !== 'FINALIZADA')
                                        .map(col => (
                                            <option key={col.key} value={col.key}>
                                                {col.titulo}
                                            </option>
                                        ))}
                                </select>
                            </div>
                        </div>

                        <div className="table-responsive">
                            <table className="ats-table">
                                <thead>
                                    <tr>
                                        <th>Candidato</th>
                                        <th>Cargo / Área</th>
                                        <th>Responsable</th>
                                        <th>Etapa Actual</th>
                                        <th>Ingreso / Antigüedad</th>
                                        <th>Estado de Plazo</th>
                                        <th>Acción</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {plazosFiltrados.length === 0 ? (
                                        <tr>
                                            <td colSpan="7" style={{ textAlign: 'center', padding: '24px', color: '#94a3b8' }}>
                                                No hay postulaciones activas que coincidan con el filtro de plazos seleccionado.
                                            </td>
                                        </tr>
                                    ) : (
                                        plazosFiltrados.map(({ sol, plazo }) => {
                                            const colInfo = columnas.find(c => c.key === sol.estado) || columnas[0];
                                            const famColor = obtenerColorFamilia(sol.familiaCargo);

                                            return (
                                                <tr key={sol.id} onClick={() => onSeleccionarSolicitud(sol)}>
                                                    <td>
                                                        <div className="table-candidate-cell">
                                                            <div className="mini-avatar">{obtenerIniciales(sol.nombreCandidato)}</div>
                                                            <div>
                                                                <div className="candidate-strong">{sol.nombreCandidato}</div>
                                                                <div className="candidate-sub">#SOL-{sol.id}</div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span
                                                            className="trello-label-pill small"
                                                            style={{ backgroundColor: famColor.bg, color: famColor.text }}
                                                        >
                                                            {sol.familiaCargo || 'General'}
                                                        </span>
                                                        <div className="table-cargo-text">{sol.cargo}</div>
                                                    </td>
                                                    <td>
                                                        <span className="activity-psi-name">
                                                            <FiUserCheck /> {sol.nombreResponsable || 'Sin asignar'}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <span className="stage-badge" style={{ borderColor: colInfo.color, color: colInfo.color }}>
                                                            <span className="dot" style={{ backgroundColor: colInfo.color }}></span>
                                                            {colInfo.titulo}
                                                        </span>
                                                    </td>
                                                    <td className="date-cell">
                                                        <div>
                                                            {sol.fechaSolicitud
                                                                ? new Date(sol.fechaSolicitud).toLocaleDateString('es-CL')
                                                                : 'Reciente'}
                                                        </div>
                                                        <small style={{ color: '#94a3b8' }}>
                                                            {plazo.diasTranscurridos} {plazo.diasTranscurridos === 1 ? 'día' : 'días'} en flujo
                                                        </small>
                                                    </td>
                                                    <td>{renderBadgePlazo(plazo)}</td>
                                                    <td>
                                                        <button
                                                            type="button"
                                                            className="btn-table-view"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                onSeleccionarSolicitud(sol);
                                                            }}
                                                        >
                                                            Ver Ficha
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </>
            )}

            {/* =========================================================
                SUBVISTA C: RENDIMIENTO DEL EQUIPO (ADMIN / ANALISTA / JEFATURA)
               ========================================================= */}
            {subVista === 'equipo' && esAdmin && (
                <>
                    {sinAsignar > 0 && (
                        <div className="unassigned-alert-banner">
                            <div className="unassigned-alert-left">
                                <div className="unassigned-icon-circle"><FiAlertCircle /></div>
                                <div>
                                    <h4>
                                        Tienes {sinAsignar} {sinAsignar === 1 ? 'postulación sin psicólogo asignado' : 'postulaciones sin psicólogo asignado'}
                                    </h4>
                                    <p>
                                        Las postulaciones nuevas esperan en la Bandeja sin Asignar hasta que un psicólogo las acepte en su Tablero Kanban.
                                    </p>
                                </div>
                            </div>
                            {typeof onIrABandeja === 'function' ? (
                                <button className="btn-assign-now" onClick={onIrABandeja}>
                                    Ir a Bandeja sin Asignar <FiArrowRight />
                                </button>
                            ) : (
                                <button className="btn-assign-now" onClick={onIrAlTablero}>
                                    Revisar en Tablero <FiArrowRight />
                                </button>
                            )}
                        </div>
                    )}

                    <section className="kpi-grid">
                        <div className="kpi-card">
                            <div className="kpi-icon-box blue"><FiUsers /></div>
                            <div className="kpi-details">
                                <span className="kpi-label">Psicólogos Activos</span>
                                <h2 className="kpi-value">{totalPsicologos}</h2>
                                <span className="kpi-sub">Con rol PSICOLOGO en sistema</span>
                            </div>
                        </div>

                        <div className="kpi-card">
                            <div className="kpi-icon-box purple"><FiUserCheck /></div>
                            <div className="kpi-details">
                                <span className="kpi-label">Cartera Asignada</span>
                                <h2 className="kpi-value">{totalAsignadasEquipo}</h2>
                                <span className="kpi-sub">{pctAsignacionGlobal}% del total de postulaciones</span>
                            </div>
                        </div>

                        <div className={`kpi-card ${sinAsignar > 0 ? 'kpi-card-warn' : ''}`}>
                            <div className="kpi-icon-box amber"><FiAlertTriangle /></div>
                            <div className="kpi-details">
                                <span className="kpi-label">Sin Asignar</span>
                                <h2 className="kpi-value">{sinAsignar}</h2>
                                <span className="kpi-sub">
                                    {sinAsignar > 0 ? 'Requieren responsable' : 'Todas las solicitudes asignadas'}
                                </span>
                            </div>
                        </div>

                        <div className="kpi-card">
                            <div className="kpi-icon-box green"><FiClock /></div>
                            <div className="kpi-details">
                                <span className="kpi-label">Tiempo Prom. Cierre</span>
                                <h2 className="kpi-value">
                                    {promedioDiasEquipo !== null && promedioDiasEquipo !== undefined
                                        ? `${promedioDiasEquipo} d`
                                        : '—'}
                                </h2>
                                <span className="kpi-sub">Desde postulación a dictamen</span>
                            </div>
                        </div>
                    </section>

                    <section className="team-controls-bar">
                        <div className="team-controls-title">
                            <h3><FiTrendingUp /> Desempeño Individual ({psicologosFiltrados.length})</h3>
                            <span>Cada tarjeta refleja carga activa, velocidad de cierre y distribución de dictámenes.</span>
                        </div>
                        <div className="team-controls-actions">
                            <div className="kanban-search-box">
                                <FiSearch className="search-icon" />
                                <input
                                    type="text"
                                    placeholder="Buscar psicólogo por nombre o correo..."
                                    value={busquedaPsi}
                                    onChange={(e) => setBusquedaPsi(e.target.value)}
                                />
                            </div>
                            <select
                                className="team-sort-select"
                                value={ordenPsi}
                                onChange={(e) => setOrdenPsi(e.target.value)}
                            >
                                <option value="carga">Ordenar: Mayor carga activa</option>
                                <option value="finalizadas">Ordenar: Más finalizadas</option>
                                <option value="tasa">Ordenar: Mayor % de cierre</option>
                                <option value="nombre">Ordenar: Nombre (A-Z)</option>
                            </select>
                        </div>
                    </section>

                    {psicologosFiltrados.length === 0 ? (
                        <div className="recent-candidates-card" style={{ textAlign: 'center', padding: '40px 24px' }}>
                            <p className="module-empty-msg" style={{ margin: 0 }}>
                                {listaPsicologos.length === 0
                                    ? 'Aún no hay usuarios con rol PSICOLOGO registrados. Puedes crearlos desde Gestión de Equipo en el menú lateral.'
                                    : 'No se encontraron psicólogos con ese criterio de búsqueda.'}
                            </p>
                        </div>
                    ) : (
                        <section className="psychologist-cards-grid">
                            {psicologosFiltrados.map(psi => {
                                const cargaActiva = (psi.pendientes || 0) + (psi.enEvaluacion || 0);
                                const estadoCarga = obtenerEstadoCarga(cargaActiva);
                                const totalDictamenes =
                                    (psi.aptos || 0) + (psi.aptosConObservaciones || 0) + (psi.noAptos || 0);
                                const tasaAprobacion = totalDictamenes > 0
                                    ? Math.round((((psi.aptos || 0) + (psi.aptosConObservaciones || 0)) / totalDictamenes) * 100)
                                    : null;

                                const pctApto = totalDictamenes > 0 ? ((psi.aptos || 0) / totalDictamenes) * 100 : 0;
                                const pctObs = totalDictamenes > 0 ? ((psi.aptosConObservaciones || 0) / totalDictamenes) * 100 : 0;
                                const pctNoApto = totalDictamenes > 0 ? ((psi.noAptos || 0) / totalDictamenes) * 100 : 0;

                                return (
                                    <article key={psi.psicologoId} className="psi-scorecard">
                                        <div className="psi-card-header">
                                            <div className="psi-identity">
                                                <div className="psi-avatar-xl">{obtenerIniciales(psi.nombre)}</div>
                                                <div>
                                                    <h4>{psi.nombre}</h4>
                                                    <span>{psi.correo}</span>
                                                </div>
                                            </div>
                                            <span className={`workload-pill ${estadoCarga.clase}`}>
                                                <span className="workload-dot"></span>
                                                {estadoCarga.label}
                                            </span>
                                        </div>

                                        <div className="psi-card-metrics-body">
                                            <AnilloProgreso porcentaje={psi.tasaFinalizacion} />

                                            <div className="psi-stat-quad">
                                                <div className="psi-mini-tile">
                                                    <span className="psi-tile-label">Asignadas</span>
                                                    <strong className="psi-tile-value">{psi.totalAsignadas}</strong>
                                                </div>
                                                <div className="psi-mini-tile">
                                                    <span className="psi-tile-label">Pendientes</span>
                                                    <strong className="psi-tile-value amber">{psi.pendientes}</strong>
                                                </div>
                                                <div className="psi-mini-tile">
                                                    <span className="psi-tile-label">En Evaluación</span>
                                                    <strong className="psi-tile-value purple">{psi.enEvaluacion}</strong>
                                                </div>
                                                <div className="psi-mini-tile">
                                                    <span className="psi-tile-label">Finalizadas</span>
                                                    <strong className="psi-tile-value green">{psi.finalizadas}</strong>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="psi-verdicts-section">
                                            <div className="psi-verdicts-top">
                                                <span>Distribución de Dictámenes</span>
                                                <strong>{totalDictamenes} emitidos</strong>
                                            </div>

                                            <div className="verdict-stacked-bar">
                                                {totalDictamenes > 0 ? (
                                                    <>
                                                        {pctApto > 0 && <div className="vbar-seg apto" style={{ width: `${pctApto}%` }} />}
                                                        {pctObs > 0 && <div className="vbar-seg obs" style={{ width: `${pctObs}%` }} />}
                                                        {pctNoApto > 0 && <div className="vbar-seg no-apto" style={{ width: `${pctNoApto}%` }} />}
                                                    </>
                                                ) : (
                                                    <div className="vbar-empty" />
                                                )}
                                            </div>

                                            <div className="verdict-legend-row">
                                                <span className="vlegend-item">
                                                    <i className="vdot apto"></i> Aptos: <strong>{psi.aptos}</strong>
                                                </span>
                                                <span className="vlegend-item">
                                                    <i className="vdot obs"></i> Con Obs.: <strong>{psi.aptosConObservaciones}</strong>
                                                </span>
                                                <span className="vlegend-item">
                                                    <i className="vdot no-apto"></i> No Aptos: <strong>{psi.noAptos}</strong>
                                                </span>
                                            </div>
                                        </div>

                                        <div className="psi-card-footer">
                                            <div className="psi-footer-metric">
                                                <span>Tasa de Aprobación</span>
                                                <strong>{tasaAprobacion !== null ? `${tasaAprobacion}%` : 'Sin datos'}</strong>
                                            </div>
                                            <div className="psi-footer-divider" />
                                            <div className="psi-footer-metric">
                                                <span>Tiempo Prom. de Cierre</span>
                                                <strong>
                                                    <FiClock />{' '}
                                                    {psi.promedioDiasResolucion !== null && psi.promedioDiasResolucion !== undefined
                                                        ? `${psi.promedioDiasResolucion} días`
                                                        : 'Sin cierres aún'}
                                                </strong>
                                            </div>
                                        </div>
                                    </article>
                                );
                            })}
                        </section>
                    )}

                    {listaPsicologos.length > 0 && (
                        <section className="recent-candidates-card">
                            <div className="recent-header">
                                <h3><FiBarChart2 /> Comparativa de Carga Laboral</h3>
                                <p>Volumen total de casos asignados (activos vs. cerrados) por psicólogo.</p>
                            </div>
                            <div className="workload-comparison-list">
                                {listaPsicologos.map(psi => {
                                    const activas = (psi.pendientes || 0) + (psi.enEvaluacion || 0);
                                    const pctActivas = Math.round((activas / maxCargaEquipo) * 100);
                                    const pctCerradas = Math.round(((psi.finalizadas || 0) / maxCargaEquipo) * 100);

                                    return (
                                        <div key={psi.psicologoId} className="workload-comp-row">
                                            <div className="workload-comp-name">
                                                <div className="mini-avatar">{obtenerIniciales(psi.nombre)}</div>
                                                <span>{psi.nombre}</span>
                                            </div>
                                            <div className="workload-comp-track">
                                                <div
                                                    className="workload-bar-active"
                                                    style={{ width: `${pctActivas}%` }}
                                                    title={`${activas} activas`}
                                                />
                                                <div
                                                    className="workload-bar-closed"
                                                    style={{ width: `${pctCerradas}%` }}
                                                    title={`${psi.finalizadas} finalizadas`}
                                                />
                                            </div>
                                            <div className="workload-comp-totals">
                                                <span className="comp-tag-active">{activas} activas</span>
                                                <span className="comp-tag-closed">{psi.finalizadas} cerradas</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    )}
                </>
            )}
        </main>
    );
};

export default MetricasPsicologo;