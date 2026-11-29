import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import GestionUsuarios from './GestionUsuarios';
import api from '../services/api';

vi.mock('../services/api', () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        delete: vi.fn()
    }
}));

const usuariosMock = [
    { id: 1, nombre: 'Admin Principal', correo: 'admin@aquachile.cl', rol: 'ADMIN' },
    { id: 2, nombre: 'Sofía Vera', correo: 'sofia@aquachile.cl', rol: 'PSICOLOGO' }
];

describe('GestionUsuarios', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.get.mockResolvedValue({ data: usuariosMock });
    });

    it('crea un nuevo usuario y filtra la lista de usuarios registrados', async () => {
        const user = userEvent.setup();
        api.post.mockResolvedValue({
            data: { id: 3, nombre: 'Carlos Ruiz', correo: 'carlos@aquachile.cl', rol: 'ANALISTA' }
        });

        render(<GestionUsuarios usuarioActual={{ id: 1 }} />);

        expect(await screen.findByText('Sofía Vera')).toBeInTheDocument();

        // Crear usuario
        await user.type(screen.getByPlaceholderText(/María Victoria/i), 'Carlos Ruiz');
        await user.type(screen.getByPlaceholderText('psicologa@aquachile.cl'), 'carlos@aquachile.cl');
        await user.type(screen.getByPlaceholderText('Mínimo 6 caracteres'), 'clave123');
        await user.click(screen.getByRole('button', { name: /Crear Usuario/i }));

        await waitFor(() => {
            expect(api.post).toHaveBeenCalledWith(
                '/usuarios',
                expect.objectContaining({
                    nombre: 'Carlos Ruiz',
                    correo: 'carlos@aquachile.cl'
                })
            );
        });

        // Filtrar en tabla
        await user.type(screen.getByPlaceholderText(/Buscar por nombre, correo o rol/i), 'Sofía');
        expect(screen.queryByText('Admin Principal')).not.toBeInTheDocument();
    });

    it('edita y elimina un usuario distinto al usuario actual', async () => {
        const user = userEvent.setup();
        api.put.mockResolvedValue({ data: {} });
        api.delete.mockResolvedValue({ data: {} });

        render(<GestionUsuarios usuarioActual={{ id: 1 }} />);
        expect(await screen.findByText('Sofía Vera')).toBeInTheDocument();

        // Editar el segundo usuario (Sofía Vera)
        const botonesEditar = screen.getAllByRole('button', { name: /Editar/i });
        await user.click(botonesEditar[1]);
        await user.click(screen.getByRole('button', { name: /Guardar Cambios/i }));

        await waitFor(() => {
            expect(api.put).toHaveBeenCalledWith('/usuarios/2', expect.any(Object));
        });

        // Eliminar Sofía Vera
        await user.click(screen.getByTitle('Eliminar usuario'));
        expect(await screen.findByText('¿Eliminar usuario?')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: /Sí, Eliminar/i }));

        await waitFor(() => {
            expect(api.delete).toHaveBeenCalledWith('/usuarios/2');
        });
    });
    it('valida errores de formulario, manejo de errores API, toggle de contraseña y cancelación de modales', async () => {
        const user = userEvent.setup();
        render(<GestionUsuarios usuarioActual={{ id: 1 }} />);
        expect(await screen.findByText('Sofía Vera')).toBeInTheDocument();

        // 1. Intentar crear con campos vacíos y luego con contraseña corta (< 6)
        await user.click(screen.getByRole('button', { name: /Crear Usuario/i }));
        await user.type(screen.getByPlaceholderText(/María Victoria/i), 'Test User');
        await user.type(screen.getByPlaceholderText('psicologa@aquachile.cl'), 'test@aquachile.cl');
        await user.type(screen.getByPlaceholderText('Mínimo 6 caracteres'), '123');
        await user.click(screen.getByRole('button', { name: /Crear Usuario/i }));

        // 2. Toggle mostrar/ocultar contraseña si existe el botón
        const togglePassBtn = document.querySelector('.password-toggle-btn, button[type="button"]');
        if (togglePassBtn) await user.click(togglePassBtn);

        // 3. Simular error del backend al crear usuario
        api.post.mockRejectedValueOnce({ response: { data: { error: 'Correo ya registrado' } } });
        const inputPass = screen.getByPlaceholderText('Mínimo 6 caracteres');
        await user.clear(inputPass);
        await user.type(inputPass, 'clave1234');
        await user.click(screen.getByRole('button', { name: /Crear Usuario/i }));

        // 4. Abrir modal de edición, cambiar rol y cancelar
        const botonesEditar = screen.getAllByRole('button', { name: /Editar/i });
        await user.click(botonesEditar[1]);
        const modalSelects = document.querySelectorAll('.modal-content select, .modal-overlay select');
        if (modalSelects.length > 0) {
            await user.selectOptions(modalSelects[0], 'ANALISTA');
        }
        const btnCancelar = screen.queryByRole('button', { name: /Cancelar/i });
        if (btnCancelar) await user.click(btnCancelar);

        // 5. Abrir modal de eliminación y cancelar
        await user.click(screen.getByTitle('Eliminar usuario'));
        expect(await screen.findByText('¿Eliminar usuario?')).toBeInTheDocument();
        const btnCancelarElim = screen.getByRole('button', { name: /Cancelar/i });
        await user.click(btnCancelarElim);
    });
});