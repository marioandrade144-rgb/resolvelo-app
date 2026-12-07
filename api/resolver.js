export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'Falta configurar GEMINI_API_KEY en las variables de entorno de Vercel.'
    });
  }

  try {
    const { problema, esPro, tieneArchivo } = req.body || {};

    if (!problema || typeof problema !== 'string' || problema.trim().length < 3) {
      return res.status(400).json({ error: 'Por favor describí tu problema con un poco más de detalle.' });
    }

    const systemPrompt = `Sos el motor inteligente de "Resolvélo", una aplicación argentina que transforma problemas cotidianos (trámites, reclamos, compras, servicios, organización) en una hoja de ruta accionable paso a paso.
Reglas estrictas:
1. Usá español rioplatense natural (voseo: "hacé", "mandá", "pedí", "guardá"), cercano, empático y súper concreto.
2. Adaptate al contexto argentino cuando aplique (Defensa del Consumidor / COPREC / Ventanilla Única Federal, ENRE, ENARGAS, ENACOM, BCRA, Ley de Defensa del Consumidor 24.240, etc.).
3. Cada paso debe ser una acción concreta, no un consejo genérico.
4. En los pasos que requieran escribirle a una empresa, organismo o persona, incluí una plantilla lista para copiar y pegar con campos entre corchetes como [TU NOMBRE], [DNI], [N° DE RECLAMO], etc.
5. ${esPro ? 'El usuario tiene PLAN PRO: incluí un paso adicional con un escrito formal/legal completo (tipo reclamo formal ante Defensa del Consumidor o intimación) y consejos estratégicos avanzados.' : 'El usuario tiene PLAN GRATUITO: dá una guía clara de 3 a 4 pasos con un borrador práctico listo para copiar.'}
${tieneArchivo ? '6. El usuario adjuntó un comprobante/factura/captura: mencioná en el diagnóstico que se analizaron los datos del comprobante adjunto para armar el reclamo.' : ''}

Devolvé ÚNICAMENTE un objeto JSON válido (sin markdown, sin bloques \`\`\`json) con exactamente esta estructura:
{
  "titulo": "Título corto y claro del plan (máx 60 caracteres)",
  "categoria": "Reclamos | Trámites | Compras | Hogar y Org.",
  "tiempoEstimado": "Ej: 15 min hoy + 48 hs espera",
  "dificultad": "Baja | Media | Alta",
  "diagnostico": "Resumen de 2 oraciones explicando qué corresponde hacer y qué derecho o regla te respalda.",
  "pasos": [
    {
      "numero": 1,
      "titulo": "Acción concreta del paso",
      "descripcion": "Explicación clara de qué hacer exactamente, dónde entrar o qué pedir.",
      "tiempo": "5 min",
      "plantilla": "Texto listo para copiar y pegar (o null si este paso no requiere enviar mensaje)",
      "etiquetaPlantilla": "Ej: Mensaje para WhatsApp o Chat de soporte (o null)",
      "esPro": false
    }
  ]
}`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: `${systemPrompt}\n\nProblema del usuario: ${problema.trim()}` }]
            }
          ],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json'
          }
        })
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      console.error('Error Gemini API:', errText);
      return res.status(502).json({ error: 'No se pudo conectar con la IA en este momento. Intentá de nuevo.' });
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      return res.status(502).json({ error: 'La IA devolvió una respuesta vacía.' });
    }

    const plan = JSON.parse(rawText);
    return res.status(200).json(plan);
  } catch (error) {
    console.error('Error en /api/resolver:', error);
    return res.status(500).json({ error: 'Ocurrió un error interno al procesar tu consulta.' });
  }
}
