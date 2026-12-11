import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import MetricasPsicologo, { calcularEstadoPlazo } from './MetricasPsicologo';

const columnas = [
    { key: 'NUEVA_POSTULACION', titulo: 'Nuevas Postulaciones', color: '#38bdf8' },
    { key: 'PENDIENTE', titulo: 'Pendientes de Revisión', color: '#f59e0b' },
    { key: 'EN_PROCESO', titulo: 'En Evaluación Psicológica', color: '#a855f7' },
    { key: 'FINALIZADA', titulo: 'Finalizadas', color: '#10b981' }
];

const ahora = new Date();
const hace5DiasYMedio = new Date(ahora.getTime() - 5.5 * 86400000).toISOString();
const hace2DiasYMedia = new Date(ahora.getTime() - 2.6 * 86400000).toISOString();
const hace4Horas = new Date(ahora.getTime() - 4 * 3600000).toISOString();

const solicitudesMock = [
    {
        id: 101,
        nombreCandidato: 'Andrés Morales',
        cargo: 'Jefe de Turno',
        familiaCargo: 'Jefatura',
        estado: 'PENDIENTE',
        nombreResponsable: 'Psicóloga Ana',
        fechaSolicitud: hace5DiasYMedio,
        recomendacionIa: 'Puntaje: 8/10. Buen perfil.'
    },
    {
        id: 102,
        nombreCandidato: 'Beatriz Vidal',
        cargo: 'Analista Contable',
        familiaCargo: 'Administrativo',
        estado: 'PENDIENTE',
        nombreResponsable: 'Psicóloga Ana',
        fechaSolicitud: hace2DiasYMedia
    },
    {
        id: 103,
        nombreCandidato: 'César Pino',
        cargo: 'Operario de Planta',
        familiaCargo: 'Operativo',
        estado: 'NUEVA_POSTULACION',
        nombreResponsable: null,
        fechaSolicitud: hace4Horas
    },
    {
        id: 104,
        nombreCandidato: 'Diana Rojas',
        cargo: 'Desarrollador Java',
        familiaCargo: 'TI',
        estado: 'FINALIZADA',
        resultadoEvaluacion: 'Apto',
        nombreResponsable: 'Psicóloga Ana',
        fechaSolicitud: hace5DiasYMedio
    }
];

describe('MetricasPsicologo y Panel de Plazos', () => {
    it('calcula correctamente los estados de plazo ATRASADA, POR_VENCER, EN_PLAZO y FINALIZADA', () => {
        expect(calcularEstadoPlazo(solicitudesMock[0], ahora).nivel).toBe('ATRASADA');
        expect(calcularEstadoPlazo(solicitudesMock[1], ahora).nivel).toBe('POR_VENCER');
        expect(calcularEstadoPlazo(solicitudesMock[2], ahora).nivel).toBe('EN_PLAZO');
        expect(calcularEstadoPlazo(solicitudesMock[3], ahora).nivel).toBe('FINALIZADA');
    });

    it('muestra resumen de SLA en Panorama General y navega al Panel de Plazos y Atrasados', async () => {
        const user = userEvent.setup();
        const onSeleccionar = vi.fn();

        render(
            <MetricasPsicologo
                esAdmin={true}
                metricasEquipo={{
                    totalPsicologos: 1,
                    totalAsignadasPsicologos: 3,
                    sinAsignar: 1,
                    promedioDiasEquipo: 4,
                    psicologos: [
                        {
                            psicologoId: 10,
                            nombre: 'Psicóloga Ana',
                            correo: 'ana@aquachile.cl',
                            totalAsignadas: 3,
                            pendientes: 2,
                            enEvaluacion: 0,
                            finalizadas: 1,
                            tasaFinalizacion: 33,
                            aptos: 1,
                            aptosConObservaciones: 0,
                            noAptos: 0,
                            promedioDiasResolucion: 4
                        }
                    ]
                }}
                solicitudes={solicitudesMock}
                solicitudesFiltradas={solicitudesMock}
                columnas={columnas}
                areasDisponibles={['Jefatura', 'Administrativo', 'Operativo', 'TI']}
                obtenerColorFamilia={() => ({ bg: '#0284c7', text: '#fff' })}
                obtenerIniciales={(n) => n.slice(0, 2).toUpperCase()}
                onIrAlTablero={vi.fn()}
                onIrABandeja={vi.fn()}
                onSeleccionarSolicitud={onSeleccionar}
            />
        );

        expect(screen.getByText(/Control de Plazos y SLA Activo/i)).toBeInTheDocument();
        expect(screen.getByText(/1 atrasadas/i)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /Plazos y Atrasados/i }));

        expect(
            screen.getByRole('heading', { name: /Control de Plazos y Postulaciones Atrasadas/i })
        ).toBeInTheDocument();
        expect(screen.getByText('Andrés Morales')).toBeInTheDocument();
        expect(screen.getByText(/Atrasada \(3 días\)/i)).toBeInTheDocument();

        const selectPlazo = screen.getByLabelText(/Filtrar por estado de plazo/i);
        await user.selectOptions(selectPlazo, 'ATRASADA');
        expect(screen.getByText('Andrés Morales')).toBeInTheDocument();
        expect(screen.queryByText('César Pino')).not.toBeInTheDocument();

        await user.click(screen.getAllByRole('button', { name: /Ver Ficha/i })[0]);
        expect(onSeleccionar).toHaveBeenCalledWith(solicitudesMock[0]);
    });

    it('permite visualizar la subvista Rendimiento del Equipo para roles con supervisión', async () => {
        const user = userEvent.setup();

        render(
            <MetricasPsicologo
                esAdmin={true}
                metricasEquipo={{
                    totalPsicologos: 1,
                    totalAsignadasPsicologos: 3,
                    sinAsignar: 0,
                    promedioDiasEquipo: 3,
                    psicologos: [
                        {
                            psicologoId: 10,
                            nombre: 'Psicóloga Ana',
                            correo: 'ana@aquachile.cl',
                            totalAsignadas: 3,
                            pendientes: 1,
                            enEvaluacion: 1,
                            finalizadas: 1,
                            tasaFinalizacion: 33,
                            aptos: 1,
                            aptosConObservaciones: 0,
                            noAptos: 0,
                            promedioDiasResolucion: 3
                        }
                    ]
                }}
                solicitudes={solicitudesMock}
                solicitudesFiltradas={solicitudesMock}
                columnas={columnas}
                areasDisponibles={['Operativo']}
                obtenerColorFamilia={() => ({ bg: '#0284c7', text: '#fff' })}
                obtenerIniciales={() => 'PA'}
                onIrAlTablero={vi.fn()}
                onSeleccionarSolicitud={vi.fn()}
            />
        );

        await user.click(screen.getByRole('button', { name: /Rendimiento del Equipo/i }));
        expect(screen.getByRole('heading', { name: /Rendimiento del Equipo de Psicólogos/i })).toBeInTheDocument();
        expect(screen.getAllByText('Psicóloga Ana').length).toBeGreaterThanOrEqual(1);
    });
});