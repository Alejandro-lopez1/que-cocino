
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-20b";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const recipeSchema = {
  type: "object",
  properties: {
    recipes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          time_minutes: { type: "integer" },
          difficulty: {
            type: "string",
            enum: ["Fácil", "Media", "Difícil"],
          },
          servings: { type: "integer" },
          ingredients: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                quantity: { type: "string" },
                available: { type: "boolean" },
              },
              required: ["name", "quantity", "available"],
              additionalProperties: false,
            },
          },
          steps: {
            type: "array",
            items: { type: "string" },
          },
          tips: { type: "string" },
        },
        required: [
          "title",
          "description",
          "time_minutes",
          "difficulty",
          "servings",
          "ingredients",
          "steps",
          "tips",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["recipes"],
  additionalProperties: false,
};

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function getGroqErrorCode(errorBody: string): string | undefined {
  try {
    const parsed = JSON.parse(errorBody);
    const code = parsed?.error?.code ?? parsed?.code;
    return typeof code === "string" ? code : undefined;
  } catch {
    return undefined;
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método no permitido." }, 405);
  }

  const apiKey = Deno.env.get("GROQ_API_KEY");

  if (!apiKey) {
    console.error("Falta configurar GROQ_API_KEY.");
    return jsonResponse({ error: "Servicio no configurado." }, 500);
  }

  try {
    const body = await req.json();

    const ingredients = Array.isArray(body.ingredients)
      ? [...new Set(
          body.ingredients
            .filter((item: unknown) => typeof item === "string")
            .map((item: string) => item.trim())
            .filter((item: string) => item.length > 0)
        )]
      : [];

    if (ingredients.length < 3 || ingredients.length > 10) {
      return jsonResponse({
        error: "Ingresá entre 3 y 10 ingredientes.",
      }, 400);
    }

    if (ingredients.some((item: string) => item.length > 60)) {
      return jsonResponse({
        error: "Cada ingrediente admite hasta 60 caracteres.",
      }, 400);
    }

    const preferences = body.preferences ?? {};

    const timeMinutes = [15, 30, 45, 60].includes(
      preferences.timeMinutes,
    ) ? preferences.timeMinutes : 30;

    const servings = Number.isInteger(preferences.servings) &&
      preferences.servings >= 1 &&
      preferences.servings <= 8
      ? preferences.servings
      : 2;

    const difficulty = ["Fácil", "Media", "Difícil"].includes(
      preferences.difficulty,
    ) ? preferences.difficulty : "Fácil";

    const restrictions = Array.isArray(preferences.restrictions)
      ? preferences.restrictions
          .filter((item: unknown) => typeof item === "string")
          .slice(0, 10)
      : [];

    const prompt = `
Generá exactamente tres recetas diferentes.

Ingredientes disponibles:
${ingredients.join(", ")}

Preferencias:
- Tiempo máximo: ${timeMinutes} minutos.
- Porciones: ${servings}.
- Dificultad: ${difficulty}.
- Restricciones alimentarias: ${restrictions.join(", ") || "Ninguna"}.

Instrucciones:
- Priorizá los ingredientes disponibles.
- Indicá cantidades para cada ingrediente.
- Marcá available=true si el usuario ya dispone del ingrediente.
- Marcá available=false si necesita conseguirlo.
- No supongas que existen ingredientes no informados.
- Permití ingredientes básicos solo si los identificás como faltantes.
- Respetá las restricciones alimentarias.
- Adaptá las recetas al tiempo máximo indicado.
- Escribí los pasos en español.
- Devolvé exclusivamente el JSON solicitado.
`;

    const MAX_GROQ_ATTEMPTS = 3;
    const RETRY_DELAY_MS = 300;

    for (let attempt = 1; attempt <= MAX_GROQ_ATTEMPTS; attempt += 1) {
      const groqResponse = await fetch(GROQ_API_URL, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            {
              role: "user",
              content: prompt,
            },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "recipes_response",
              strict: true,
              schema: recipeSchema,
            },
          },
          temperature: 0.6,
          max_completion_tokens: 3000,
        }),
      });

      if (!groqResponse.ok) {
        const errorBody = await groqResponse.text();
        const errorCode = getGroqErrorCode(errorBody);

        if (
          groqResponse.status === 400 &&
          errorCode === "json_validate_failed" &&
          attempt < MAX_GROQ_ATTEMPTS
        ) {
          const delayMs = RETRY_DELAY_MS * attempt;
          console.warn(
            "Groq json_validate_failed. Reintentando solicitud.",
            {
              attempt,
              maxAttempts: MAX_GROQ_ATTEMPTS,
              nextAttempt: attempt + 1,
              delayMs,
            },
          );
          await wait(delayMs);
          continue;
        }

        console.error("Error de Groq:", {
          attempt,
          status: groqResponse.status,
          code: errorCode,
        });

        if (groqResponse.status === 429) {
          return jsonResponse({
            error: "Se alcanzó el límite de solicitudes. Intentá más tarde.",
          }, 429);
        }

        return jsonResponse({
          error: "No pudimos generar las recetas.",
        }, 502);
      }

      const groqData = await groqResponse.json();
      const content = groqData.choices?.[0]?.message?.content;

      if (!content) {
        console.error("Respuesta de Groq sin contenido.", { attempt });
        return jsonResponse({
          error: "La IA no devolvió recetas.",
        }, 502);
      }

      const result = JSON.parse(content);

      if (!Array.isArray(result.recipes) || result.recipes.length !== 3) {
        console.error("Respuesta de Groq con cantidad de recetas inválida.", {
          attempt,
        });
        return jsonResponse({
          error: "La respuesta no contiene tres recetas.",
        }, 502);
      }

      if (attempt > 1) {
        console.info("Solicitud a Groq exitosa tras reintentos.", { attempt });
      }

      return jsonResponse({
        success: true,
        model: MODEL,
        recipes: result.recipes,
      });
    }

    console.error("No se pudo generar recetas tras reintentos.");
    return jsonResponse({
      error: "No pudimos generar las recetas.",
    }, 502);
  } catch (error) {
    console.error("Error interno:", error);

    return jsonResponse({
      error: "Ocurrió un error procesando la solicitud.",
    }, 500);
  }
});

