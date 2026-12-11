# GeoVisor Antioquia

Visualizador meteorológico interactivo (dark GIS) para el monitoreo en tiempo real y pronóstico horario de precipitaciones y reflectividad de radar (dBZ) en el Valle de Aburrá y el Oriente Antioqueño, Colombia. Funciona 100 % con datos gratuitos de Open-Meteo sin API keys.

## Características

- **Radar continuo de precipitación (Canvas + dBZ):** Campo orgánico de reflectividad estilo SIATA renderizado sobre mapa interactivo Leaflet con escala cromática continua (10–80 dBZ), leyenda inferior colapsable, anillos de rango de la antena radar en Santa Elena y control de opacidad.
- **Línea de tiempo interactiva (+12 horas):** Control deslizante y reproducción animada hora a hora (`Ahora` hasta `+12 h` en zona horaria `America/Bogota`) con retorno rápido a condiciones en vivo.
- **Consulta optimizada y caché inteligente:** Una sola petición ligera a Open-Meteo para los 18 municipios (10 variables horarias para 13 horas), caché en `localStorage` y auto-refresco silencioso cada 15 minutos con enfriamiento de 60 segundos en el refresco manual y respaldo automático con el último reporte guardado.
- **10 variables meteorológicas por municipio:** Temperatura, sensación térmica, humedad relativa, precipitación (mm/h y dBZ), probabilidad de lluvia, estado del cielo estándar WMO con ícono SVG, velocidad y dirección cardinal del viento, nubosidad e índice UV, además de cuadrícula compacta de próximas 6 horas en el popup.
- **Monitoreo de 18 municipios:**
  - *Valle de Aburrá (10):* Medellín, Bello, Itagüí, Envigado, Sabaneta, Caldas, La Estrella, Copacabana, Girardota y Barbosa.
  - *Oriente Antioqueño (8):* Rionegro, La Ceja, Marinilla, Guarne, El Carmen de Viboral, El Retiro, El Santuario y San Vicente Ferrer.
- **Panel lateral inteligente:** Buscador instantáneo, filtros por región y lluvia activa (`Lloviendo (N)`), ordenamiento por lluvia, alfabético (`A–Z`) o temperatura, y municipios favoritos fijados en `localStorage`.
- **5 mapas base sin API key:** Esri Dark Gray, Esri Light Gray, OpenStreetMap, Satélite Esri World y OpenTopoMap, más gestión automática de colisiones de etiquetas y geolocalización GPS bajo demanda.
- **Aplicación Web Progresiva (PWA):** Instalable en pantalla de inicio en Android e iOS con `manifest.json`, íconos adaptables y Service Worker con estrategia Network-First.

## Tecnologías

- **Vite** + **TypeScript**
- **Leaflet** + **HTML5 Canvas**
- **Open-Meteo API** (gratuita, sin API keys)
- **Tailwind CSS**

## Instalación y desarrollo local

```bash
# Clonar el repositorio
git clone https://github.com/Tavo-bat/GeoVisor.git
cd GeoVisor

# Instalar dependencias
npm install

# Iniciar servidor de desarrollo
npm run dev

# Verificar tipos TypeScript
npx tsc --noEmit

# Compilar para producción
npm run build
```
