export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  try {
    const problema = String(req.body?.problema || '').trim().slice(0, 2000);
    if (!problema) {
      return res.status(400).json({ error: 'Contame qué problema querés resolver' });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.status(500).json({ error: 'Falta GEMINI_API_KEY' });
    }

    const prompt = `Sos un asistente práctico de Argentina que resuelve trámites, reclamos y problemas cotidianos.
No inventes leyes, plazos, teléfonos ni direcciones.
Problema del usuario: "${problema}"
Respondé ÚNICAMENTE con un JSON válido con esta estructura exacta:
{
  "titulo": "Título corto del caso",
  "categoria": "Categoría en una o dos palabras",
  "tiempoEstimado": "Ej: 20 min",
  "dificultad": "Baja, Media o Alta",
  "diagnostico": "Explicación breve de qué pasa y qué opciones tiene",
  "pasos": [
    {
      "titulo": "Título corto del paso",
      "descripcion": "Qué hacer exactamente",
      "tiempo": "Ej: 5 min",
      "etiquetaPlantilla": "Ej: Mensaje para la tienda",
      "plantilla": "Texto listo para copiar y enviar, o vacío si no aplica"
    }
  ]
}`;

    // Prueba hasta 3 veces, alternando modelos, por si Google está saturado
    let data;
    let codigo = 'sin respuesta';

    for (const [intento, modelo] of ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'].entries()) {
      if (intento > 0) await new Promise(r => setTimeout(r, 2000));
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: 'application/json' }
            }),
            signal: AbortSignal.timeout(25000)
          }
        );
        const cuerpo = await response.json();
        if (response.ok) {
          data = cuerpo;
          break;
        }
        codigo = response.status;
        console.error('Error Gemini API:', modelo, JSON.stringify(cuerpo));
      } catch (e) {
        console.error('Sin respuesta de', modelo, e.name);
      }
    }

    if (!data) {
      const mensaje = codigo === 503 || codigo === 429
        ? `La IA está muy ocupada. Probá de nuevo en un minuto (código ${codigo})`
        : `Error al consultar la IA (código ${codigo})`;
      return res.status(500).json({ error: mensaje });
    }

    const texto = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');

    // Quita < y > para que la respuesta no pueda meter código en la página
    const plan = JSON.parse(texto, (_, v) => typeof v === 'string' ? v.replace(/[<>]/g, '') : v);

    if (!Array.isArray(plan.pasos) || plan.pasos.length === 0) {
      return res.status(500).json({ error: 'La IA no armó el plan. Probá de nuevo.' });
    }

    return res.status(200).json(plan);
  } catch (error) {
    console.error('Error servidor:', error);
    return res.status(500).json({ error: 'Error interno del servidor' });
  }
}
