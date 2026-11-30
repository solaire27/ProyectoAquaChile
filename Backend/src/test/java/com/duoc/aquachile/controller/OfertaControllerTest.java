package com.duoc.aquachile.controller;

import com.duoc.aquachile.dto.OfertaRequestDTO;
import com.duoc.aquachile.model.Oferta;
import com.duoc.aquachile.service.OfertaService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OfertaControllerTest {

    @Mock private OfertaService ofertaService;

    @InjectMocks
    private OfertaController ofertaController;

    @Test
    void listarActivasPublicas_Y_ListarTodas() {
        when(ofertaService.obtenerActivas()).thenReturn(List.of(new Oferta()));
        when(ofertaService.obtenerTodas()).thenReturn(List.of(new Oferta(), new Oferta()));

        assertEquals(1, ofertaController.listarActivasPublicas().getBody().size());
        assertEquals(2, ofertaController.listarTodas().getBody().size());
    }

    @Test
    void crear_Actualizar_CambiarEstado_YEliminar() {
        OfertaRequestDTO dto = new OfertaRequestDTO();
        Oferta oferta = new Oferta();
        oferta.setId(1L);

        when(ofertaService.crearOferta(dto)).thenReturn(oferta);
        when(ofertaService.actualizarOferta(1L, dto)).thenReturn(oferta);
        when(ofertaService.cambiarEstado(1L, false)).thenReturn(oferta);

        assertEquals(HttpStatus.CREATED, ofertaController.crear(dto).getStatusCode());
        assertEquals(HttpStatus.OK, ofertaController.actualizar(1L, dto).getStatusCode());
        assertEquals(HttpStatus.OK, ofertaController.cambiarEstado(1L, false).getStatusCode());
        assertEquals(HttpStatus.NO_CONTENT, ofertaController.eliminar(1L).getStatusCode());
        verify(ofertaService).eliminarOferta(1L);
    }
}