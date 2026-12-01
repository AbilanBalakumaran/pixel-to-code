// Real Multi-Step Reasoning SVG Architect Engine (Plan -> Sculpt Detailed SVG -> Validate & Auto-Repair)
// Zero prefabricated scenes: every SVG is reasoned and sculpted dynamically for the exact user prompt.

import { parseSvgDocument } from './svgParser.js';

export function buildSystemPrompt({ activeMemories = [], relevantGens = [], matchedDefsSnippets = [], currentSvg = '' }) {
  const memoryLines = activeMemories.length > 0
    ? activeMemories.map((m, i) => `${i + 1}. [${m.category.toUpperCase()}] ${m.content}`).join('\n')
    : 'Aucune règle personnalisée.';

  let defsRefBlock = '';
  if (matchedDefsSnippets.length > 0) {
    defsRefBlock = '\n### SYMBOLES <defs> EXTRAITS DE LA MÉMOIRE (à réutiliser ou adapter fidèlement) :\n';
    for (const s of matchedDefsSnippets) {
      defsRefBlock += `\n<!-- Source: ${s.sourceTitle} | #${s.id} -->\n${s.xml}\n`;
    }
  } else if (relevantGens.length > 0) {
    defsRefBlock = '\n### EXTRAITS DE RÉFÉRENCE DE LA MÉMOIRE :\n';
    for (const g of relevantGens) {
      defsRefBlock += `\n--- "${g.title}" (${g.prompt}) ---\n${(g.svgCode || '').slice(0, 2800)}\n`;
    }
  }

  let currentBlock = '';
  if (currentSvg) {
    const trimmed = currentSvg.length > 26000 ? currentSvg.slice(0, 26000) + '\n<!-- ...suite tronquée... -->' : currentSvg;
    currentBlock = `\n### SVG ACTUEL DE LA CONVERSATION (à modifier ou enrichir si la demande porte dessus) :\n\`\`\`xml\n${trimmed}\n\`\`\`\n`;
  }

  return `Tu es un Directeur Artistique, Illustrateur Vectoriel Senior et Architecte d'Animation SVG de niveau studio.
Tu conçois des scènes SVG animées 100 % autonomes (XML SVG + CSS @keyframes dans <style>, zéro JavaScript externe) d'une richesse graphique exceptionnelle, pour N'IMPORTE QUEL sujet demandé.

### STANDARD DE QUALITÉ VECTORIELLE (OBLIGATOIRE) :
1. **Aucun dessin simpliste ou enfantin** : ne te contente jamais de 3 cercles et 2 rectangles. Chaque personnage, créature, architecture ou décor doit être sculpté en plusieurs couches dans <defs> :
   - Forme de base + contour net (stroke-linejoin="round" stroke-linecap="round").
   - Polygones d'ombres cel-shading internes (stroke="none", teinte plus sombre).
   - Détails anatomiques / vestimentaires / architecturaux (plis de tissu, couronnes, bijoux, yeux avec iris/reflets, mèches de cheveux, armes, motifs géométriques).
2. **Respect absolu de la demande utilisateur** :
   - Si l'utilisateur demande "aucun texte / ne fait pas apparaître de phrase", il est STRICTEMENT INTERDIT d'inclure la moindre balise <text> ou <tspan>.
   - Si l'utilisateur demande "sans jouer en boucle", utilise \`forwards\` sur la chorégraphie principale (et uniquement des micro-mouvements subtils continus si demandé "animé en continu").
   - Respecte scrupuleusement les codes couleurs demandés (#hex) sans confondre couleur d'encre/contour et couleur de remplissage.
   - Ne mets JAMAIS de \`&\` non échappé dans les commentaires XML ou le CSS (écris "et" ou \`&amp;\`).
   - Ne mets JAMAIS de règle CSS globale \`svg { background-color: ... }\` : utilise un \`<rect width="1920" height="1080" fill="..."/>\` dans le SVG pour le fond afin de ne pas affecter d'autres éléments SVG de la page.
3. **Architecture & Chorégraphie CSS** :
   - \`<?xml version="1.0" encoding="UTF-8"?>\` puis \`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="100%" height="100%">\`.
   - \`<defs>\` modulaires (\`<g id="...">\`, \`<clipPath>\`, \`<pattern>\`) instanciés par \`<use href="#..."/>\`.
   - \`<style>\` avec les 12 principes d'animation : \`stroke-dasharray\` / \`stroke-dashoffset\` (avec \`pathLength="1000"\` pour un tracé exact), \`cubic-bezier(0.22, 1, 0.36, 1)\`, \`steps(1, end)\` pour les poses clés si pertinent, \`transform-origin\` explicite en coordonnées exactes, et mouvements secondaires (vent, respiration, rotation lente).
4. **Sortie** :
   - Explique brièvement tes choix artistiques, puis fournis le code SVG COMPLET dans un unique bloc \`\`\`svg ... \`\`\` sans aucune ellipse ni troncature.

### MÉMOIRE & PRÉFÉRENCES PERSISTANTES DE L'UTILISATEUR :
${memoryLines}
${defsRefBlock}
${currentBlock}`;
}

