// Multi-Provider AI Client + Specialized SVG Animation Prompt Builder + Offline Procedural Engine

import { parseSvgDocument } from './svgParser.js';
import { generateDetailedProceduralSvg, modifyExistingDetailedSvg } from './proceduralComposer.js';

export function buildSystemPrompt({ activeMemories = [], relevantGens = [], currentSvg = '' }) {
  const memoryLines = activeMemories.length > 0
    ? activeMemories.map((m, i) => `${i + 1}. [${m.category.toUpperCase()}] ${m.content}`).join('\n')
    : 'Aucune règle personnalisée.';

  let refsBlock = '';
  if (relevantGens.length > 0) {
    refsBlock = '\n### RÉFÉRENCES & GÉNÉRATIONS PASSÉES À RÉUTILISER/INSPIRER :\n';
    for (const g of relevantGens) {
      const snippet = (g.svgCode || '').slice(0, 3500);
      refsBlock += `\n--- Référence "${g.title}" (prompt: "${g.prompt}") ---\n${snippet}\n${g.svgCode.length > 3500 ? '...[tronqué]...' : ''}\n`;
    }
  }

  let currentBlock = '';
  if (currentSvg) {
    currentBlock = `\n### SVG ACTUEL DE LA CONVERSATION (à modifier/étendre si l'utilisateur demande une modification) :\n\`\`\`xml\n${currentSvg}\n\`\`\`\n`;
  }

  return `Tu es un Directeur Artistique & Architecte SVG Animation de très haut niveau.
Ta mission : créer des scènes SVG animées 100 % autonomes (sans JavaScript externe, uniquement XML SVG + CSS @keyframes dans <style>) d'une qualité digne d'un court-métrage d'animation ou d'une estampe animée.

### PRINCIPES TECHNIQUES OBLIGATOIRES :
1. Structure propre : <?xml version="1.0" encoding="UTF-8"?> puis <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="100%" height="100%">.
2. Utiliser <defs> pour factoriser les éléments complexes : <pattern>, <clipPath>, <g id="..."> réutilisables via <use href="#..."/>, poses distinctes pour l'animation pose-à-pose.
3. Utiliser <style> à l'intérieur du <svg> pour toute la chorégraphie CSS :
   - Dessin de tracés : stroke-dasharray + stroke-dashoffset vers 0.
   - Entrées échelonnées avec cubic-bezier(0.22, 1, 0.36, 1) et transform-origin explicite.
   - Séquences pose-à-pose : combiner steps(1, end) pour commuter l'opacité des poses et des keyframes de trajectoire (arc parabolique, slow-in/slow-out, anticipation, squash & stretch à l'atterrissage).
   - Mouvements secondaires continus (infinite) : vent dans les cheveux/capes, respiration, rotation lente de halos/mandalas, clignement des yeux.
   - ATTENTION : ne mets PAS de règle CSS globale dangereuse qui casserait d'autres SVG si embarqué ; cible plutôt #scene-root ou un <rect> de fond.
4. Format de réponse :
   - Donne une brève description en français des choix d'animation (timing, poses, principes utilisés).
   - Fournis ENSUITE le code SVG complet et valide dans un unique bloc \`\`\`svg ... \`\`\` (sans troncature, sans "...").

### MÉMOIRE & PRÉFÉRENCES PERSISTANTES DE L'UTILISATEUR :
${memoryLines}
${refsBlock}
${currentBlock}`;
}

export function extractSvgFromResponse(text) {
  if (!text) return null;
  // Look for fenced code block containing <svg
  const codeBlockRe = /```(?:svg|xml|html)?\s*([\s\S]*?)```/gi;
  let match;
  while ((match = codeBlockRe.exec(text)) !== null) {
    const inner = match[1].trim();
    if (inner.includes('<svg')) {
      return normalizeSvgXml(inner);
    }
  }
  // Fallback: direct <svg ... </svg>
  const rawMatch = text.match(/(?:<\?xml[\s\S]*?\?>\s*)?<svg[\s\S]*?<\/svg>/i);
  if (rawMatch) {
    return normalizeSvgXml(rawMatch[0]);
  }
  return null;
}

function normalizeSvgXml(xml) {
  let clean = xml.trim();
  if (!clean.includes('xmlns=')) {
    clean = clean.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  // Validate via DOMParser
  parseSvgDocument(clean);
  return clean;
}

export async function generateWithAi({ settings, messages, systemPrompt, activeMemories = [] }) {
  const provider = settings.provider || 'offline';

  if (provider === 'offline') {
    return runOfflineGenerator(messages, systemPrompt, activeMemories);
  }

  if (provider !== 'ollama' && !settings.apiKey?.trim()) {
    throw new Error('Clé API manquante. Renseignez votre clé dans "Paramètres IA" ou passez en "Mode Hors-Ligne".');
  }

  if (provider === 'gemini') {
    return callGemini({ settings, messages, systemPrompt });
  }
  if (provider === 'anthropic') {
    return callAnthropic({ settings, messages, systemPrompt });
  }
  // openai, openrouter, ollama (OpenAI-compatible)
  return callOpenAiCompatible({ settings, messages, systemPrompt });
}

async function callGemini({ settings, messages, systemPrompt }) {
  const model = settings.model?.trim() || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;

  const contents = messages.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.svgCode ? `${m.text}\n\n[SVG généré précédemment inclus]` : m.text }]
  }));

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 16384
      }
    })
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Erreur Gemini (${res.status})`);
  }
  const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
  if (!text) throw new Error('Réponse Gemini vide.');
  return { text, svgCode: extractSvgFromResponse(text) };
}

async function callOpenAiCompatible({ settings, messages, systemPrompt }) {
  let endpoint = settings.baseUrl?.trim();
  if (!endpoint) {
    if (settings.provider === 'openrouter') endpoint = 'https://openrouter.ai/api/v1/chat/completions';
    else if (settings.provider === 'ollama') endpoint = 'http://localhost:11434/v1/chat/completions';
    else endpoint = 'https://api.openai.com/v1/chat/completions';
  }
  const model = settings.model?.trim() || (settings.provider === 'ollama' ? 'qwen2.5-coder' : 'gpt-4o');

  const apiMsgs = [
    { role: 'system', content: systemPrompt },
    ...messages.map(m => ({
      role: m.role,
      content: m.text
    }))
  ];

  const headers = { 'Content-Type': 'application/json' };
  if (settings.apiKey?.trim()) {
    headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages: apiMsgs,
      temperature: 0.7
    })
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Erreur API (${res.status})`);
  }
  const text = data?.choices?.[0]?.message?.content || '';
  if (!text) throw new Error('Réponse API vide.');
  return { text, svgCode: extractSvgFromResponse(text) };
}

