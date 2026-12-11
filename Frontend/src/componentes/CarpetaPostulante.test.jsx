import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import CarpetaPostulante from './CarpetaPostulante';
import api from '../services/api';

vi.mock('../services/api', () => ({
    default: {
        get: vi.fn()
    }
}));

const candidatoMock = {
    id: 1,
    nombre: 'Camila Soto',
    rut: '18765432-1',
    correo: 'camila@correo.cl',
    telefono: '+56912345678',
    fechaNacimiento: '1995-05-15',
    familiaCargo: 'Operativo',
    cargoPostulacion: 'Operario de Planta',
    urlCv: 'cv_camila.pdf'
};

const solicitudesMock = [
    {
        id: 50,
        candidatoId: 1,
        nombreCandidato: 'Camila Soto',
        rutCandidato: '18765432-1',
        cargo: 'Operario de Planta',
        familiaCargo: 'Operativo',
        estado: 'FINALIZADA',
        nombreResponsable: 'Psicóloga Ana',
        resultadoEvaluacion: 'Apto',
        observacionEvaluacion: 'Excelente disposición y experiencia en planta.',
        recomendacionIa: 'Puntaje: 9/10. Alta compatibilidad operativa.',
        fechaSolicitud: '2026-12-01T10:00:00Z',
        urlCv: 'cv_camila.pdf'
    }
];

describe('CarpetaPostulante', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        global.URL.createObjectURL = vi.fn(() => 'blob:carpeta-url');
        global.URL.revokeObjectURL = vi.fn();
    });

    it('consolida datos personales, historial de postulaciones, dictamen y bitácora', async () => {
        api.get.mockResolvedValueOnce({
            data: [
                {
                    id: 9,
                    tipo: 'NOTA',
                    mensaje: 'Documentación validada correctamente.',
                    autorNombre: 'Psicóloga Ana'
                }
            ]
        });

        render(
            <CarpetaPostulante
                candidato={candidatoMock}
                solicitudes={solicitudesMock}
                onClose={vi.fn()}
            />
        );

        expect(screen.getByText('Camila Soto')).toBeInTheDocument();
        expect(screen.getByText('18765432-1')).toBeInTheDocument();
        expect(screen.getByText(/Dictamen: Apto/i)).toBeInTheDocument();
        expect(screen.getByText(/Excelente disposición y experiencia en planta/i)).toBeInTheDocument();
        expect(await screen.findByText(/Documentación validada correctamente/i)).toBeInTheDocument();
    });

    it('descarga la carpeta completa en ZIP desde el backend al presionar Descargar Carpeta Completa', async () => {
        const user = userEvent.setup();
        const onNotificar = vi.fn();

        api.get.mockImplementation((url) => {
            if (url.includes('/bitacora')) {
                return Promise.resolve({ data: [] });
            }
            if (url.includes('/carpeta-zip')) {
                return Promise.resolve({ data: new Blob(['zip-bytes'], { type: 'application/zip' }) });
            }
            return Promise.resolve({ data: null });
        });

        render(
            <CarpetaPostulante
                candidato={candidatoMock}
                solicitudes={solicitudesMock}
                onNotificar={onNotificar}
                onClose={vi.fn()}
            />
        );

        await user.click(screen.getByRole('button', { name: /Descargar Carpeta Completa/i }));

        await waitFor(() => {
            expect(api.get).toHaveBeenCalledWith('/candidatos/1/carpeta-zip', {
                responseType: 'blob'
            });
        });

        expect(global.URL.createObjectURL).toHaveBeenCalled();
        expect(onNotificar).toHaveBeenCalledWith(
            'Carpeta completa descargada en formato ZIP.',
            'success'
        );
    });

    it('ejecuta respaldo consolidado si el endpoint ZIP retorna error', async () => {
        const user = userEvent.setup();
        const onNotificar = vi.fn();

        api.get.mockImplementation((url) => {
            if (url.includes('/bitacora')) return Promise.resolve({ data: [] });
            if (url.includes('/carpeta-zip')) return Promise.reject({ response: { status: 404 } });
            if (url.includes('/cv')) return Promise.resolve({ data: new Blob(['pdf'], { type: 'application/pdf' }) });
            return Promise.resolve({ data: null });
        });

        render(
            <CarpetaPostulante
                candidato={candidatoMock}
                solicitudes={solicitudesMock}
                onNotificar={onNotificar}
                onClose={vi.fn()}
            />
        );

        await user.click(screen.getByRole('button', { name: /Descargar Carpeta Completa/i }));

        await waitFor(() => {
            expect(onNotificar).toHaveBeenCalledWith(
                'Expediente consolidado del postulante descargado correctamente.',
                'success'
            );
        });
    });

    it('oculta enlaces al CV original en modo soloLectura', async () => {
        api.get.mockResolvedValueOnce({ data: [] });

        render(
            <CarpetaPostulante
                candidato={candidatoMock}
                solicitudes={solicitudesMock}
                soloLectura={true}
                onClose={vi.fn()}
            />
        );

        expect(screen.queryByRole('button', { name: /Ver CV Adjunto/i })).not.toBeInTheDocument();
        expect(screen.getByText(/Modo consulta/i)).toBeInTheDocument();
    });
});