export function extractSvgFromResponse(text) {
  if (!text) return null;
  const codeBlockRe = /```(?:svg|xml|html)?\s*([\s\S]*?)```/gi;
  let match;
  while ((match = codeBlockRe.exec(text)) !== null) {
    const inner = match[1].trim();
    if (inner.includes('<svg')) {
      return normalizeAndValidateSvg(inner);
    }
  }
  const rawMatch = text.match(/(?:<\?xml[\s\S]*?\?>\s*)?<svg[\s\S]*?<\/svg>/i);
  if (rawMatch) {
    return normalizeAndValidateSvg(rawMatch[0]);
  }
  return null;
}

function normalizeAndValidateSvg(xml) {
  let clean = xml.trim();
  if (!clean.includes('xmlns=')) {
    clean = clean.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  // Escape stray unescaped ampersands outside valid entities
  clean = clean.replace(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g, '&amp;');
  parseSvgDocument(clean);
  return clean;
}

function validateConstraints(svgCode, prompt) {
  const issues = [];
  const doc = parseSvgDocument(svgCode);
  const low = (prompt || '').toLowerCase();

  if ((low.includes('ne fait pas apparaitre de phrase') || low.includes('pas de texte') || low.includes('sans texte') || low.includes('no text')) && doc.querySelectorAll('text, tspan').length > 0) {
    issues.push('Le prompt interdit les phrases/textes, mais le SVG contient encore des balises <text>. Supprime toutes les balises <text>.');
  }
  const shapeCount = doc.querySelectorAll('path, circle, ellipse, rect, polygon, polyline, line').length;
  if (shapeCount < 8) {
    issues.push(`Le SVG ne contient que ${shapeCount} formes géométriques, c'est beaucoup trop simple. Enrichis considérablement les <defs>, le cel-shading et les détails.`);
  }
  if (!doc.querySelector('style')) {
    issues.push('Le SVG ne contient aucune balise <style> avec des @keyframes CSS.');
  }
  return issues;
}

/**
 * Call the configured LLM provider directly from the browser
 */
async function callLlmProvider({ settings, messages, systemPrompt, temperature = 0.7 }) {
  const provider = settings.provider || 'gemini';

  if (provider !== 'ollama' && !settings.apiKey?.trim()) {
    throw new Error('NO_API_KEY');
  }

  if (provider === 'gemini' || provider === 'vertex') {
    const key = settings.apiKey.trim().replace(/^["']|["']$/g, '');
    const model = settings.model?.trim() || 'gemini-2.5-flash';
    const contents = messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.text }]
    }));
    const maxTokens = model.includes('2.0') ? 8192 : 32768;
    const payload = JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { temperature, maxOutputTokens: maxTokens }
    });

    const primaryUrl = provider === 'vertex'
      ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(model)}:generateContent`
      : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    let res = await fetch(primaryUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key
      },
      body: payload
    });
    let data = await res.json();

    // If Google Gemini endpoint rejects with a Vertex-only error or vice-versa, try fallback once
    if (!res.ok && provider === 'gemini' && key.startsWith('AQ.') && res.status === 400) {
      const vertexUrl = `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(model)}:generateContent`;
      const vRes = await fetch(vertexUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: payload
      });
      const vData = await vRes.json();
      if (vRes.ok) {
        res = vRes;
        data = vData;
      }
    }

    if (!res.ok) throw new Error(data?.error?.message || `Erreur Gemini (${res.status})`);
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    if (!text) throw new Error('Réponse Gemini vide.');
    return text;
  }

  if (provider === 'anthropic') {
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
        max_tokens: 16384,
        system: systemPrompt,
        messages: messages.map(m => ({ role: m.role, content: m.text }))
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `Erreur Anthropic (${res.status})`);
    const text = (data?.content || []).map(c => c.text || '').join('');
    if (!text) throw new Error('Réponse Anthropic vide.');
    return text;
  }

  // OpenAI-compatible: OpenAI, Groq, OpenRouter, Ollama
  let endpoint = settings.baseUrl?.trim();
  if (!endpoint) {
    if (provider === 'openrouter') endpoint = 'https://openrouter.ai/api/v1/chat/completions';
    else if (provider === 'groq') endpoint = 'https://api.groq.com/openai/v1/chat/completions';
    else if (provider === 'ollama') endpoint = 'http://localhost:11434/v1/chat/completions';
    else endpoint = 'https://api.openai.com/v1/chat/completions';
  }
  const model = settings.model?.trim() || (
    provider === 'groq' ? 'llama-3.3-70b-versatile' :
    provider === 'openrouter' ? 'google/gemini-2.5-flash' :
    provider === 'ollama' ? 'qwen2.5-coder' : 'gpt-4o'
  );

  const headers = { 'Content-Type': 'application/json' };
  if (settings.apiKey?.trim()) headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = window.location.origin;
    headers['X-Title'] = 'KinetiSVG Chat Studio';
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: systemPrompt }, ...messages.map(m => ({ role: m.role, content: m.text }))],
      temperature
    })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `Erreur API (${res.status})`);
  const text = data?.choices?.[0]?.message?.content || '';
  if (!text) throw new Error('Réponse API vide.');
  return text;
}

export async function testAiConnection(settings) {
  const reply = await callLlmProvider({
    settings,
    messages: [{ role: 'user', text: 'Réponds uniquement par: OK' }],
    systemPrompt: 'Tu es un test de connectivité.',
    temperature: 0
  });
  return reply.trim();
}

/**
 * Multi-step Reasoning SVG Generation Pipeline:
 * Step 1: Plan artistic direction, <defs> anatomy/geometry & CSS choreography
 * Step 2: Sculpt full detailed SVG code from plan + memory
 * Step 3: Validate XML & constraints, auto-repair if needed
 */
export async function generateWithAi({ settings, messages, systemPrompt, onProgress }) {
  const notify = onProgress || (() => {});
  const lastUserPrompt = [...messages].reverse().find(m => m.role === 'user')?.text || '';

  let workingMessages = messages.map(m => ({
    role: m.role,
    text: m.svgCode ? `${m.text}\n\n[SVG généré dans ce tour disponible dans le contexte]` : m.text
  }));

  // PASS 1: Reasoning & Blueprint (when reasoningMode is enabled)
  let blueprint = '';
  if (settings.reasoningMode !== false) {
    notify('🧠 Étape 1/3 : Réflexion sur la composition, l’iconographie et la chorégraphie…');
    const planSystem = `Tu es un Directeur Artistique SVG. Analyse la demande de l'utilisateur sans écrire encore le code SVG final.
