import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import BitacoraSolicitud from './BitacoraSolicitud';
import api from '../services/api';

vi.mock('../services/api', () => ({
    default: {
        get: vi.fn(),
        post: vi.fn()
    }
}));

const solicitudMock = {
    id: 77,
    nombreCandidato: 'Valeria Campos',
    correoCandidato: 'valeria@correo.cl',
    cargo: 'Jefe de Planta',
    familiaCargo: 'Jefatura',
    estado: 'EN_PROCESO',
    nombreResponsable: 'Psicóloga Ana',
    fechaSolicitud: '2026-12-01T10:00:00Z'
};

describe('BitacoraSolicitud', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.get.mockResolvedValue({
            data: [
                {
                    id: 1,
                    tipo: 'NOTA',
                    mensaje: 'Candidata confirma disponibilidad presencial.',
                    autorNombre: 'Psicóloga Ana',
                    fecha: '2026-12-02T11:00:00Z'
                }
            ]
        });
    });

    it('carga el historial y permite agregar una nueva nota interna', async () => {
        const user = userEvent.setup();
        const onNotificar = vi.fn();
        api.post.mockResolvedValue({
            data: {
                id: 2,
                tipo: 'NOTA',
                mensaje: 'Se solicita certificado de título.',
                autorNombre: 'Psicóloga Ana',
                fecha: new Date().toISOString()
            }
        });

        render(
            <BitacoraSolicitud
                solicitud={solicitudMock}
                usuario={{ id: 10, nombre: 'Psicóloga Ana' }}
                onNotificar={onNotificar}
            />
        );

        expect(await screen.findByText('Candidata confirma disponibilidad presencial.')).toBeInTheDocument();

        const textarea = screen.getByPlaceholderText(/Registra acuerdos de llamada/i);
        await user.type(textarea, 'Se solicita certificado de título.');
        await user.click(screen.getByRole('button', { name: /^Guardar Nota$/i }));

        await waitFor(() => {
            expect(api.post).toHaveBeenCalledWith(
                '/solicitudes/77/bitacora',
                expect.objectContaining({
                    tipo: 'NOTA',
                    mensaje: 'Se solicita certificado de título.'
                })
            );
        });

        expect(await screen.findByText('Se solicita certificado de título.')).toBeInTheDocument();
        expect(onNotificar).toHaveBeenCalledWith('Nota agregada a la bitácora.', 'success');
    });

    it('muestra validaciones inline por campo al enviar nota vacía o correo incompleto', async () => {
        const user = userEvent.setup();

        render(
            <BitacoraSolicitud
                solicitud={solicitudMock}
                usuario={{ id: 10, nombre: 'Psicóloga Ana' }}
            />
        );

        expect(await screen.findByText('Candidata confirma disponibilidad presencial.')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /^Guardar Nota$/i }));
        expect(screen.getByText('El contenido de la nota interna es obligatorio.')).toBeInTheDocument();
        expect(api.post).not.toHaveBeenCalled();

        await user.click(screen.getByRole('button', { name: /Enviar correo al candidato/i }));
        const inputDestinatario = screen.getByPlaceholderText('correo@candidato.cl');
        await user.clear(inputDestinatario);
        await user.type(inputDestinatario, 'correo-invalido');
        await user.click(screen.getByRole('button', { name: /^Enviar Correo$/i }));

        expect(screen.getByText('Ingresa un correo destinatario válido.')).toBeInTheDocument();
        expect(screen.getByText('El asunto del correo es obligatorio.')).toBeInTheDocument();
        expect(screen.getByText('El mensaje del correo es obligatorio.')).toBeInTheDocument();
        expect(api.post).not.toHaveBeenCalled();
    });

    it('permite seleccionar plantilla y enviar correo al candidato registrándolo en la bitácora', async () => {
        const user = userEvent.setup();
        const onNotificar = vi.fn();
        api.post.mockResolvedValue({
            data: {
                id: 3,
                estadoEnvio: 'ENVIADO',
                fecha: new Date().toISOString()
            }
        });

        render(
            <BitacoraSolicitud
                solicitud={solicitudMock}
                usuario={{ id: 10, nombre: 'Psicóloga Ana' }}
                onNotificar={onNotificar}
            />
        );

        await screen.findByText('Candidata confirma disponibilidad presencial.');

        await user.click(screen.getByRole('button', { name: /Enviar correo al candidato/i }));
        await user.selectOptions(screen.getByLabelText(/Plantilla de correo/i), 'INVITACION_ENTREVISTA');

        await user.click(screen.getByRole('button', { name: /^Enviar Correo$/i }));

        await waitFor(() => {
            expect(api.post).toHaveBeenCalledWith(
                '/solicitudes/77/correos',
                expect.objectContaining({
                    destinatario: 'valeria@correo.cl',
                    asunto: 'Invitación a Entrevista Psicolaboral — AquaChile'
                })
            );
        });

        expect(await screen.findByText(/Invitación a Entrevista Psicolaboral — AquaChile/i)).toBeInTheDocument();
        expect(onNotificar).toHaveBeenCalledWith('Correo enviado y registrado en la bitácora.', 'success');
    });

    it('oculta formularios de escritura en modo soloLectura (JEFATURA/ANALISTA)', async () => {
        render(
            <BitacoraSolicitud
                solicitud={solicitudMock}
                usuario={{ id: 8, nombre: 'Jefa Selección' }}
                soloLectura={true}
            />
        );

        expect(await screen.findByText('Candidata confirma disponibilidad presencial.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Guardar Nota$/i })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Enviar Correo$/i })).not.toBeInTheDocument();
    });
});