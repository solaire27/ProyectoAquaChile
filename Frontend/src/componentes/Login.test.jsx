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
});