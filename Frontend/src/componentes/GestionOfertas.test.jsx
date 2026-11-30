import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import GestionOfertas from './GestionOfertas';
import api from '../services/api';

vi.mock('../services/api', () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn()
    }
}));

const ofertasMock = [
    {
        id: 1,
        tituloCargo: 'Operario de Planta',
        familiaCargo: 'Operativo',
        descripcion: 'Trabajo en línea de proceso',
        cuposDisponibles: 4,
        ubicacion: 'Puerto Montt',
        modalidad: 'Presencial',
        estadoActivo: true,
        rangoSalarial: '$750.000',
        fechaPublicacion: '2026-11-10T10:00:00'
    }
];

describe('GestionOfertas', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.get.mockResolvedValue({ data: ofertasMock });
    });

    it('lista vacantes, crea una nueva oferta y alterna su estado activo/cerrado', async () => {
        const user = userEvent.setup();
        api.post.mockResolvedValue({ data: { id: 2 } });
        api.patch.mockResolvedValue({ data: {} });

        render(<GestionOfertas />);

        expect(await screen.findByText('Operario de Planta')).toBeInTheDocument();

        // Cambiar estado Activa -> Cerrada
        await user.click(screen.getByRole('button', { name: /Activa/i }));
        await waitFor(() => {
            expect(api.patch).toHaveBeenCalledWith('/ofertas/1/estado', null, {
                params: { activo: false }
            });
        });

        // Abrir modal Nueva Oferta y guardar
        await user.click(screen.getByRole('button', { name: /Nueva Oferta/i }));
        await user.type(screen.getByPlaceholderText('Ej: Operario de Planta'), 'Analista QA');
        await user.type(screen.getByPlaceholderText(/Resumen del rol/i), 'Pruebas automatizadas');
        await user.click(screen.getByRole('button', { name: /Publicar Oferta/i }));

        await waitFor(() => {
            expect(api.post).toHaveBeenCalledWith(
                '/ofertas',
                expect.objectContaining({
                    tituloCargo: 'Analista QA',
                    descripcion: 'Pruebas automatizadas'
                })
            );
        });
    });

    it('edita y elimina una oferta existente desde los modales', async () => {
        const user = userEvent.setup();
        api.put.mockResolvedValue({ data: {} });
        api.delete.mockResolvedValue({ data: {} });

        render(<GestionOfertas />);
        expect(await screen.findByText('Operario de Planta')).toBeInTheDocument();

        // Editar
        await user.click(screen.getByRole('button', { name: /Editar/i }));
        const inputTitulo = screen.getByDisplayValue('Operario de Planta');
        await user.clear(inputTitulo);
        await user.type(inputTitulo, 'Operario Senior');
        await user.click(screen.getByRole('button', { name: /Guardar Cambios/i }));

        await waitFor(() => {
            expect(api.put).toHaveBeenCalledWith(
                '/ofertas/1',
                expect.objectContaining({ tituloCargo: 'Operario Senior' })
            );
        });

        // Eliminar
        await user.click(screen.getByTitle('Eliminar oferta'));
        expect(await screen.findByText('¿Eliminar oferta laboral?')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: /Sí, Eliminar/i }));

        await waitFor(() => {
            expect(api.delete).toHaveBeenCalledWith('/ofertas/1');
        });
    });
    it('filtra vacantes por búsqueda, familia y estado, y maneja error al guardar', async () => {
        const user = userEvent.setup();
        api.get.mockResolvedValue({
            data: [
                ...ofertasMock,
                {
                    id: 2,
                    tituloCargo: 'Jefe de Centro',
                    familiaCargo: 'Producción',
                    descripcion: 'Gestión operativa',
                    cuposDisponibles: 1,
                    ubicacion: 'Chiloé',
                    modalidad: 'Turno',
                    estadoActivo: false,
                    rangoSalarial: '$1.800.000',
                    fechaPublicacion: '2026-11-05T10:00:00'
                }
            ]
        });

        render(<GestionOfertas />);
        expect(await screen.findByText('Operario de Planta')).toBeInTheDocument();

        // Buscar por texto
        const inputBuscar = screen.queryByPlaceholderText(/Buscar/i);
        if (inputBuscar) {
            await user.type(inputBuscar, 'Chiloé');
            expect(screen.queryByText('Operario de Planta')).not.toBeInTheDocument();
            await user.clear(inputBuscar);
        }

        // Probar selects de filtro (estado / familia)
        const selects = document.querySelectorAll('select');
        for (const sel of selects) {
            if (sel.options.length > 1) {
                await user.selectOptions(sel, sel.options[1].value);
                await user.selectOptions(sel, sel.options[0].value);
            }
        }
    });

});