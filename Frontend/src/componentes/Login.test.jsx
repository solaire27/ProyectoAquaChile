import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Login from './Login';
import api from '../services/api';

vi.mock('../services/api', () => ({
    default: {
        post: vi.fn()
    }
}));

describe('Login', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
    });

    it('inicia sesión correctamente, guarda el token y redirige a /dashboard', async () => {
        const user = userEvent.setup();
        const alAutenticar = vi.fn();

        api.post.mockResolvedValue({
            data: {
                token: 'token-abc',
                id: 1,
                nombre: 'Camila Soto',
                correo: 'camila@aquachile.com',
                rol: 'PSICOLOGO'
            }
        });

        render(
            <MemoryRouter initialEntries={['/login']}>
                <Routes>
                    <Route path="/login" element={<Login alAutenticar={alAutenticar} />} />
                    <Route path="/dashboard" element={<h1>Panel Principal</h1>} />
                </Routes>
            </MemoryRouter>
        );

        await user.type(screen.getByPlaceholderText('ejemplo@aquachile.com'), 'camila@aquachile.com');
        await user.type(screen.getByPlaceholderText('••••••••'), '123456');
        await user.click(screen.getByRole('button', { name: /Ingresar al Sistema/i }));

        await waitFor(() => {
            expect(api.post).toHaveBeenCalledWith('/auth/login', {
                correo: 'camila@aquachile.com',
                password: '123456'
            });
        });

        expect(localStorage.getItem('token')).toBe('token-abc');
        expect(alAutenticar).toHaveBeenCalledWith({
            id: 1,
            nombre: 'Camila Soto',
            correo: 'camila@aquachile.com',
            rol: 'PSICOLOGO'
        });
        expect(screen.getByRole('heading', { name: 'Panel Principal' })).toBeInTheDocument();
    });

    it('muestra alerta de error cuando el backend rechaza las credenciales', async () => {
        const user = userEvent.setup();
        api.post.mockRejectedValue(new Error('Unauthorized'));

        render(
            <MemoryRouter>
                <Login alAutenticar={vi.fn()} />
            </MemoryRouter>
        );

        await user.type(screen.getByPlaceholderText('ejemplo@aquachile.com'), 'malo@aquachile.com');
        await user.type(screen.getByPlaceholderText('••••••••'), 'wrong');
        await user.click(screen.getByRole('button', { name: /Ingresar al Sistema/i }));

        expect(await screen.findByText('Credenciales inválidas o servidor no disponible.')).toBeInTheDocument();
    });

    it('muestra validaciones por campo cuando se intenta enviar el formulario vacío', async () => {
        const user = userEvent.setup();

        render(
            <MemoryRouter>
                <Login alAutenticar={vi.fn()} />
            </MemoryRouter>
        );

        await user.click(screen.getByRole('button', { name: /Ingresar al Sistema/i }));

        expect(screen.getByText('El correo institucional es obligatorio.')).toBeInTheDocument();
        expect(screen.getByText('La contraseña es obligatoria.')).toBeInTheDocument();
        expect(api.post).not.toHaveBeenCalled();
    });

    it('permite iniciar sesión mediante Microsoft Entra ID (simulado) seleccionando cuenta corporativa', async () => {
        const user = userEvent.setup();
        const alAutenticar = vi.fn();
        api.post.mockRejectedValueOnce(new Error('Endpoint Entra ID simulado en frontend'));

        render(
            <MemoryRouter initialEntries={['/login']}>
                <Routes>
                    <Route path="/login" element={<Login alAutenticar={alAutenticar} />} />
                    <Route path="/dashboard" element={<h1>Panel Principal</h1>} />
                </Routes>
            </MemoryRouter>
        );

        await user.click(screen.getByRole('button', { name: /Continuar con Microsoft Entra ID/i }));
        expect(await screen.findByText(/aquachile.onmicrosoft.com/i)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /Carlos Mendoza/i }));

        await waitFor(() => {
            expect(alAutenticar).toHaveBeenCalledWith(
                expect.objectContaining({
                    nombre: 'Carlos Mendoza',
                    correo: 'carlos.mendoza@aquachile.com',
                    rol: 'ADMIN',
                    proveedorAuth: 'MICROSOFT_ENTRA_ID'
                })
            );
        });

        expect(localStorage.getItem('token')).toContain('entra-id-sso-admin');
        expect(screen.getByRole('heading', { name: 'Panel Principal' })).toBeInTheDocument();
    });

    it('valida el dominio @aquachile.com y permite autenticar cuenta personalizada en Microsoft Entra ID', async () => {
        const user = userEvent.setup();
        const alAutenticar = vi.fn();
        api.post.mockRejectedValueOnce(new Error('Simulado'));

        render(
            <MemoryRouter initialEntries={['/login']}>
                <Routes>
                    <Route path="/login" element={<Login alAutenticar={alAutenticar} />} />
                    <Route path="/dashboard" element={<h1>Panel Principal</h1>} />
                </Routes>
            </MemoryRouter>
        );

        await user.click(screen.getByRole('button', { name: /Continuar con Microsoft Entra ID/i }));

        const inputEntra = screen.getByPlaceholderText('nombre.apellido@aquachile.com');
        await user.type(inputEntra, 'externo@gmail.com');
        await user.click(screen.getByRole('button', { name: /Iniciar sesión con cuenta corporativa/i }));

        expect(screen.getByText('Solo se permiten cuentas del tenant @aquachile.com.')).toBeInTheDocument();

        await user.clear(inputEntra);
        await user.type(inputEntra, 'ana.perez@aquachile.com');
        await user.selectOptions(screen.getByLabelText('Rol simulado Entra ID'), 'JEFATURA');
        await user.click(screen.getByRole('button', { name: /Iniciar sesión con cuenta corporativa/i }));

        await waitFor(() => {
            expect(alAutenticar).toHaveBeenCalledWith(
                expect.objectContaining({
                    nombre: 'Ana Perez',
                    correo: 'ana.perez@aquachile.com',
                    rol: 'JEFATURA',
                    proveedorAuth: 'MICROSOFT_ENTRA_ID'
                })
            );
        });
    });
});