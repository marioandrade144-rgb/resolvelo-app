export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  try {
    const { problema } = req.body;
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      return res.status(500).json({ error: 'Falta GEMINI_API_KEY' });
    }

    const prompt = `Sos un asistente práctico de Argentina que resuelve trámites, reclamos y problemas cotidianos.
Problema del usuario: "${problema}"
Respondé ÚNICAMENTE con un JSON válido con esta estructura exacta, sin markdown ni texto extra:
{
  "diagnostico": "Explicación breve y clara de qué pasa y qué derechos o opciones tiene",
  "pasos": [
    { "titulo": "Paso 1 corto", "detalle": "Qué hacer exactamente", "mensaje": "Texto listo para copiar y enviar (o vacío si no aplica)" }
  ]
}`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error('Error Gemini API:', JSON.stringify(data));
      return res.status(500).json({ error: 'Error al consultar la IA' });
    }

    const texto = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    return res.status(200).json(JSON.parse(texto));
  } catch (error) {
    console.error('Error servidor:', error);
    return res.status(500).json({ error: 'Error interno del servidor' });
  }
}
