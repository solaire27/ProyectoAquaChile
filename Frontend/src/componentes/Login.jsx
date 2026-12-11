import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import LogoAquaChile from './LogoAquaChile';
import './Login.css';

const CUENTAS_ENTRA_SIMULADAS = [
  {
    id: 101,
    nombre: 'Camila Soto',
    correo: 'camila.soto@aquachile.com',
    rol: 'PSICOLOGO',
    cargo: 'Psicóloga de Selección'
  },
  {
    id: 102,
    nombre: 'Carlos Mendoza',
    correo: 'carlos.mendoza@aquachile.com',
    rol: 'ADMIN',
    cargo: 'Administrador RRHH'
  },
  {
    id: 103,
    nombre: 'Valeria Muñoz',
    correo: 'valeria.munoz@aquachile.com',
    rol: 'ANALISTA',
    cargo: 'Analista de Reclutamiento'
  },
  {
    id: 104,
    nombre: 'Roberto Fernández',
    correo: 'roberto.fernandez@aquachile.com',
    rol: 'JEFATURA',
    cargo: 'Jefatura de Área (Solo consulta)'
  }
];

const IconoMicrosoft = () => (
  <svg width="18" height="18" viewBox="0 0 21 21" aria-hidden="true">
    <rect x="1" y="1" width="9" height="9" fill="#f25022" />
    <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
    <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
    <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
  </svg>
);

