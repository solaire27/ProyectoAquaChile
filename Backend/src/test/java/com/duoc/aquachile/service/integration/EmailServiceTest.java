package com.duoc.aquachile.service.integration;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDateTime;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EmailServiceTest {

    @Mock
    private RestTemplate restTemplate;

    private EmailService emailService;

    @BeforeEach
    void setUp() {
        emailService = new EmailService();
        ReflectionTestUtils.setField(emailService, "restTemplate", restTemplate);
        ReflectionTestUtils.setField(emailService, "resendApiKey", "re_test_123456");
        ReflectionTestUtils.setField(emailService, "fromEmail", "AquaChile <onboarding@resend.dev>");
    }

    @Test
    void enviarConfirmacionPostulacion_Exitoso() {
        when(restTemplate.postForEntity(anyString(), any(HttpEntity.class), eq(String.class)))
                .thenReturn(new ResponseEntity<>("{\"id\":\"msg_1\"}", HttpStatus.OK));

        emailService.enviarConfirmacionPostulacion("candidato@test.cl", "María López", "Buzo Comercial", 15L);

        verify(restTemplate, times(1)).postForEntity(anyString(), any(HttpEntity.class), eq(String.class));
    }

    @Test
    void enviarConfirmacionPostulacion_SinApiKeyODestino_NoLlamaApi() {
        ReflectionTestUtils.setField(emailService, "resendApiKey", "");
        emailService.enviarConfirmacionPostulacion("candidato@test.cl", "María", "Buzo", 1L);

        ReflectionTestUtils.setField(emailService, "resendApiKey", "re_test_123");
        emailService.enviarConfirmacionPostulacion("", "María", "Buzo", 1L);

        verifyNoInteractions(restTemplate);
    }

    @Test
    void enviarInvitacionEntrevista_NuevaYReprogramada_ConIcs() {
        when(restTemplate.postForEntity(anyString(), any(HttpEntity.class), eq(String.class)))
                .thenReturn(new ResponseEntity<>("{\"id\":\"msg_2\"}", HttpStatus.OK));

        LocalDateTime fecha = LocalDateTime.of(2026, 12, 10, 10, 30);

        // Invitación inicial
        emailService.enviarInvitacionEntrevista(
                "candidato@test.cl", "Carlos Ruiz", "Analista", "TI", 20L,
                fecha, 45, "Online (Google Meet)", "Link: https://meet.google.com/abc",
                false, "Dra. Ana", "ana@aquachile.cl"
        );

        // Reprogramación
        emailService.enviarInvitacionEntrevista(
                "candidato@test.cl", "Carlos Ruiz", "Analista", null, 20L,
                fecha.plusDays(1), null, null, null,
                true, null, null
        );

        verify(restTemplate, times(2)).postForEntity(anyString(), any(HttpEntity.class), eq(String.class));
    }

    @Test
    @SuppressWarnings("unchecked")
    void enviarInvitacionEntrevista_ConMeet_IncluyeEnlaceYSinIcs() {
        when(restTemplate.postForEntity(anyString(), any(HttpEntity.class), eq(String.class)))
                .thenReturn(new ResponseEntity<>("{\"id\":\"msg_3\"}", HttpStatus.OK));

        emailService.enviarInvitacionEntrevista(
                "candidato@test.cl", "Carlos Ruiz", "Analista", "TI", 20L,
                LocalDateTime.of(2026, 12, 10, 10, 30), 45, null, null,
                false, "Dra. Ana", "ana@aquachile.cl", "https://meet.google.com/abc-defg-hij"
        );

        ArgumentCaptor<HttpEntity> captor = ArgumentCaptor.forClass(HttpEntity.class);
        verify(restTemplate).postForEntity(anyString(), captor.capture(), eq(String.class));
        Map<String, Object> body = (Map<String, Object>) captor.getValue().getBody();
        String html = (String) body.get("html");
        assertTrue(html.contains("https://meet.google.com/abc-defg-hij"));
        assertTrue(html.contains("Unirse a Google Meet"));
        assertFalse(html.contains("Agregar a Google Calendar"));
        assertFalse(body.containsKey("attachments"));
    }

    @Test
    void enviarCredencialesNuevoUsuario_ManejaExcepcionHttpSinCaer() {
        when(restTemplate.postForEntity(anyString(), any(HttpEntity.class), eq(String.class)))
                .thenThrow(new HttpClientErrorException(HttpStatus.BAD_REQUEST, "Invalid domain"));

        emailService.enviarCredencialesNuevoUsuario(
                "nuevo@test.cl", "Pedro", "pedro@aquachile.cl", "Temp1234", "ADMIN"
        );

        verify(restTemplate, times(1)).postForEntity(anyString(), any(HttpEntity.class), eq(String.class));
    }
}