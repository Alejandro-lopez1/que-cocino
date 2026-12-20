# ¿Qué cocino?

Aplicación web que genera recetas a partir de los ingredientes disponibles.

El usuario ingresa ingredientes y define sus preferencias. La aplicación genera tres recetas adaptadas a esos criterios.

🌐 **Aplicación:** https://que-cocino.pages.dev

## Funcionalidades
- Generación de tres recetas por consulta.
- Validación de ingredientes ingresados.
- Selección del tiempo de preparación.
- Configuración de porciones.
- Selección del nivel de dificultad.
- Aplicación de restricciones alimentarias.
- Historial de recetas almacenado en el navegador.

---

## Tecnologías
- React
- JavaScript
- Vite
- Supabase Edge Functions
- TypeScript
- Groq API
- `openai/gpt-oss-20b`
- localStorage
- Cloudflare Pages

---

## Arquitectura
La aplicación utiliza una función serverless de Supabase.
La función `generate-recipes` procesa las solicitudes.
La generación utiliza la API de Groq y el modelo `openai/gpt-oss-20b`.
La función valida los ingredientes y las preferencias.
La respuesta contiene tres recetas estructuradas.
El historial se almacena localmente mediante `localStorage`.

---

## Configuración

### Requisitos
- Node.js
- npm
- Cuenta de Supabase
- API Key de Groq

### Instalación

```bash
git clone https://github.com/Alejandro-lopez1/que-cocino.git
cd que-cocino
npm install
npm run dev