export default function Login({ alAutenticar }) {
  const [credenciales, setCredenciales] = useState({
    correo: '',
    password: ''
  });
  const [erroresCampos, setErroresCampos] = useState({
    correo: '',
    password: ''
  });
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  // Estados para Microsoft Entra ID (simulado)
  const [entraModalOpen, setEntraModalOpen] = useState(false);
  const [correoEntraCustom, setCorreoEntraCustom] = useState('');
  const [rolEntraCustom, setRolEntraCustom] = useState('PSICOLOGO');
  const [errorEntra, setErrorEntra] = useState('');
  const [cargandoEntra, setCargandoEntra] = useState(false);

  const navigate = useNavigate();

  const manejarCambio = (e) => {
    const { name, value } = e.target;
    setCredenciales(prev => ({
      ...prev,
      [name]: value
    }));
    if (erroresCampos[name]) {
      setErroresCampos(prev => ({ ...prev, [name]: '' }));
    }
  };

  const validarFormulario = () => {
    const nuevosErrores = { correo: '', password: '' };
    const correoLimpio = credenciales.correo.trim();

    if (!correoLimpio) {
      nuevosErrores.correo = 'El correo institucional es obligatorio.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoLimpio)) {
      nuevosErrores.correo = 'Ingresa un correo electrónico válido.';
    }

    if (!credenciales.password || !credenciales.password.trim()) {
      nuevosErrores.password = 'La contraseña es obligatoria.';
    }

    setErroresCampos(nuevosErrores);
    return !nuevosErrores.correo && !nuevosErrores.password;
  };

  const manejarSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!validarFormulario()) {
      return;
    }

    setCargando(true);

    try {
      const response = await api.post('/auth/login', {
        correo: credenciales.correo,
        password: credenciales.password
      });

      const { token, id, nombre, correo, rol } = response.data;

      localStorage.setItem('token', token);
      const usuarioData = { id, nombre, correo, rol };
      localStorage.setItem('usuario', JSON.stringify(usuarioData));

      alAutenticar(usuarioData);
      navigate('/dashboard');
    } catch (err) {
      console.error(err);
      setError('Credenciales inválidas o servidor no disponible.');
    } finally {
      setCargando(false);
    }
  };

  const completarSesionEntraId = async (cuenta) => {
    setError('');
    setErrorEntra('');
    setCargandoEntra(true);

    try {
      // Intenta intercambio corporativo con el backend si el endpoint está disponible
      const response = await api.post('/auth/entra-id', {
        correo: cuenta.correo,
        nombre: cuenta.nombre,
        rol: cuenta.rol,
        tenant: 'aquachile.onmicrosoft.com'
      });

      if (response?.data?.token) {
        const { token, id, nombre, correo, rol } = response.data;
        const usuarioData = { id, nombre, correo, rol, proveedorAuth: 'MICROSOFT_ENTRA_ID' };
        localStorage.setItem('token', token);
        localStorage.setItem('usuario', JSON.stringify(usuarioData));
        setEntraModalOpen(false);
        alAutenticar(usuarioData);
        navigate('/dashboard');
        return;
      }
    } catch {
      // Continúa con el token SSO simulado del tenant corporativo AquaChile
    }

    const tokenSimulado = `entra-id-sso-${cuenta.rol.toLowerCase()}-${Date.now()}`;
    const usuarioData = {
      id: cuenta.id,
      nombre: cuenta.nombre,
      correo: cuenta.correo,
      rol: cuenta.rol,
      proveedorAuth: 'MICROSOFT_ENTRA_ID'
    };

    localStorage.setItem('token', tokenSimulado);
    localStorage.setItem('usuario', JSON.stringify(usuarioData));
    setCargandoEntra(false);
    setEntraModalOpen(false);
    alAutenticar(usuarioData);
    navigate('/dashboard');
  };

  const manejarLoginEntraCustom = async (e) => {
    e.preventDefault();
    const correoLimpio = correoEntraCustom.trim().toLowerCase();

    if (!correoLimpio) {
      setErrorEntra('Ingresa tu correo corporativo de Microsoft Entra ID.');
      return;
    }
    if (!correoLimpio.endsWith('@aquachile.com')) {
      setErrorEntra('Solo se permiten cuentas del tenant @aquachile.com.');
      return;
    }

    const parteLocal = correoLimpio.split('@')[0];
    const nombreFormateado = parteLocal
      .split(/[._-]+/)
      .filter(Boolean)
      .map(p => p.charAt(0).toUpperCase() + p.slice(1))
      .join(' ') || 'Usuario AquaChile';

    await completarSesionEntraId({
      id: 199,
      nombre: nombreFormateado,
      correo: correoLimpio,
      rol: rolEntraCustom
    });
  };

  return (
    <div className="contenedor-login">
      <Link to="/" style={{
        position: 'absolute',
        top: '30px',
        left: '40px',
        color: '#f8fafc',
        textDecoration: 'none',
        fontSize: '15px',
        fontWeight: '500',
        opacity: '0.8'
      }}>
        ← Volver al Inicio
      </Link>

      <div className="tarjeta-login">
        <div className="login-header">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
            <LogoAquaChile conCaja cajaSize={48} size={26} />
          </div>
          <div className="logo-badge">AquaChile</div>
          <h2>Portal Psicolaboral</h2>
          <p>Ingresa con tus credenciales de evaluador</p>
        </div>

        {error && <div className="alerta-error-dark">{error}</div>}

        <form onSubmit={manejarSubmit} noValidate>
          <div className="grupo-input-dark">
            <label htmlFor="login-correo">Correo Institucional</label>
            <input
              id="login-correo"
              type="email"
              name="correo"
              placeholder="ejemplo@aquachile.com"
              value={credenciales.correo}
              onChange={manejarCambio}
              aria-invalid={Boolean(erroresCampos.correo)}
            />
            {erroresCampos.correo && (
              <span
                role="alert"
                style={{
                  display: 'block',
                  color: '#fca5a5',
                  fontSize: '12px',
                  marginTop: '5px'
                }}
              >
                {erroresCampos.correo}
              </span>
            )}
          </div>

          <div className="grupo-input-dark">
            <label htmlFor="login-password">Contraseña</label>
            <input
              id="login-password"
              type="password"
              name="password"
              placeholder="••••••••"
              value={credenciales.password}
              onChange={manejarCambio}
              aria-invalid={Boolean(erroresCampos.password)}
            />
            {erroresCampos.password && (
              <span
                role="alert"
                style={{
                  display: 'block',
                  color: '#fca5a5',
                  fontSize: '12px',
                  marginTop: '5px'
                }}
              >
                {erroresCampos.password}
              </span>
            )}
          </div>

          <button type="submit" className="boton-login" disabled={cargando}>
            {cargando ? 'Iniciando Sesión...' : 'Ingresar al Sistema'}
          </button>
        </form>

        {/* SEPARADOR SSO CORPORATIVO */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            margin: '18px 0 14px 0',
            color: '#64748b',
            fontSize: '12px'
          }}
        >
          <span style={{ flex: 1, height: '1px', backgroundColor: 'rgba(148, 163, 184, 0.22)' }} />
          <span>o acceso único corporativo</span>
          <span style={{ flex: 1, height: '1px', backgroundColor: 'rgba(148, 163, 184, 0.22)' }} />
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorEntra('');
            setEntraModalOpen(true);
          }}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            padding: '11px 16px',
            borderRadius: '10px',
            border: '1px solid rgba(148, 163, 184, 0.35)',
            backgroundColor: 'rgba(15, 23, 42, 0.85)',
            color: '#f8fafc',
            fontSize: '14px',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          <IconoMicrosoft />
          <span>Continuar con Microsoft Entra ID</span>
        </button>
      </div>

      {/* MODAL SIMULADO DE MICROSOFT ENTRA ID (SSO AQUACHILE) */}
      {entraModalOpen && (
        <div
          onClick={() => setEntraModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(2, 6, 23, 0.78)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 1000
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="entra-modal-title"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '450px',
              backgroundColor: '#0f172a',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              borderRadius: '14px',
              padding: '24px',
              color: '#f8fafc',
              boxShadow: '0 24px 48px rgba(0, 0, 0, 0.55)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <IconoMicrosoft />
                <div>
                  <h3 id="entra-modal-title" style={{ margin: 0, fontSize: '17px' }}>
                    Microsoft Entra ID
                  </h3>
                  <span style={{ fontSize: '12px', color: '#38bdf8' }}>
                    Tenant: aquachile.onmicrosoft.com (SSO Simulado)
                  </span>
                </div>
              </div>

              <button
                type="button"
                aria-label="Cerrar ventana Microsoft Entra ID"
                onClick={() => setEntraModalOpen(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94a3b8',
                  fontSize: '18px',
                  cursor: 'pointer'
                }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: '13px', color: '#cbd5e1', marginTop: 0, marginBottom: '14px' }}>
              Selecciona una cuenta corporativa vinculada de <strong>AquaChile</strong> para iniciar sesión con Single Sign-On:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
              {CUENTAS_ENTRA_SIMULADAS.map((cuenta) => (
                <button
                  key={cuenta.correo}
                  type="button"
                  disabled={cargandoEntra}
                  onClick={() => completarSesionEntraId(cuenta)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid rgba(148, 163, 184, 0.25)',
                    backgroundColor: 'rgba(30, 41, 59, 0.75)',
                    color: '#f8fafc',
                    cursor: 'pointer'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13.5px' }}>{cuenta.nombre}</div>
                    <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                      {cuenta.correo} · {cuenta.cargo}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      backgroundColor: 'rgba(56, 189, 248, 0.16)',
                      color: '#7dd3fc',
                      border: '1px solid rgba(56, 189, 248, 0.35)'
                    }}
                  >
                    {cuenta.rol}
                  </span>
                </button>
              ))}
            </div>

            <form
              onSubmit={manejarLoginEntraCustom}
              noValidate
              style={{
                borderTop: '1px solid rgba(148, 163, 184, 0.2)',
                paddingTop: '14px'
              }}
            >
              <label
                htmlFor="entra-correo-custom"
                style={{ display: 'block', fontSize: '12px', color: '#cbd5e1', marginBottom: '6px' }}
              >
                O ingresa otra cuenta @aquachile.com
              </label>

              <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                <input
                  id="entra-correo-custom"
                  type="email"
                  placeholder="nombre.apellido@aquachile.com"
                  value={correoEntraCustom}
                  onChange={(e) => {
                    setCorreoEntraCustom(e.target.value);
                    if (errorEntra) setErrorEntra('');
                  }}
                  style={{
                    flex: 1,
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    backgroundColor: '#1e293b',
                    color: '#f8fafc',
                    fontSize: '13px'
                  }}
                />
                <select
                  aria-label="Rol simulado Entra ID"
                  value={rolEntraCustom}
                  onChange={(e) => setRolEntraCustom(e.target.value)}
                  style={{
                    padding: '8px',
                    borderRadius: '8px',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    backgroundColor: '#1e293b',
                    color: '#f8fafc',
                    fontSize: '12.5px'
                  }}
                >
                  <option value="PSICOLOGO">PSICOLOGO</option>
                  <option value="ADMIN">ADMIN</option>
                  <option value="ANALISTA">ANALISTA</option>
                  <option value="JEFATURA">JEFATURA</option>
                </select>
              </div>

              {errorEntra && (
                <div
                  role="alert"
                  style={{ color: '#fca5a5', fontSize: '12px', marginBottom: '8px' }}
                >
                  {errorEntra}
                </div>
              )}

              <button
                type="submit"
                disabled={cargandoEntra}
                className="boton-login"
                style={{ marginTop: '4px', padding: '10px' }}
              >
                {cargandoEntra ? 'Autenticando con Entra ID...' : 'Iniciar sesión con cuenta corporativa'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}