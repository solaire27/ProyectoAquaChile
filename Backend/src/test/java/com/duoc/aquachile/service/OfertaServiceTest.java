package com.duoc.aquachile.service;

import com.duoc.aquachile.dto.OfertaRequestDTO;
import com.duoc.aquachile.exception.ResourceNotFoundException;
import com.duoc.aquachile.model.Oferta;
import com.duoc.aquachile.repository.OfertaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OfertaServiceTest {

    @Mock
    private OfertaRepository ofertaRepository;

    @InjectMocks
    private OfertaService ofertaService;

    private OfertaRequestDTO dto;

    @BeforeEach
    void setUp() {
        dto = new OfertaRequestDTO();
        dto.setTituloCargo("Ingeniero de Procesos");
        dto.setFamiliaCargo("Operaciones");
        dto.setUbicacion("Puerto Montt");
        dto.setModalidad("Presencial");
        dto.setDescripcion("Gestión de planta");
        dto.setFuncionesPrincipales("Supervisión");
        dto.setRequisitos("Título profesional");
        dto.setBeneficios("Seguro complementario");
        dto.setRangoSalarial("$1.500.000 - $1.800.000");
        dto.setCuposDisponibles(3);
    }

    @Test
    void crearOferta_CuposPositivos_GuardaCorrectamente() {
        when(ofertaRepository.save(any(Oferta.class))).thenAnswer(inv -> inv.getArgument(0));

        Oferta oferta = ofertaService.crearOferta(dto);

        assertEquals("Ingeniero de Procesos", oferta.getTituloCargo());
        assertEquals(3, oferta.getCuposDisponibles());
    }

    @Test
    void crearOferta_CuposCero_DesactivaOferta() {
        dto.setCuposDisponibles(0);
        when(ofertaRepository.save(any(Oferta.class))).thenAnswer(inv -> inv.getArgument(0));

        Oferta oferta = ofertaService.crearOferta(dto);

        assertFalse(oferta.getEstadoActivo());
    }

    @Test
    void obtenerTodasYActivas_RetornaListas() {
        when(ofertaRepository.findAll()).thenReturn(List.of(new Oferta(), new Oferta()));
        when(ofertaRepository.findByEstadoActivoTrue()).thenReturn(List.of(new Oferta()));

        assertEquals(2, ofertaService.obtenerTodas().size());
        assertEquals(1, ofertaService.obtenerActivas().size());
    }

    @Test
    void actualizarOferta_ExitosoYNoEncontrado() {
        Oferta existente = new Oferta();
        existente.setId(1L);
        when(ofertaRepository.findById(1L)).thenReturn(Optional.of(existente));
        when(ofertaRepository.save(any(Oferta.class))).thenAnswer(inv -> inv.getArgument(0));

        Oferta res = ofertaService.actualizarOferta(1L, dto);
        assertEquals("Puerto Montt", res.getUbicacion());

        when(ofertaRepository.findById(99L)).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> ofertaService.actualizarOferta(99L, dto));
    }

    @Test
    void cambiarEstado_Y_EliminarOferta() {
        Oferta existente = new Oferta();
        existente.setId(1L);
        existente.setEstadoActivo(true);
        when(ofertaRepository.findById(1L)).thenReturn(Optional.of(existente));
        when(ofertaRepository.save(any(Oferta.class))).thenAnswer(inv -> inv.getArgument(0));

        Oferta desactivada = ofertaService.cambiarEstado(1L, false);
        assertFalse(desactivada.getEstadoActivo());

        ofertaService.eliminarOferta(1L);
        verify(ofertaRepository).delete(existente);

        when(ofertaRepository.findById(99L)).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> ofertaService.cambiarEstado(99L, true));
        assertThrows(ResourceNotFoundException.class, () -> ofertaService.eliminarOferta(99L));
    }
}