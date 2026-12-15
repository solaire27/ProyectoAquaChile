# Portal de Selección y Evaluaciones Psicolaborales — AquaChile (MVP)

Plataforma web Full Stack desarrollada para centralizar y modernizar el proceso de reclutamiento y evaluación psicolaboral de **AquaChile**. Integra un **portal público** para la exploración de vacantes, postulación con CV en PDF y seguimiento en tiempo real, junto a un **panel interno** con tablero Kanban, agendamiento de entrevistas con Google Calendar y enlace de Google Meet real (más `.ics` de respaldo), carpeta privada del postulante, análisis orientativo de currículums mediante Inteligencia Artificial y métricas de gestión por rol.

- **URL de Producción (Railway):** https://proyectoaquachile-production.up.railway.app/
- **Documentación API (Swagger UI):** https://proyectoaquachile-production.up.railway.app/swagger-ui/index.html

---

## Funcionalidades Principales

### Portal Público (Candidatos)
- **Inicio e Institucional (`/` y `/sobre-nosotros`):** Presentación corporativa, presencia productiva en 5 regiones del sur de Chile, cadena operativa y mapa interactivo de sedes comerciales.
- **Catálogo de Ofertas (`/cargos`):** Buscador por palabra clave, filtros por familia de cargo (*Operativo, Administrativo, Jefatura, Gerencia, TI*) y modal de detalle con preselección directa al formulario.
- **Postulación en Línea (`/postular`):** Validación de RUT, correo, teléfono y adjunto PDF (máx. 5 MB), carga privada en Supabase Storage y correo de confirmación con código `#SOL-X`.
- **Seguimiento (`/estado`):** Consulta de avance por RUT/nombre y correo mediante línea de progreso de 4 etapas.

