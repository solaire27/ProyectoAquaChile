package com.duoc.aquachile.service;

import com.duoc.aquachile.dto.CandidatoRequestDTO;
import com.duoc.aquachile.dto.EntrevistaRequestDTO;
import com.duoc.aquachile.dto.SolicitudEstadoUpdateDTO;
import com.duoc.aquachile.dto.SolicitudRequestDTO;
import com.duoc.aquachile.exception.ConflictException;
import com.duoc.aquachile.exception.ResourceNotFoundException;
import com.duoc.aquachile.model.*;
import com.duoc.aquachile.repository.ReservaRepository;
import com.duoc.aquachile.repository.SolicitudRepository;
import com.duoc.aquachile.repository.UsuarioRepository;
import com.duoc.aquachile.service.integration.AiService;
import com.duoc.aquachile.service.integration.EmailService;
import com.duoc.aquachile.service.integration.GoogleCalendarService;
import com.duoc.aquachile.service.integration.GoogleCalendarService.CalendarException;
import com.duoc.aquachile.service.integration.GoogleCalendarService.DatosEvento;
import com.duoc.aquachile.service.integration.GoogleCalendarService.EventoCalendar;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SolicitudServiceTest {

    @Mock private SolicitudRepository solicitudRepository;
    @Mock private CandidatoService candidatoService;
    @Mock private UsuarioRepository usuarioRepository;
    @Mock private AiService aiService;
    @Mock private EmailService emailService;
    @Mock private ReservaRepository reservaRepository;
    @Mock private GoogleCalendarService googleCalendarService;

    @InjectMocks
    private SolicitudService solicitudService;

    @Test
    void crearSolicitudPublica_ExitosoYDuplicado() {
        CandidatoRequestDTO dto = new CandidatoRequestDTO();
        dto.setCargoPostulacion("Analista");
        dto.setFamiliaCargo("TI");

        Candidato c = new Candidato();
        c.setId(1L);
        c.setNombre("Ana");
        c.setCorreo("ana@test.cl");

        when(candidatoService.crearCandidato(dto, null)).thenReturn(c);
        when(solicitudRepository.existsByCandidatoIdAndCargoIgnoreCase(1L, "Analista")).thenReturn(false);
        when(solicitudRepository.save(any(SolicitudEvaluacion.class))).thenAnswer(inv -> {
            SolicitudEvaluacion s = inv.getArgument(0);
            s.setId(50L);
            return s;
        });

        SolicitudEvaluacion res = solicitudService.crearSolicitud(dto);
        assertEquals(EstadoSolicitud.NUEVA_POSTULACION, res.getEstado());

        when(solicitudRepository.existsByCandidatoIdAndCargoIgnoreCase(1L, "Analista")).thenReturn(true);
        assertThrows(ConflictException.class, () -> solicitudService.crearSolicitud(dto));
    }

    @Test
    void crearSolicitudInterna_Exitoso() {
        SolicitudRequestDTO dto = new SolicitudRequestDTO();
        dto.setCandidatoId(1L);
        dto.setCargo("Jefe Planta");
        dto.setResponsableId(2L);

        Candidato c = new Candidato();
        c.setId(1L);
        Usuario u = new Usuario();
        u.setId(2L);

        when(candidatoService.obtenerPorId(1L)).thenReturn(c);
        when(solicitudRepository.existsByCandidatoIdAndCargoIgnoreCase(1L, "Jefe Planta")).thenReturn(false);
        when(usuarioRepository.findById(2L)).thenReturn(Optional.of(u));
        when(solicitudRepository.save(any(SolicitudEvaluacion.class))).thenAnswer(inv -> inv.getArgument(0));

        SolicitudEvaluacion res = solicitudService.crearSolicitud(dto);
        assertEquals(EstadoSolicitud.PENDIENTE, res.getEstado());
        assertEquals(u, res.getResponsable());
    }

    @Test
    void agendarEntrevista_ActualizaDatosYMueveAEnProceso() {
        Candidato c = new Candidato();
        c.setCorreo("ana@test.cl");
        c.setNombre("Ana");
        c.setUrlCv("cv/ana.pdf");

        SolicitudEvaluacion sol = new SolicitudEvaluacion();
        sol.setId(10L);
        sol.setCandidato(c);
        sol.setCargo("Analista");

        EntrevistaRequestDTO dto = new EntrevistaRequestDTO();
        dto.setFechaHora(LocalDateTime.now().plusDays(2));
        dto.setDuracionMinutos(60);
        dto.setModalidad("Presencial");
        dto.setMoverAEnProceso(true);

        when(solicitudRepository.findById(10L)).thenReturn(Optional.of(sol));
        when(solicitudRepository.save(any(SolicitudEvaluacion.class))).thenAnswer(inv -> inv.getArgument(0));
        when(reservaRepository.save(any(Reserva.class))).thenAnswer(inv -> inv.getArgument(0));

        SolicitudEvaluacion res = solicitudService.agendarEntrevista(10L, dto);
        assertEquals(EstadoSolicitud.EN_PROCESO, res.getEstado());
        assertEquals(60, res.getDuracionEntrevistaMinutos());
    }

    private SolicitudEvaluacion solicitudParaEntrevista() {
        Candidato c = new Candidato();
        c.setCorreo("ana@test.cl");
        c.setNombre("Ana");
        Usuario psicologo = new Usuario();
        psicologo.setNombre("Psicologo");
        psicologo.setCorreo("psicologo@aquachile.cl");

        SolicitudEvaluacion sol = new SolicitudEvaluacion();
        sol.setId(10L);
        sol.setCandidato(c);
        sol.setResponsable(psicologo);
        sol.setCargo("Analista");
        sol.setFamiliaCargo("TI");
        sol.setEstado(EstadoSolicitud.PENDIENTE);
        return sol;
    }

    private EntrevistaRequestDTO entrevistaDto() {
        EntrevistaRequestDTO dto = new EntrevistaRequestDTO();
        dto.setFechaHora(LocalDateTime.of(2026, 12, 15, 10, 0));
        dto.setNotas("Traer carnet");
        return dto;
    }

    @Test
    void agendarEntrevista_CreaEventoGoogleConMeet() {
        SolicitudEvaluacion sol = solicitudParaEntrevista();
        when(solicitudRepository.findById(10L)).thenReturn(Optional.of(sol));
        when(solicitudRepository.save(any(SolicitudEvaluacion.class))).thenAnswer(inv -> inv.getArgument(0));
        when(reservaRepository.findBySolicitudId(10L)).thenReturn(Optional.empty());
        when(reservaRepository.save(any(Reserva.class))).thenAnswer(inv -> inv.getArgument(0));
        when(googleCalendarService.estaConfigurado()).thenReturn(true);
        when(googleCalendarService.crearEvento(any(DatosEvento.class)))
                .thenReturn(new EventoCalendar("evt-1", "https://meet.google.com/abc-defg-hij"));

        SolicitudEvaluacion res = solicitudService.agendarEntrevista(10L, entrevistaDto());

        Reserva reserva = res.getReserva();
        assertEquals("evt-1", reserva.getEventoGoogleId());
        assertEquals("https://meet.google.com/abc-defg-hij", reserva.getUrlMeet());
        assertEquals(EstadoReserva.AGENDADA, reserva.getEstado());
        assertEquals(45, reserva.getDuracionMinutos());
        verify(googleCalendarService).crearEvento(argThat(d ->
                d.invitados().containsAll(List.of("ana@test.cl", "psicologo@aquachile.cl"))
                        && d.descripcion().contains("Traer carnet")));
        verify(googleCalendarService, never()).actualizarEvento(any(), any());
    }

    @Test
    void agendarEntrevista_ReprogramarActualizaMismoEvento() {
        SolicitudEvaluacion sol = solicitudParaEntrevista();
        sol.setFechaEntrevista(LocalDateTime.of(2026, 12, 14, 9, 0));
        Reserva existente = new Reserva();
        existente.setId(3L);
        existente.setEventoGoogleId("evt-1");
        existente.setUrlMeet("https://meet.google.com/abc-defg-hij");

        when(solicitudRepository.findById(10L)).thenReturn(Optional.of(sol));
        when(solicitudRepository.save(any(SolicitudEvaluacion.class))).thenAnswer(inv -> inv.getArgument(0));
        when(reservaRepository.findBySolicitudId(10L)).thenReturn(Optional.of(existente));
        when(reservaRepository.save(any(Reserva.class))).thenAnswer(inv -> inv.getArgument(0));
        when(googleCalendarService.estaConfigurado()).thenReturn(true);
        when(googleCalendarService.actualizarEvento(eq("evt-1"), any(DatosEvento.class)))
                .thenReturn(new EventoCalendar("evt-1", null));

        SolicitudEvaluacion res = solicitudService.agendarEntrevista(10L, entrevistaDto());

        assertSame(existente, res.getReserva());
        assertEquals(EstadoReserva.REPROGRAMADA, existente.getEstado());
        assertEquals("https://meet.google.com/abc-defg-hij", existente.getUrlMeet());
        assertEquals(LocalDateTime.of(2026, 12, 15, 10, 0), existente.getFechaEntrevista());
        verify(googleCalendarService, never()).crearEvento(any());
    }

    @Test
    void agendarEntrevista_FalloGoogleNoRompeYRegistraError() {
        SolicitudEvaluacion sol = solicitudParaEntrevista();
        when(solicitudRepository.findById(10L)).thenReturn(Optional.of(sol));
        when(solicitudRepository.save(any(SolicitudEvaluacion.class))).thenAnswer(inv -> inv.getArgument(0));
        when(reservaRepository.save(any(Reserva.class))).thenAnswer(inv -> inv.getArgument(0));
        when(googleCalendarService.estaConfigurado()).thenReturn(true);
        when(googleCalendarService.crearEvento(any(DatosEvento.class)))
                .thenThrow(new CalendarException("401 invalid_grant"));

        SolicitudEvaluacion res = solicitudService.agendarEntrevista(10L, entrevistaDto());

        assertEquals(EstadoReserva.ERROR_CALENDAR, res.getReserva().getEstado());
        assertNull(res.getReserva().getUrlMeet());
        assertNull(res.getReserva().getEventoGoogleId());
    }

    @Test
    void agendarEntrevista_SinCredencialesQuedaEnErrorCalendar() {
        SolicitudEvaluacion sol = solicitudParaEntrevista();
        when(solicitudRepository.findById(10L)).thenReturn(Optional.of(sol));
        when(solicitudRepository.save(any(SolicitudEvaluacion.class))).thenAnswer(inv -> inv.getArgument(0));
        when(reservaRepository.save(any(Reserva.class))).thenAnswer(inv -> inv.getArgument(0));
        when(googleCalendarService.estaConfigurado()).thenReturn(false);

        SolicitudEvaluacion res = solicitudService.agendarEntrevista(10L, entrevistaDto());

        assertEquals(EstadoReserva.ERROR_CALENDAR, res.getReserva().getEstado());
        verify(googleCalendarService, never()).crearEvento(any());
    }

    @Test
    void actualizarEstado_Y_ProcesarIaEnSegundoPlano() {
        SolicitudEvaluacion sol = new SolicitudEvaluacion();
        sol.setId(5L);

        SolicitudEstadoUpdateDTO dto = new SolicitudEstadoUpdateDTO();
        dto.setEstado(EstadoSolicitud.PENDIENTE);

        when(solicitudRepository.findById(5L)).thenReturn(Optional.of(sol));
        when(solicitudRepository.save(any(SolicitudEvaluacion.class))).thenAnswer(inv -> inv.getArgument(0));

        solicitudService.actualizarEstado(5L, dto);
        assertEquals("El candidato no adjuntó un archivo CV para analizar.", sol.getRecomendacionIa());

        when(aiService.evaluarCvConIA("cv.pdf", "Analista")).thenReturn("3 preguntas sugeridas");
        solicitudService.procesarEvaluacionEnSegundoPlano(5L, "cv.pdf", "Analista");
        assertEquals("3 preguntas sugeridas", sol.getRecomendacionIa());
    }

    @Test
    void desasignarSolicitud_ValidaPermisosYReseteaEstado() {
        Usuario resp = new Usuario();
        resp.setCorreo("psico@aquachile.cl");

        SolicitudEvaluacion sol = new SolicitudEvaluacion();
        sol.setId(8L);
        sol.setResponsable(resp);
        sol.setEstado(EstadoSolicitud.EN_PROCESO);

        when(solicitudRepository.findById(8L)).thenReturn(Optional.of(sol));
        when(solicitudRepository.save(any(SolicitudEvaluacion.class))).thenAnswer(inv -> inv.getArgument(0));

        assertThrows(ResponseStatusException.class,
                () -> solicitudService.desasignarSolicitud(8L, "otro@aquachile.cl", false));

        SolicitudEvaluacion desasignada = solicitudService.desasignarSolicitud(8L, "psico@aquachile.cl", false);
        assertNull(desasignada.getResponsable());
        assertEquals(EstadoSolicitud.NUEVA_POSTULACION, desasignada.getEstado());
    }

    @Test
    void consultasPublicas_Y_Eliminar() {
        SolicitudEvaluacion sol = new SolicitudEvaluacion();
        sol.setEstado(EstadoSolicitud.PENDIENTE);

        when(solicitudRepository.findFirstByCandidatoRutIgnoreCaseAndCandidatoCorreoIgnoreCaseOrderByFechaSolicitudDesc("11-1", "a@b.cl"))
                .thenReturn(Optional.of(sol));
        assertEquals(sol, solicitudService.consultarSolicitudPublica("11-1", "a@b.cl"));

        when(solicitudRepository.findFirstByCandidatoNombreIgnoreCaseAndCandidatoCorreoIgnoreCaseOrderByFechaSolicitudDesc("Ana", "a@b.cl"))
                .thenReturn(Optional.of(sol));
        assertEquals("PENDIENTE", solicitudService.consultarEstadoPublico("Ana", "a@b.cl"));

        when(solicitudRepository.findByCandidatoCorreoIgnoreCaseOrderByFechaSolicitudDesc("a@b.cl"))
                .thenReturn(List.of(sol));
        assertEquals(1, solicitudService.buscarSolicitudesPublicas("a@b.cl", null).size());
        assertTrue(solicitudService.buscarSolicitudesPublicas(null, null).isEmpty());

        when(solicitudRepository.findById(99L)).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> solicitudService.obtenerPorId(99L));
    }
}