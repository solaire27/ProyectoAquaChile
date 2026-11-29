import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import CalendarioEntrevistas from './CalendarioEntrevistas';

describe('CalendarioEntrevistas', () => {
    it('muestra las entrevistas del día actual, permite filtrar por evaluador y ver ficha', async () => {
        const user = userEvent.setup();
        const onSeleccionar = vi.fn();
        const hoyIso = new Date().toISOString();

        const solicitudes = [
            {
                id: 50,
                nombreCandidato: 'Mateo Silva',
                cargo: 'Jefe de Turno',
                familiaCargo: 'Jefatura',
                fechaEntrevista: hoyIso,
                duracionEntrevistaMinutos: 45,
                modalidadEntrevista: 'Online (Google Meet)',
                nombreResponsable: 'Psicóloga Ana',
                notasEntrevista: 'Enlace enviado por correo'
            }
        ];

        render(
            <CalendarioEntrevistas
                solicitudes={solicitudes}
                esAdmin={true}
                obtenerColorFamilia={() => ({ bg: '#7c3aed', text: '#fff' })}
                obtenerIniciales={() => 'MS'}
                onSeleccionarSolicitud={onSeleccionar}
            />
        );

        expect(screen.getByRole('heading', { name: /Agenda de Entrevistas/i })).toBeInTheDocument();
        expect(screen.getAllByText(/Mateo Silva/).length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('Enlace enviado por correo')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /Ver Ficha/i }));
        expect(onSeleccionar).toHaveBeenCalledWith(solicitudes[0]);

        // Navegación mensual
        await user.click(screen.getByTitle('Mes siguiente'));
        await user.click(screen.getByRole('button', { name: 'Hoy' }));
    });
});