Établis un PLAN TECHNIQUE ULTRA-PRÉCIS en 12 lignes maximum :
1. Scène & plans (arrière-plan, plan moyen, premier plan, coordonnées exactes sur 1920x1080).
2. Palette exacte (fond, encre de contour, couleurs de remplissage, ombres cel-shading).
3. Liste détaillée des <defs> à sculpter (anatomie, vêtements, attributs culturels/mythologiques, ornements, géométrie).
4. Chronologie des animations CSS (0.00s -> fin : stroke-dashoffset avec pathLength="1000", translations, rotations articulées avec transform-origin exact, boucle ou forwards sans boucle).
5. Contraintes strictes à respecter (ex: zéro <text>, pure 2D flat vector, pas de VFX).`;

    blueprint = await callLlmProvider({
      settings,
      messages: [{ role: 'user', text: `Demande :\n${lastUserPrompt}\n\nContexte mémoire :\n${systemPrompt.slice(0, 3500)}` }],
      systemPrompt: planSystem,
      temperature: 0.5
    });
  }

  // PASS 2: Full Detailed SVG Generation
  notify('🎨 Étape 2/3 : Sculpture vectorielle détaillée (<defs>, cel-shading & @keyframes)…');
  if (blueprint) {
    const lastIdx = workingMessages.length - 1;
    workingMessages[lastIdx] = {
      ...workingMessages[lastIdx],
      text: `${workingMessages[lastIdx].text}\n\n### PLAN ARCHITECTURAL VALIDÉ À EXÉCUTER ENTIÈREMENT (avec un niveau de détail maximal dans <defs> et <style>) :\n${blueprint}`
    };
  }

  let rawReply = await callLlmProvider({
    settings,
    messages: workingMessages,
    systemPrompt,
    temperature: 0.65
  });

  // PASS 3: Parse, Validate & Auto-Repair if needed
  notify('✅ Étape 3/3 : Validation XML, contraintes et optimisation…');
  let svgCode = null;
  let repairReason = '';

  try {
    svgCode = extractSvgFromResponse(rawReply);
    if (!svgCode) {
      repairReason = 'Aucun bloc <svg>...</svg> complet trouvé dans la réponse.';
    } else {
      const issues = validateConstraints(svgCode, lastUserPrompt);
      if (issues.length > 0) repairReason = issues.join(' ');
    }
  } catch (err) {
    repairReason = `Erreur XML : ${err.message}`;
  }

  if (repairReason) {
    notify('🔧 Auto-correction du SVG en cours…');
    const repairReply = await callLlmProvider({
      settings,
      messages: [
        ...workingMessages,
        { role: 'assistant', text: rawReply.slice(0, 12000) },
        {
          role: 'user',
          text: `Corrige immédiatement ta réponse précédente. Problème détecté : ${repairReason}\nRenvoie UNIQUEMENT l'explication courte et le code SVG complet, valide et très détaillé dans un bloc \`\`\`svg ... \`\`\`.`
        }
      ],
      systemPrompt,
      temperature: 0.4
    });
    rawReply = repairReply;
    svgCode = extractSvgFromResponse(repairReply);
  }

  return { text: rawReply, svgCode, blueprint };
}