async function callAnthropic({ settings, messages, systemPrompt }) {
  const model = settings.model?.trim() || 'claude-3-7-sonnet-latest';
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': settings.apiKey.trim(),
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model,
      max_tokens: 8192,
      system: systemPrompt,
      messages: messages.map(m => ({ role: m.role, content: m.text }))
    })
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Erreur Anthropic (${res.status})`);
  }
  const text = (data?.content || []).map(c => c.text || '').join('');
  if (!text) throw new Error('Réponse Anthropic vide.');
  return { text, svgCode: extractSvgFromResponse(text) };
}

/**
 * Self-sufficient High-Detail Procedural SVG Scene Composer & Modifier
 * Works 100% locally in the browser without any external API or paid subscription.
 */
function runOfflineGenerator(messages, systemPrompt, activeMemories = []) {
  const lastUser = [...messages].reverse().find(m => m.role === 'user');
  const prompt = (lastUser?.text || '').trim();
  const low = prompt.toLowerCase();

  // Check if there is a current SVG in context to modify iteratively
  const currentSvgMatch = systemPrompt.match(/### SVG ACTUEL DE LA CONVERSATION[\s\S]*?```xml\n([\s\S]*?)\n```/);
  const currentSvg = currentSvgMatch ? currentSvgMatch[1].trim() : '';

  const isCreationPrompt =
    prompt.length > 140 ||
    low.includes('illustration') ||
    low.includes('crée') || low.includes('cree') ||
    low.includes('génère') || low.includes('genere') ||
    low.includes('triptyque') || low.includes('diptyque') ||
    low.includes('scène') || low.includes('scene') ||
    low.includes('hanuman') || low.includes('nouvelle');
  const isModifyPrompt = currentSvg && !isCreationPrompt && (
    low.includes('ajoute') || low.includes('modifi') || low.includes('change') ||
    low.includes('ralent') || low.includes('accél') || low.includes('accel') ||
    low.includes('onde') || low.includes('pétale') || low.includes('petale') ||
    low.includes('étincelle') || low.includes('etincelle') || low.includes('#')
  );

  if (isModifyPrompt) {
    const modified = modifyExistingDetailedSvg(currentSvg, prompt);
    if (modified) {
      return {
        text: `**[Moteur Auto-Suffisant]** Modifications appliquées à la scène actuelle en préservant tous vos \`<defs>\` et animations :\n\n${modified.summary}\n\n\`\`\`svg\n${modified.svg}\n\`\`\``,
        svgCode: modified.svg
      };
    }
  }

  // Generate high-detail cel-shaded animated SVG scene
  const { svg, summary } = generateDetailedProceduralSvg({ prompt, memoryRules: activeMemories });
  if (summary.mode === 'colossal-reveal') {
    return {
      text: `**[Moteur Auto-Suffisant Haute Précision]** Composition narrative 2D générée (palette *${summary.paletteName}*, sans texte, animation continue sans réinitialisation en boucle) :\n• Cercles concentriques de mandala géométrique tracés radialement via \`stroke-dashoffset\`.\n• Figure colossale d'**Adult Hanuman** (or \`#d4a84f\` et encre \`#1f1c18\`, Kiritamukuta, Tilak, Kundala, Yajnopavita, Abhaya Mudra & Gada) s'élevant dans les anneaux.\n• **Sun Wukong** au premier plan tournant la tête en profil de surprise, avec mouvement continu subtil du vent.\n\n\`\`\`svg\n${svg}\n\`\`\``,
      svgCode: svg
    };
  }

  const roleLabels = {
    warrior: 'Guerrier Aura Ki (téléportation speedlines + vent)',
    samurai: 'Samouraï / Ronin (iaijutsu katana + arc lumineux)',
    wukong: 'Roi Singe Armuré (nuage volant + 5 poses 12 principes)',
    shinobi: 'Shinobi (dash speedlines + écharpe au vent)',
    mage: 'Mage Cosmique (lévitation + orbe runique)'
  };
  const charList = summary.characters.map((c, i) => `Arche ${i + 1} : ${roleLabels[c] || c}`).join(' · ');

  return {
    text: `**[Moteur Auto-Suffisant Haute Précision]** Scène générée localement (${summary.archCount} arche(s), palette *${summary.paletteName}*) :\n• ${charList}\n• Bordure Jali tracée en \`stroke-dashoffset\`, halos mandala rotatifs, cel-shading multi-couches et mouvements secondaires continus.\n\n\`\`\`svg\n${svg}\n\`\`\``,
    svgCode: svg
  };
}
