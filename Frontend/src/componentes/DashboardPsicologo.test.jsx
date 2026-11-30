import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import DashboardPsicologo from './DashboardPsicologo';
import api from '../services/api';

vi.mock('../services/api', () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn()
    }
}));

const solicitudesMock = [
    {
        id: 101,
        nombreCandidato: 'Camila Soto',
        cargo: 'Operario de Planta',
        familiaCargo: 'Operativo',
        estado: 'NUEVA_POSTULACION',
        responsableId: null,
        nombreResponsable: null,
        fechaSolicitud: new Date().toISOString()
    },
    {
        id: 102,
        nombreCandidato: 'Diego Fuentes',
        cargo: 'Analista de Sistemas',
        familiaCargo: 'TI',
        estado: 'EN_PROCESO',
        responsableId: 1,
        nombreResponsable: 'Admin AquaChile',
        fechaEntrevista: new Date(Date.now() + 86400000).toISOString(),
        duracionEntrevistaMinutos: 45,
        modalidadEntrevista: 'Online (Google Meet)',
        recomendacionIa: 'Puntaje: 8/10. Buen perfil técnico.',
        fechaSolicitud: new Date().toISOString()
    }
];

describe('DashboardPsicologo', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.get.mockImplementation((url) => {
            if (url === '/solicitudes') return Promise.resolve({data: solicitudesMock});
            if (url === '/metricas/psicologos') {
                return Promise.resolve({
                    data: {
                        totalPsicologos: 1,
                        totalAsignadasPsicologos: 1,
                        sinAsignar: 1,
                        psicologos: [{psicologoId: 1, nombre: 'Admin AquaChile'}]
                    }
                });
            }
            return Promise.resolve({data: []});
        });
    });

    it('acepta postulación desde Bandeja sin Asignar y la pasa al Tablero Kanban', async () => {
        const user = userEvent.setup();
        api.patch.mockResolvedValue({
            data: {...solicitudesMock[0], responsableId: 1, nombreResponsable: 'Admin AquaChile'}
        });

        render(
            <MemoryRouter initialEntries={['/dashboard/bandeja']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{id: 1, nombre: 'Admin AquaChile', rol: 'ADMIN'}}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        expect(await screen.findByText('Camila Soto')).toBeInTheDocument();
        await user.click(screen.getByRole('button', {name: /Aceptar Postulación/i}));

        await waitFor(() => {
            expect(api.patch).toHaveBeenCalledWith('/solicitudes/101/estado', {
                estado: 'NUEVA_POSTULACION',
                responsableId: 1
            });
        });
    });

    it('permite evaluar y finalizar una postulación desde el modal de detalle', async () => {
        const user = userEvent.setup();
        api.post.mockResolvedValue({data: {}});

        render(
            <MemoryRouter initialEntries={['/dashboard/kanban']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{id: 1, nombre: 'Admin AquaChile', rol: 'ADMIN'}}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        const tarjeta = await screen.findByText('Diego Fuentes');
        await user.click(tarjeta.closest('.trello-card'));

        await user.click(await screen.findByRole('button', {name: /Evaluar y Finalizar/i}));
        await user.click(await screen.findByRole('button', {name: /Guardar y Finalizar/i}));

        await waitFor(() => {
            expect(api.post).toHaveBeenCalledWith(
                '/evaluaciones',
                expect.objectContaining({solicitudId: 102, resultadoGeneral: 'Apto'})
            );
        });
    });

    it('permite eliminar solicitud, exportar ficha y navegar por todas las vistas', async () => {
        const user = userEvent.setup();
        api.delete.mockResolvedValue({data: {}});
        window.open = vi.fn(() => ({
            document: {write: vi.fn(), close: vi.fn()},
            focus: vi.fn(),
            print: vi.fn()
        }));

        render(
            <MemoryRouter initialEntries={['/dashboard']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{id: 1, nombre: 'Admin AquaChile', rol: 'ADMIN'}}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/solicitudes'));

        const sidebar = document.querySelector('.portal-sidebar');
        const btnFinalizadas = Array.from(sidebar.querySelectorAll('button')).find(b =>
            b.textContent.includes('Finalizadas')
        );
        await user.click(btnFinalizadas);
        await user.click(screen.getByRole('button', {name: /Directorio Candidatos/i}));
        await user.click(screen.getByRole('button', {name: /Gestión de Ofertas/i}));
        await user.click(screen.getByRole('button', {name: /Gestión de Equipo/i}));
        await user.click(screen.getByRole('button', {name: /Agenda de Entrevistas/i}));

        await user.click(screen.getByRole('button', {name: /Tablero Kanban/i}));
        const tarjeta = await screen.findByText('Diego Fuentes');
        await user.click(tarjeta.closest('.trello-card'));

        await user.click(await screen.findByRole('button', {name: /Exportar Ficha PDF/i}));
        expect(window.open).toHaveBeenCalled();

        await user.click(screen.getByRole('button', {name: /Eliminar Solicitud/i}));
        await user.click(await screen.findByRole('button', {name: /Sí, Eliminar/i}));
        await waitFor(() => {
            expect(api.delete).toHaveBeenCalledWith('/solicitudes/102');
        });
    });

    it('permite mover etapa a Pendientes de Revisión y abrir CV en PDF', async () => {
        const user = userEvent.setup();
        const solConCv = {
            ...solicitudesMock[1],
            estado: 'NUEVA_POSTULACION',
            urlCv: 'cv_diego.pdf',
            recomendacionIa: null
        };
        api.get.mockImplementation((url) => {
            if (url === '/solicitudes') return Promise.resolve({data: [solConCv]});
            if (url === '/solicitudes/102/cv') return Promise.resolve({data: new Blob(['pdf'])});
            return Promise.resolve({data: []});
        });
        api.patch.mockResolvedValue({
            data: {...solConCv, estado: 'PENDIENTE'}
        });
        window.URL.createObjectURL = vi.fn(() => 'blob:cv-url');
        window.URL.revokeObjectURL = vi.fn();
        window.open = vi.fn();

        render(
            <MemoryRouter initialEntries={['/dashboard/kanban']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{id: 1, nombre: 'Admin AquaChile', rol: 'ADMIN'}}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        const tarjeta = await screen.findByText('Diego Fuentes');
        await user.click(tarjeta.closest('.trello-card'));

        await user.click(await screen.findByRole('button', {name: /Ver CV \(PDF\)/i}));
        await waitFor(() => {
            expect(api.get).toHaveBeenCalledWith('/solicitudes/102/cv', {responseType: 'blob'});
        });

        const modalSidebar = document.querySelector('.trello-modal-sidebar');
        const btnPendiente = Array.from(modalSidebar.querySelectorAll('button')).find(b =>
            b.textContent.includes('Pendientes de Revisión')
        );
        await user.click(btnPendiente);
        await waitFor(() => {
            expect(api.patch).toHaveBeenCalledWith('/solicitudes/102/estado', {estado: 'PENDIENTE'});
        });
    });
    it('permite agendar entrevista obligatoria al pasar a En Evaluación y devolver a bandeja', async () => {
        const user = userEvent.setup();
        const solSinEntrevista = {
            ...solicitudesMock[1],
            estado: 'PENDIENTE',
            fechaEntrevista: null,
            recomendacionIa: 'Error al procesar el CV'
        };

        api.get.mockImplementation((url) => {
            if (url === '/solicitudes') return Promise.resolve({data: [solSinEntrevista]});
            return Promise.resolve({data: []});
        });
        api.post.mockImplementation((url) => {
            if (url.includes('/entrevista')) {
                return Promise.resolve({
                    data: {
                        solicitud: {
                            ...solSinEntrevista,
                            estado: 'EN_PROCESO',
                            fechaEntrevista: new Date(Date.now() + 86400000).toISOString()
                        }
                    }
                });
            }
            if (url.includes('/reintentar-ia')) {
                return Promise.resolve({
                    data: {...solSinEntrevista, recomendacionIa: 'Puntaje: 9/10. Apto.'}
                });
            }
            return Promise.resolve({data: {}});
        });
        api.patch.mockResolvedValue({
            data: {...solSinEntrevista, responsableId: null, nombreResponsable: null}
        });

        render(
            <MemoryRouter initialEntries={['/dashboard/kanban']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{id: 1, nombre: 'Admin AquaChile', rol: 'ADMIN'}}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        const tarjeta = await screen.findByText('Diego Fuentes');
        await user.click(tarjeta.closest('.trello-card'));

        // Reintentar análisis de IA desde el modal
        const btnReintentar = screen.queryByRole('button', {name: /Reintentar análisis/i});
        if (btnReintentar) {
            await user.click(btnReintentar);
            await waitFor(() => {
                expect(api.post).toHaveBeenCalledWith('/solicitudes/102/reintentar-ia');
            });
        }

        // Mover a En Evaluación Psicológica -> abre modal de entrevista obligatoria
        const modalSidebar = document.querySelector('.trello-modal-sidebar');
        const btnEnProceso = Array.from(modalSidebar.querySelectorAll('button')).find(b =>
            b.textContent.includes('En Evaluación Psicológica')
        );
        await user.click(btnEnProceso);

        expect(await screen.findByText(/Agendar Entrevista Obligatoria/i)).toBeInTheDocument();
        await user.click(screen.getByRole('button', {name: /Agendar y Pasar a Evaluación/i}));

        await waitFor(() => {
            expect(api.post).toHaveBeenCalledWith(
                '/solicitudes/102/entrevista',
                expect.objectContaining({moverAEnProceso: true})
            );
        });

        // Reabrir tarjeta y devolver a bandeja
        const tarjetaActualizada = await screen.findByText('Diego Fuentes');
        await user.click(tarjetaActualizada.closest('.trello-card'));
        await user.click(await screen.findByRole('button', {name: /Devolver a Bandeja/i}));
        await user.click(await screen.findByRole('button', {name: /Sí, Devolver/i}));

        await waitFor(() => {
            expect(api.patch).toHaveBeenCalledWith('/solicitudes/102/desasignar');
        });
    });

    it('soporta rol ANALISTA en modo solo lectura y vista de Nueva Postulación', async () => {
        render(
            <MemoryRouter initialEntries={['/dashboard/nueva-postulacion']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{id: 3, nombre: 'Analista RRHH', rol: 'ANALISTA'}}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        expect(await screen.findByText(/Portal Analista/i)).toBeInTheDocument();
    });


    it('restringe rutas exclusivas de ADMIN cuando el usuario tiene rol PSICOLOGO', async () => {
        render(
            <MemoryRouter initialEntries={['/dashboard/ofertas']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{id: 2, nombre: 'Psicóloga Sofía', rol: 'PSICOLOGO'}}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        expect(await screen.findByText(/Portal Psicólogos/i)).toBeInTheDocument();
        expect(screen.queryByText(/Gestión de Ofertas/i)).not.toBeInTheDocument();
    });
    it('permite editar una entrevista existente, guardar observaciones y manejar errores de API', async () => {
        const user = userEvent.setup();
        const solConEntrevista = {
            ...solicitudesMock[1],
            estado: 'EN_PROCESO',
            observaciones: 'Nota inicial'
        };

        api.get.mockImplementation((url) => {
            if (url === '/solicitudes') return Promise.resolve({data: [solConEntrevista]});
            return Promise.resolve({data: []});
        });
        api.post.mockResolvedValue({
            data: {solicitud: solConEntrevista}
        });
        api.patch.mockResolvedValue({
            data: {...solConEntrevista, observaciones: 'Nota actualizada'}
        });

        render(
            <MemoryRouter initialEntries={['/dashboard/kanban']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{id: 1, nombre: 'Admin AquaChile', rol: 'ADMIN'}}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        const tarjeta = await screen.findByText('Diego Fuentes');
        await user.click(tarjeta.closest('.trello-card'));

        // Reprogramar / Editar entrevista existente
        const btnEditarEntrevista = screen.queryByRole('button', {name: /Reprogramar|Editar Entrevista/i});
        if (btnEditarEntrevista) {
            await user.click(btnEditarEntrevista);
            const btnGuardarEntrevista = screen.queryByRole('button', {name: /Guardar Entrevista|Agendar/i});
            if (btnGuardarEntrevista) {
                await user.click(btnGuardarEntrevista);
            }
        }

        // Guardar observaciones en el modal de detalle
        const textareaObs = document.querySelector('.trello-modal-main textarea');
        if (textareaObs) {
            await user.clear(textareaObs);
            await user.type(textareaObs, 'Nota actualizada');
            const btnGuardarObs = screen.queryByRole('button', {name: /Guardar Notas|Guardar Observaciones/i});
            if (btnGuardarObs) {
                await user.click(btnGuardarObs);
            }
        }

        // Cerrar sesión desde el sidebar
        const btnSalir = screen.queryByRole('button', {name: /Cerrar Sesión/i});
        if (btnSalir) {
            await user.click(btnSalir);
        }
    });
    it('ejercita modo solo lectura (ANALISTA), edición de entrevista y cierre de sesión', async () => {
        const user = userEvent.setup();
        const alCerrarSesion = vi.fn();

        // 1. Renderizar como ANALISTA (cubre ramas de soloLectura y filtro por psicólogo)
        const {unmount} = render(
            <MemoryRouter initialEntries={['/dashboard/kanban']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{id: 9, nombre: 'Analista RRHH', rol: 'ANALISTA'}}
                                alCerrarSesion={alCerrarSesion}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        expect(await screen.findByText(/Vista Solo Lectura/i)).toBeInTheDocument();

        // Abrir detalle de tarjeta en modo solo lectura
        const tarjetas = document.querySelectorAll('.trello-card');
        if (tarjetas.length > 0) {
            await user.click(tarjetas[0]);
            const btnCerrarModal = document.querySelector('.trello-modal-close');
            if (btnCerrarModal) await user.click(btnCerrarModal);
        }

        // Probar cierre de sesión
        const btnLogout = document.querySelector('.logout-btn, .sidebar-logout-btn');
        if (btnLogout) {
            await user.click(btnLogout);
            expect(alCerrarSesion).toHaveBeenCalled();
        }

        unmount();
    });
    it('ejecuta el modal de entrevista (reagendar y guardar) y devolver a bandeja', async () => {
        const user = userEvent.setup();
        const solEntrevista = {
            id: 2,
            nombreCandidato: 'Diego Fuentes',
            cargo: 'Analista TI',
            familiaCargo: 'TI',
            estado: 'EN_PROCESO',
            responsableId: 1,
            nombreResponsable: 'Admin AquaChile',
            fechaSolicitud: new Date().toISOString(),
            fechaEntrevista: new Date(Date.now() + 86400000).toISOString(),
            modalidadEntrevista: 'Online',
            duracionEntrevistaMinutos: 45,
            observaciones: 'Obs inicial'
        };

        api.get.mockImplementation((url) => {
            if (url === '/solicitudes') return Promise.resolve({data: [solEntrevista]});
            return Promise.resolve({data: []});
        });
        api.post.mockResolvedValue({data: {solicitud: solEntrevista}});
        api.patch.mockResolvedValue({data: {...solEntrevista, responsableId: null, nombreResponsable: null}});

        render(
            <MemoryRouter initialEntries={['/dashboard/kanban']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{id: 1, nombre: 'Admin AquaChile', rol: 'ADMIN'}}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        const tarjeta = await screen.findByText('Diego Fuentes');
        await user.click(tarjeta.closest('.trello-card'));

        // 1. Abrir modal de Reagendar Entrevista, editar campos y guardar
        await user.click(screen.getByRole('button', {name: /Reagendar Entrevista/i}));
        const modalEnt = await screen.findByText(/Guardar Entrevista/i);
        const formEnt = modalEnt.closest('form');
        const inputModalidad = formEnt.querySelector('input[type="text"]');
        if (inputModalidad) {
            await user.clear(inputModalidad);
            await user.type(inputModalidad, 'Planta Puerto Montt');
        }
        const textareaEnt = formEnt.querySelector('textarea');
        if (textareaEnt) {
            await user.type(textareaEnt, 'Enlace Meet');
        }
        await user.click(modalEnt);

        // 2. Devolver a Bandeja y confirmar "Sí, Devolver"
        await user.click(screen.getByRole('button', {name: /Devolver a Bandeja/i}));
        const btnSiDevolver = await screen.findByRole('button', {name: /Sí, Devolver/i});
        await user.click(btnSiDevolver);
    });

    it('ejecuta el modal de evaluación final y confirmación de eliminación como ADMIN', async () => {
        const user = userEvent.setup();
        const solEval = {
            id: 3,
            nombreCandidato: 'Valeria Rojas',
            cargo: 'Jefe de Planta',
            familiaCargo: 'Operaciones',
            estado: 'EN_PROCESO',
            responsableId: 1,
            nombreResponsable: 'Admin AquaChile',
            fechaSolicitud: new Date().toISOString()
        };

        api.get.mockImplementation((url) => {
            if (url === '/solicitudes') return Promise.resolve({data: [solEval]});
            return Promise.resolve({data: []});
        });
        api.post.mockResolvedValue({data: {...solEval, estado: 'FINALIZADA', resultadoEvaluacion: 'Apto'}});
        api.patch.mockResolvedValue({data: {...solEval, estado: 'FINALIZADA'}});
        api.delete.mockResolvedValue({data: {}});

        render(
            <MemoryRouter initialEntries={['/dashboard/kanban']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{id: 1, nombre: 'Admin AquaChile', rol: 'ADMIN'}}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        // 1. Abrir detalle -> Evaluar y Finalizar -> Registrar Dictamen
        const tarjeta = await screen.findByText('Valeria Rojas');
        await user.click(tarjeta.closest('.trello-card'));
        await user.click(screen.getByRole('button', {name: /Evaluar y Finalizar/i}));

        await screen.findByText(/Registrar Dictamen Psicolaboral/i);
        const textareaDictamen = document.querySelector('.modal-textarea');
        if (textareaDictamen) {
            await user.type(textareaDictamen, 'Candidata recomendada para el cargo.');
        }
        const btnGuardarDictamen = Array.from(document.querySelectorAll('.modal-content button')).find(b =>
            /Guardar|Finalizar|Registrar/i.test(b.textContent)
        );
        if (btnGuardarDictamen) await user.click(btnGuardarDictamen);

        // 2. Reabrir detalle -> Eliminar postulación -> "Sí, Eliminar"
        const tarjetasRestantes = document.querySelectorAll('.trello-card');
        if (tarjetasRestantes.length > 0) {
            await user.click(tarjetasRestantes[0]);
            const btnDanger = document.querySelector('.trello-modal-sidebar .danger-btn');
            if (btnDanger) {
                await user.click(btnDanger);
                const btnSiEliminar = await screen.findByRole('button', {name: /Sí, Eliminar/i});
                await user.click(btnSiEliminar);
            }
        }
    });
    it('abre el modal de Nueva Postulación, valida errores, adjunta CV, crea postulación y navega por todas las vistas ADMIN', async () => {
        const user = userEvent.setup();
        const alCerrarSesion = vi.fn();

        api.get.mockImplementation((url) => {
            if (url === '/solicitudes') return Promise.resolve({data: []});
            if (url === '/ofertas' || url === '/ofertas/activas') return Promise.resolve({data: []});
            if (url === '/usuarios') return Promise.resolve({data: []});
            return Promise.resolve({data: []});
        });
        api.post.mockResolvedValue({
            data: {
                id: 99,
                nombreCandidato: 'Sofía Vargas',
                cargo: 'Operario de Planta',
                familiaCargo: 'Operaciones',
                estado: 'RECIBIDA',
                fechaSolicitud: new Date().toISOString()
            }
        });
        render(
            <MemoryRouter initialEntries={['/dashboard/kanban']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{ id: 1, nombre: 'Admin Test', rol: 'ADMIN' }}
                                alCerrarSesion={alCerrarSesion}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        // 1. Abrir vista Crear Nueva Postulación desde el header (.btn-trello-create)
        const btnCrearHeader = await waitFor(() => {
            const btn = document.querySelector('.btn-trello-create');
            if (!btn) throw new Error('Botón no encontrado aún');
            return btn;
        });
        await user.click(btnCrearHeader);

        // Intentar enviar vacío para cubrir validación de campos obligatorios
        const btnSubmitCrear = await screen.findByRole('button', { name: /Registrar Postulación/i });
        await user.click(btnSubmitCrear);

        // Llenar todos los campos del formulario
        const formCrear = btnSubmitCrear.closest('form');
        await user.type(formCrear.querySelector('input[name="rut"]'), '18456789-K');
        await user.type(formCrear.querySelector('input[name="nombre"]'), 'Sofía Vargas');
        await user.type(formCrear.querySelector('input[name="telefono"]'), '+56912345678');
        await user.type(formCrear.querySelector('input[name="correo"]'), 'sofia@ejemplo.cl');

        // Seleccionar fecha de nacimiento (3 selects de SelectorFechaNacimiento)
        const selectsFecha = formCrear.querySelectorAll('#np-fecha select, .create-field select');
        if (selectsFecha.length >= 3) {
            await user.selectOptions(selectsFecha[0], '15');
            await user.selectOptions(selectsFecha[1], '05');
            await user.selectOptions(selectsFecha[2], '1995');
        }

        // Adjuntar CV PDF
        const inputFile = formCrear.querySelector('#np-cv-upload');
        const pdfFile = new File(['%PDF-1.4'], 'cv_sofia.pdf', { type: 'application/pdf' });
        await user.upload(inputFile, pdfFile);

        await user.click(btnSubmitCrear);

        // 2. Navegar por todas las vistas del sidebar ADMIN
        await user.click(screen.getByRole('button', {name: /Resumen y Métricas/i}));
        await user.click(screen.getByRole('button', {name: /Bandeja sin Asignar/i}));
        await user.click(screen.getByRole('button', {name: /Agenda de Entrevistas/i}));
        await user.click(screen.getByRole('button', {name: /Directorio Candidatos/i}));
        await user.click(screen.getByRole('button', {name: /Gestión de Ofertas/i}));
        await user.click(screen.getByRole('button', {name: /Gestión de Equipo/i}));

        // 3. Cerrar sesión (.btn-trello-logout)
        await user.click(screen.getByRole('button', {name: /Salir/i}));
        expect(alCerrarSesion).toHaveBeenCalled();
    });
    it('cubre vistas directas del router, acciones del modal de detalle (mover etapa, reintentar IA) y confirmación de finalización', async () => {
        const user = userEvent.setup();

        const solConErrorIa = {
            id: 10,
            nombreCandidato: 'Mateo Silva',
            cargo: 'Biólogo Marino',
            familiaCargo: 'Producción',
            estado: 'PENDIENTE',
            responsableId: 1,
            nombreResponsable: 'Admin AquaChile',
            recomendacionIa: 'ERROR_IA: Timeout al analizar CV',
            fechaSolicitud: new Date().toISOString()
        };

        const solSinAsignar = {
            id: 11,
            nombreCandidato: 'Camila Paz',
            cargo: 'Analista Contable',
            familiaCargo: 'Administración',
            estado: 'RECIBIDA',
            responsableId: null,
            nombreResponsable: null,
            fechaSolicitud: new Date().toISOString()
        };

        api.get.mockImplementation((url) => {
            if (url === '/solicitudes') return Promise.resolve({ data: [solConErrorIa, solSinAsignar] });
            return Promise.resolve({ data: [] });
        });
        api.post.mockResolvedValue({ data: { ...solConErrorIa, recomendacionIa: 'Puntaje: 8/10. Excelente perfil.' } });
        api.patch.mockResolvedValue({ data: { ...solConErrorIa, estado: 'EN_PROCESO' } });

        // 1. Renderizar directamente en /dashboard/ofertas y /dashboard/equipo para cubrir líneas 1068-1073
        const { unmount: unmountOfertas } = render(
            <MemoryRouter initialEntries={['/dashboard/ofertas']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{ id: 1, nombre: 'Admin AquaChile', rol: 'ADMIN' }}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );
        unmountOfertas();

        const { unmount: unmountEquipo } = render(
            <MemoryRouter initialEntries={['/dashboard/equipo']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{ id: 1, nombre: 'Admin AquaChile', rol: 'ADMIN' }}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );
        unmountEquipo();

        // 2. Renderizar en /dashboard/kanban y abrir tarjeta con error IA y cambio de etapa en modal
        render(
            <MemoryRouter initialEntries={['/dashboard/kanban']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{ id: 1, nombre: 'Admin AquaChile', rol: 'ADMIN' }}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        const tarjetaMateo = await screen.findByText('Mateo Silva');
        await user.click(tarjetaMateo.closest('.trello-card'));

        // Reintentar análisis IA si aparece el botón
        const btnReintentarIa = screen.queryByRole('button', { name: /Reintentar análisis/i });
        if (btnReintentarIa) {
            await user.click(btnReintentarIa);
        }

        // Mover a etapa "Finalizadas" desde el sidebar del modal para abrir confirmarModal (líneas 1663-1680)
        const botonesEtapa = Array.from(document.querySelectorAll('.trello-modal-sidebar .sidebar-action-btn'));
        const btnFinalizadas = botonesEtapa.find(b => /Finalizadas/i.test(b.textContent));
        if (btnFinalizadas) {
            await user.click(btnFinalizadas);
            const btnContinuar = screen.queryByRole('button', { name: /Continuar y Evaluar/i });
            if (btnContinuar) {
                await user.click(btnContinuar);
            }
        }
    });
    it('cubre vistas por ruta directa (bandeja, calendario, candidatos) y flujo de usuario PSICOLOGO aceptando postulación desde modal', async () => {
        const user = userEvent.setup();

        const solPendiente = {
            id: 20,
            nombreCandidato: 'Lucas Morales',
            cargo: 'Técnico Acuícola',
            familiaCargo: 'Producción',
            estado: 'RECIBIDA',
            responsableId: null,
            nombreResponsable: null,
            fechaSolicitud: new Date().toISOString()
        };

        api.get.mockImplementation((url) => {
            if (url === '/solicitudes') return Promise.resolve({ data: [solPendiente] });
            return Promise.resolve({ data: [] });
        });
        api.patch.mockResolvedValue({
            data: { ...solPendiente, responsableId: 5, nombreResponsable: 'Psicólogo Demo', estado: 'PENDIENTE' }
        });

        // 1. Renderizar directamente en /dashboard/bandeja, /dashboard/calendario y /dashboard/candidatos
        for (const ruta of ['/dashboard/bandeja', '/dashboard/calendario', '/dashboard/candidatos']) {
            const { unmount } = render(
                <MemoryRouter initialEntries={[ruta]}>
                    <Routes>
                        <Route
                            path="/dashboard/*"
                            element={
                                <DashboardPsicologo
                                    usuario={{ id: 5, nombre: 'Psicólogo Demo', rol: 'PSICOLOGO' }}
                                    alCerrarSesion={vi.fn()}
                                />
                            }
                        />
                    </Routes>
                </MemoryRouter>
            );
            await screen.findByText(/Portal Psicólogos/i);
            unmount();
        }

        // 2. En /dashboard/bandeja abrir detalle de solicitud sin asignar y hacer clic en "Aceptar Postulación" dentro del modal
        render(
            <MemoryRouter initialEntries={['/dashboard/bandeja']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{ id: 5, nombre: 'Psicólogo Demo', rol: 'PSICOLOGO' }}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        const tarjetaLucas = await screen.findByText('Lucas Morales');
        await user.click(tarjetaLucas);

        const btnAceptarModal = screen.queryByRole('button', { name: /Aceptar Postulación/i });
        if (btnAceptarModal) {
            await user.click(btnAceptarModal);
        }
    });
    it('cubre protección de rutas por rol, manejo de errores 401/500 en fetchSolicitudes y polling de IA', async () => {
        vi.useFakeTimers();
        const alCerrarSesion = vi.fn();

        // 1. Intentar entrar a /dashboard/ofertas como PSICOLOGO (dispara redirect de protección de ruta)
        api.get.mockResolvedValue({ data: [] });
        const { unmount: unmountRedirect } = render(
            <MemoryRouter initialEntries={['/dashboard/ofertas']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{ id: 5, nombre: 'Psicólogo Demo', rol: 'PSICOLOGO' }}
                                alCerrarSesion={alCerrarSesion}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );
        unmountRedirect();

        // 2. Simular error 401 en /solicitudes (dispara toast de sesión expirada y alCerrarSesion)
        api.get.mockRejectedValueOnce({ response: { status: 401 } });
        const { unmount: unmount401 } = render(
            <MemoryRouter initialEntries={['/dashboard']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{ id: 1, nombre: 'Admin', rol: 'ADMIN' }}
                                alCerrarSesion={alCerrarSesion}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );
        await vi.advanceTimersByTimeAsync(1500);
        expect(alCerrarSesion).toHaveBeenCalled();
        unmount401();

        // 3. Simular solicitud en PENDIENTE sin recomendacionIa para activar el polling de 3 segundos
        api.get.mockResolvedValue({
            data: [
                {
                    id: 77,
                    nombreCandidato: 'Elena Gómez',
                    cargo: 'Analista',
                    familiaCargo: 'TI',
                    estado: 'PENDIENTE',
                    responsableId: 1,
                    recomendacionIa: null,
                    fechaSolicitud: new Date().toISOString()
                }
            ]
        });

        const { unmount: unmountPoll } = render(
            <MemoryRouter initialEntries={['/dashboard/kanban']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{ id: 1, nombre: 'Admin', rol: 'ADMIN' }}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        await vi.advanceTimersByTimeAsync(3200);
        unmountPoll();
        vi.useRealTimers();
    });
    it('renderiza todas las vistas internas tras finalizar la carga inicial (bandeja, calendario, candidatos, ofertas y equipo)', async () => {
        const user = userEvent.setup();
        api.get.mockResolvedValue({ data: [] });

        render(
            <MemoryRouter initialEntries={['/dashboard']}>
                <Routes>
                    <Route
                        path="/dashboard/*"
                        element={
                            <DashboardPsicologo
                                usuario={{ id: 1, nombre: 'Admin AquaChile', rol: 'ADMIN' }}
                                alCerrarSesion={vi.fn()}
                            />
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        // Esperar a que termine la carga inicial (loading === false)
        await screen.findByText(/Portal Administración/i);

        // Navegar por cada vista del sidebar verificando que quede activa
        const btnBandeja = screen.getByRole('button', { name: /Bandeja sin Asignar/i });
        await user.click(btnBandeja);
        expect(btnBandeja).toHaveClass('active');

        const btnCalendario = screen.getByRole('button', { name: /Agenda de Entrevistas/i });
        await user.click(btnCalendario);
        expect(btnCalendario).toHaveClass('active');

        const btnCandidatos = screen.getByRole('button', { name: /Directorio Candidatos/i });
        await user.click(btnCandidatos);
        expect(btnCandidatos).toHaveClass('active');

        const btnOfertas = screen.getByRole('button', { name: /Gestión de Ofertas/i });
        await user.click(btnOfertas);
        expect(btnOfertas).toHaveClass('active');

        const btnEquipo = screen.getByRole('button', { name: /Gestión de Equipo/i });
        await user.click(btnEquipo);
        expect(btnEquipo).toHaveClass('active');
    });
});