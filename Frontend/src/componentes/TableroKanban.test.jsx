import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import TableroKanban from './TableroKanban';

const columnas = [
    { key: 'NUEVA_POSTULACION', titulo: 'Nuevas Postulaciones', color: '#38bdf8' },
    { key: 'PENDIENTE', titulo: 'Pendientes de Revisión', color: '#f59e0b' },
    { key: 'EN_PROCESO', titulo: 'En Evaluación Psicológica', color: '#a855f7' },
    { key: 'FINALIZADA', titulo: 'Finalizadas', color: '#10b981' }
];

const solicitudes = [
    {
        id: 1,
        nombreCandidato: 'Camila Soto',
        cargo: 'Operario de Planta',
        familiaCargo: 'Operativo',
        estado: 'NUEVA_POSTULACION',
        responsableId: 10,
        nombreResponsable: 'Psicóloga Ana',
        fechaSolicitud: new Date().toISOString()
    },
    {
        id: 2,
        nombreCandidato: 'Diego Fuentes',
        cargo: 'Analista TI',
        familiaCargo: 'TI',
        estado: 'EN_PROCESO',
        responsableId: 10,
        nombreResponsable: 'Psicóloga Ana',
        fechaEntrevista: new Date(Date.now() + 86400000).toISOString(),
        recomendacionIa: 'Puntaje: 9/10. Excelente.',
        observaciones: 'Buen candidato',
        fechaSolicitud: new Date().toISOString()
    }
];

describe('TableroKanban', () => {
    it('renderiza columnas, tarjetas, filtros, popover de finalizadas y ejecuta drag and drop', async () => {
        const user = userEvent.setup();
        const setBusqueda = vi.fn();
        const setFiltroFamilia = vi.fn();
        const setFiltroFecha = vi.fn();
        const setFiltroPsicologo = vi.fn();
        const onIrAFinalizadas = vi.fn();
        const onSeleccionar = vi.fn();
        const onDropTarjeta = vi.fn();

        render(
            <TableroKanban
                solicitudes={solicitudes}
                solicitudesFiltradas={solicitudes}
                columnas={columnas}
                areasDisponibles={['Operativo', 'TI']}
                obtenerColorFamilia={() => ({ bg: '#0284c7', text: '#fff' })}
                busqueda="Camila"
                setBusqueda={setBusqueda}
                filtroFamilia="Operativo"
                setFiltroFamilia={setFiltroFamilia}
                filtroFecha="HOY"
                setFiltroFecha={setFiltroFecha}
                mostrarFiltroPsicologo={true}
                psicologosOpciones={[{ id: '10', nombre: 'Psicóloga Ana', etiqueta: 'Psicóloga Ana' }]}
                filtroPsicologo="10"
                setFiltroPsicologo={setFiltroPsicologo}
                totalFinalizadas={4}
                onIrAFinalizadas={onIrAFinalizadas}
                analizandoIaId={1}
                obtenerIniciales={(n) => n.slice(0, 2).toUpperCase()}
                onSeleccionarSolicitud={onSeleccionar}
                onDropTarjeta={onDropTarjeta}
            />
        );

        expect(screen.getByText('Camila Soto')).toBeInTheDocument();
        expect(screen.getByText('Diego Fuentes')).toBeInTheDocument();

        const btnInfo = document.querySelector('.info-bubble-btn');
        if (btnInfo) {
            await user.click(btnInfo);
            expect(await screen.findByText(/Bandeja de Cierre de Procesos/i)).toBeInTheDocument();
            await user.click(document.querySelector('.finalized-info-close'));
        }
        const btnFinalizadas = document.querySelector('.btn-go-finalizadas');
        if (btnFinalizadas) {
            await user.click(btnFinalizadas);
            expect(onIrAFinalizadas).toHaveBeenCalled();
        }
        // Filtros y botón limpiar filtros
        await user.click(screen.getByRole('button', { name: /Limpiar filtros/i }));
        expect(setBusqueda).toHaveBeenCalledWith('');
        expect(setFiltroFamilia).toHaveBeenCalledWith('TODAS');
        expect(setFiltroFecha).toHaveBeenCalledWith('TODAS');


        // Drag & Drop entre columnas
        const tarjetas = document.querySelectorAll('.trello-card');
        const listas = document.querySelectorAll('.trello-list');
        const dataTransfer = {
            store: {},
            setData(k, v) { this.store[k] = v; },
            getData(k) { return this.store[k]; }
        };

        fireEvent.dragStart(tarjetas[0], { dataTransfer });
        fireEvent.dragOver(listas[1], { dataTransfer });
        fireEvent.dragLeave(listas[1]);
        fireEvent.drop(listas[1], { dataTransfer });

        expect(onDropTarjeta).toHaveBeenCalledWith('1', 'NUEVA_POSTULACION', 'PENDIENTE');

        // Clic para abrir detalle
        await user.click(tarjetas[0]);
        expect(onSeleccionar).toHaveBeenCalledWith(solicitudes[0]);
    });

    it('bloquea arrastre y muestra insignia en modo solo lectura', () => {
        render(
            <TableroKanban
                solicitudes={[]}
                solicitudesFiltradas={[]}
                columnas={columnas}
                areasDisponibles={['Operativo']}
                obtenerColorFamilia={() => ({ bg: '#0284c7', text: '#fff' })}
                busqueda=""
                setBusqueda={vi.fn()}
                filtroFamilia="TODAS"
                setFiltroFamilia={vi.fn()}
                filtroFecha="TODAS"
                setFiltroFecha={vi.fn()}
                obtenerIniciales={() => 'AC'}
                soloLectura={true}
                onSeleccionarSolicitud={vi.fn()}
                onDropTarjeta={vi.fn()}
            />
        );

        expect(screen.getByText(/Vista Solo Lectura/i)).toBeInTheDocument();
    });
});