/**
 * Dedicated Enrichment Pass: takes an existing SVG and asks the LLM to push detail & animation fidelity further
 */
export async function enrichSvgWithAi({ settings, currentSvg, originalPrompt, systemPrompt, onProgress }) {
  const notify = onProgress || (() => {});
  notify('✨ Enrichissement vectoriel et affinage des animations…');

  const enrichPrompt = `Voici le SVG généré pour la demande "${originalPrompt}".
Améliore-le considérablement sans casser sa composition ni son animation :
1. Multiplie la richesse vectorielle dans <defs> : ajoute des couches d'ombres cel-shading (stroke="none"), des plis de vêtements, des motifs géométriques plus fins, des détails anatomiques/faciaux et des ornements fidèles au thème.
2. Affine le timing des animations CSS (anticipation, slow-in/slow-out, transform-origin précis, fluidité).
3. Respecte toutes les contraintes d'origine (zéro <text> si interdit, sans boucle si demandé).
Renvoie le SVG COMPLET amélioré dans un bloc \`\`\`svg ... \`\`\`.`;

  const rawReply = await callLlmProvider({
    settings,
    messages: [{ role: 'user', text: `${enrichPrompt}\n\n\`\`\`xml\n${currentSvg}\n\`\`\`` }],
    systemPrompt,
    temperature: 0.6
  });

  const svgCode = extractSvgFromResponse(rawReply);
  return { text: rawReply, svgCode };
}
