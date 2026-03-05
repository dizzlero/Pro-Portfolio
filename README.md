# PORTFOLIO.PRO V2 — Pedro Larraín

Dashboard avanzado de inversiones con Risk Lab, Monte Carlo, Macro y Señales Técnicas.

## Estructura del Proyecto

```
portfolio-v2-vercel/
├── index.html          ← Frontend completo (HTML + CSS + JS)
├── package.json        ← Configuración del proyecto
├── vercel.json         ← Configuración de Vercel (rutas + cron)
├── .gitignore          ← Archivos ignorados por Git
├── data/
│   └── portfolio.json  ← Datos del portafolio
├── api/
│   ├── portfolio.js    ← API GET/POST para leer/actualizar datos
│   └── cron.js         ← Actualización automática de precios (lun-vie 8AM Chile)
└── README.md           ← Este archivo
```

## Cómo hacer Deploy en Vercel (paso a paso)

### Opción A: Subir directo desde GitHub (recomendado)

1. **Sube la carpeta a GitHub:**
   - Ve a [github.com](https://github.com) → botón verde "New" (nuevo repositorio)
   - Ponle nombre: `portfolio-v2-pro`
   - Déjalo en "Public" o "Private" (como prefieras)
   - Click en "Create repository"
   - En la página siguiente, click en "uploading an existing file"
   - Arrastra TODOS los archivos de esta carpeta ahí
   - Click en "Commit changes"

2. **Conecta con Vercel:**
   - Ve a [vercel.com](https://vercel.com) y haz login con tu cuenta de GitHub
   - Click en "Add New..." → "Project"
   - Busca el repositorio `portfolio-v2-pro` y click en "Import"
   - En "Environment Variables" agrega:
     - `API_SECRET` → pon una contraseña secreta (ej: `miClaveSecreta123`)
     - `CRON_SECRET` → pon otra contraseña (ej: `cronSecret456`)
   - Click en "Deploy"
   - ¡Listo! En 1-2 minutos tendrás tu URL (ej: `portfolio-v2-pro.vercel.app`)

### Opción B: Subir con Vercel CLI (desde terminal)

```bash
# 1. Instalar Vercel CLI (solo la primera vez)
npm install -g vercel

# 2. Ir a la carpeta del proyecto
cd portfolio-v2-vercel

# 3. Login en Vercel
vercel login

# 4. Deploy
vercel

# 5. Configurar variables de entorno en vercel.com → Settings → Environment Variables
```

## Variables de Entorno Necesarias

| Variable      | Para qué sirve                                      | Ejemplo           |
|---------------|----------------------------------------------------|--------------------|
| `API_SECRET`  | Protege el endpoint POST de actualización manual   | `miClaveSecreta123`|
| `CRON_SECRET` | Vercel lo usa para autenticar el cron job           | `cronSecret456`    |

## Funcionalidades V2

- **Resumen**: Patrimonio total, Sharpe, Max Drawdown, indicadores de salud
- **Posiciones**: Todas las corredoras con Beta por posición
- **Gráficas**: Evolución, benchmark, radar, drawdown histórico
- **Analistas**: Consenso con barras de convicción
- **Risk Lab** (NUEVO): VaR, CVaR, Sharpe/Sortino, matriz de correlación, contribución al riesgo
- **Simulador** (NUEVO): Monte Carlo 10,000 paths, rebalanceo what-if, escenarios bull/base/bear
- **Macro** (NUEVO): Tasas, sensibilidad USD/CLP, impacto en TMF, calendario macro
- **Señales** (NUEVO): RSI, medias móviles, tax-loss harvesting, señal compuesta
- **Sizing** (NUEVO): Kelly Criterion, sizing por riesgo, análisis de sizing actual
- **Asesor IA**: Chatbot Claude con búsqueda web y contexto del portafolio

## Cron Job

El cron se ejecuta automáticamente de lunes a viernes a las 8:00 AM hora Chile (11:00 UTC).
Actualiza precios desde Yahoo Finance y recalcula métricas de riesgo.
