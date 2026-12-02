import { json } from './_lib.js';

function pcmToWav(base64, sampleRate = 24000) {
  const binary = atob(base64);
  const pcm = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const text = (value, offset) => [...value].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
  text('RIFF', 0); view.setUint32(4, 36 + pcm.length, true); text('WAVE', 8); text('fmt ', 12); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); text('data', 36); view.setUint32(40, pcm.length, true);
  return new Blob([header, pcm], { type: 'audio/wav' });
}

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const text = String(body.text || '').trim();
  if (!text) return json({ error: 'Le script est vide.' }, 400);
  if (!env.GEMINI_API_KEY) return json({ error: 'English TTS is not configured.' }, 503);
  const model = env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  try {
    const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } } } } }) });
    if (!response.ok) throw new Error(`Gemini TTS ${response.status}`);
    const data = await response.json();
    const audio = data.candidates?.[0]?.content?.parts?.find((part) => part.inlineData)?.inlineData;
    if (!audio?.data) throw new Error('Gemini TTS returned no audio');
    const mime = String(audio.mimeType || 'audio/L16;codec=pcm;rate=24000');
    const body = mime.startsWith('audio/L16') ? pcmToWav(audio.data, Number(mime.match(/rate=(\d+)/)?.[1] || 24000)) : new Blob([Uint8Array.from(atob(audio.data), (char) => char.charCodeAt(0))], { type: mime });
    return new Response(body, { headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store', 'X-Voice-Language': 'en-US' } });
  } catch {
    return json({ error: 'English voice generation failed.' }, 502);
  }
}