### Panel Interno (`/dashboard/*`)
Control de acceso Stateless con JWT y 4 perfiles (`ADMIN`, `PSICOLOGO`, `ANALISTA`, `JEFATURA` solo lectura) e inicio de sesión simulado con Microsoft Entra ID para correos `@aquachile.cl`:
- **Resumen y Métricas (`/dashboard`):** KPIs globales, embudo de etapas, tabla de *Actividad Reciente* y rendimiento individual del equipo de psicólogos.
- **Nueva Postulación (`/dashboard/nueva-postulacion`):** Registro manual de candidatos (*ADMIN* y *ANALISTA*) hacia la bandeja compartida.
- **Bandeja sin Asignar (`/dashboard/bandeja`):** Cola de postulaciones activas para que los evaluadores tomen casos hacia su tablero.
- **Tablero Kanban (`/dashboard/kanban`):** Gestión visual Drag & Drop, filtro por psicólogo (*ADMIN*/*ANALISTA*), modo solo lectura (*ANALISTA*), agendamiento obligatorio al pasar a *En Evaluación Psicológica* y *Zona de Cierre*.
- **Archivo de Finalizadas (`/dashboard/finalizadas`):** Historial inmutable de procesos cerrados con dictamen final, puntaje de IA y exportación de ficha PDF.
- **Agenda de Entrevistas (`/dashboard/calendario`):** Calendario mensual, envío de invitaciones/reprogramaciones con archivo `.ics` y enlace directo a Google Calendar.
- **Directorio de Candidatos (`/dashboard/candidatos`):** Búsqueda histórica con filtros por estado, fecha y área, y edición de antecedentes.
- **Administración (`/dashboard/ofertas` y `/dashboard/equipo`):** Gestión completa de vacantes con estados `BORRADOR`/`PUBLICADA`/`CERRADA` (descuento automático de cupos al aprobar candidatos) y cuentas de usuario (*ADMIN*).

---

## Stack Tecnológico

| Capa | Tecnologías |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, React Router DOM 7, Axios, React Icons, CSS Puro Modular, HTML5 Drag & Drop |
| **Backend** | Java 21, Spring Boot 3.3.5, Spring Security, JWT (JJWT), Spring Data JPA, Spring Retry, Apache PDFBox, SpringDoc OpenAPI |
| **Base de Datos y Storage** | PostgreSQL en Supabase + Supabase Storage (bucket privado `cv_candidatos`) |
| **Servicios Externos** | OpenRouter API (evaluación asíncrona de CVs con fallback multimodelo), Resend API (correos transaccionales + `.ics`; registro en `envio_correo`) y Google Calendar API (eventos con Meet) |
| **Testing** | JUnit 5, Mockito, JaCoCo (Backend) · Vitest, React Testing Library, V8 Coverage (Frontend) |
| **Despliegue** | Docker multi-etapa (3 fases), GitHub Actions y Railway |

---

## Estructura del Repositorio

```text
ProyectoAquaChile/
├── Backend/                 # API REST Spring Boot (Java 21 + Maven)
│   ├── .env.example         # Plantilla de variables de entorno
│   └── src/                 # Código fuente, prompts_cv.json y 35 clases de test
├── Frontend/                # SPA React 19 + Vite
│   └── src/                 # Componentes, servicios, utilidades y 22 suites de test
├── supabase/migrations/     # Scripts SQL del esquema final y bucket de Storage
├── docs/coverage-backend/   # Reporte HTML de cobertura JaCoCo
├── Dockerfile               # Build multi-etapa unificado (Node 20 → Maven → JRE 21)
└── .github/workflows/       # Pipeline CI/CD (deploy.yml)
```

---

## Ejecución en Entorno Local

### 1. Configurar variables de entorno
Copia `Backend/.env.example` como referencia y define las variables requeridas en tu entorno local o IDE:

Todas las variables están documentadas en `Backend/.env.example`. Las obligatorias para levantar el sistema completo son:

| Variable | Uso |
| :--- | :--- |
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | PostgreSQL en Supabase |
| `JWT_SECRET` | Firma de tokens (mínimo 32 caracteres) |
| `SUPABASE_URL`, `SUPABASE_KEY` | Storage privado (CV, informe y anotaciones) |
| `OPENROUTER_API_KEY` | Análisis orientativo de CV con IA |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Correos transaccionales |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` | Google Calendar + Meet (si faltan, se envía solo el `.ics`) |
| `FRONTEND_URL`, `PORT` | CORS y puerto |

Opcionales (tienen valor por defecto): `CARPETA_MAX_MB` (10), `ENTRA_SIMULADO_HABILITADO` (true), `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `RESEND_REDIRECCION_INTERNOS`, `GOOGLE_CALENDAR_ID`, `GOOGLE_CALENDAR_SEND_UPDATES`, `PLAZO_DIAS_NUEVA_POSTULACION` (2), `PLAZO_DIAS_PENDIENTE` (5), `PLAZO_DIAS_EN_PROCESO` (7), `DEMO_JEFATURA_CORREO`, `DEMO_JEFATURA_PASSWORD` (si está vacía no se crea el usuario JEFATURA demo).

> Limitaciones conocidas: Resend en modo sandbox solo entrega al correo dueño de la cuenta; el login Entra ID es una simulación académica (id_token RS256 propio con claims de Entra, solo `@aquachile.cl` registrados).

### 2. Levantar Backend y Frontend (modo desarrollo)

```bash
# Terminal 1 — Backend (http://localhost:8080)
cd Backend
./mvnw spring-boot:run

# Terminal 2 — Frontend (http://localhost:5173 con proxy /api -> :8080)
cd Frontend
npm install
npm run dev
```

### 3. Ejecución con Docker (contenedor unificado)

```bash
docker build -t aquachile-portal .
docker run -p 8080:8080 --env-file Backend/.env aquachile-portal
```

---

## Pruebas y Cobertura

### Backend (JUnit 5 + Mockito + JaCoCo)

```bash
cd Backend
./mvnw test
```

- **35 clases de pruebas, 169 tests**
- **Cobertura global:** **94,2%** de instrucciones (7.614/8.079) y **95,8%** de líneas (1.604/1.674) — reporte disponible en `docs/coverage-backend/index.html`.

### Frontend (Vitest + React Testing Library + V8)

```bash
cd Frontend
npm run test
npm run coverage
```

- **22 archivos de pruebas, 122 tests**
- **Cobertura global:** **86,3%** de líneas, **84,6%** de sentencias, **79,4%** de funciones y **76,5%** de ramas.

---

## Despliegue

`main` se despliega en Railway con el `Dockerfile` multi-etapa (Node 20 → Maven + Temurin 21 → JRE 21); el frontend compilado se sirve desde Spring Boot. Las variables de entorno se configuran en Railway (nunca en el repositorio) y el esquema se versiona en `supabase/migrations/`. Swagger UI: `/swagger-ui/index.html`.

## Cuentas de prueba

Usar cuentas ficticias propias de la demo (ADMIN, PSICOLOGO, ANALISTA, JEFATURA `jefatura@aquachile.cl` con la clave definida en `DEMO_JEFATURA_PASSWORD`). No se publican credenciales en este repositorio.

## Equipo de Desarrollo

Proyecto académico desarrollado para la asignatura **DSY1104 Full Stack II — Duoc UC, Sede Puerto Montt**:

- **Darithza Cárdenas** — Base de Datos, Testing y DevOps
- **Amador Suárez** — Desarrollo Frontend
- **Matías Wenger** — Desarrollo Backend e Integraciones
