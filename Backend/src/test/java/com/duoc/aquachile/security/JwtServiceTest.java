package com.duoc.aquachile.security;

import com.duoc.aquachile.model.RolUsuario;
import com.duoc.aquachile.model.Usuario;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceTest {

    @Test
    void generarToken_RetornaJwtValido() {
        JwtService jwtService = new JwtService();
        Usuario u = new Usuario();
        u.setCorreo("admin@aquachile.cl");
        u.setRol(RolUsuario.ADMIN);

        String token = jwtService.generarToken(u);

        assertNotNull(token);
        assertEquals(3, token.split("\\.").length);
    }
}