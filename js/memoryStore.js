// Persistent Memory, Conversations & Generations Store (IndexedDB + localStorage settings)

const DB_NAME = 'kinetisvg_studio_db';
const DB_VERSION = 1;
const SETTINGS_KEY = 'kinetisvg_settings_v1';

export const DEFAULT_MEMORIES = [
  {
    id: 'mem-arch-1',
    category: 'architecture',
    enabled: true,
    pinned: true,
    content: 'Toujours générer un fichier SVG 100% autonome (xmlns="http://www.w3.org/2000/svg", viewBox="0 0 1920 1080") avec <defs> modulaires (<g id="...">, <clipPath>, <pattern>) et <style> CSS pur sans JavaScript.'
  },
  {
    id: 'mem-palette-1',
    category: 'palette',
    enabled: true,
    pinned: true,
    content: 'Palette signature chaude et contrastée : fond parchemin #e6d5b8, terracotta #b84a27, or #d4a84f, encre contour #1f1c18, ombre #8f291c, blanc cassé #faf5eb.'
  },
  {
    id: 'mem-anim-1',
    category: 'animation',
    enabled: true,
    pinned: true,
    content: 'Appliquer les 12 principes d’animation : dessin progressif via stroke-dasharray/stroke-dashoffset, entrées échelonnées (cubic-bezier(0.22, 1, 0.36, 1)), sauts pose-à-pose via steps(1, end) + trajectoire en arc, squash & stretch à l’atterrissage, et boucles continues (infinite) pour cheveux, capes, respiration et clignement.'
  },
  {
    id: 'mem-code-1',
    category: 'regle',
    enabled: true,
    pinned: false,
    content: 'Toujours définir explicitement transform-origin en coordonnées cohérentes avant d’animer rotate/scale/skew, et utiliser fill-mode: forwards sur les séquences d’apparition.'
  }
];

export const DEFAULT_SETTINGS = {
  provider: 'gemini', // 'gemini' | 'groq' | 'openrouter' | 'openai' | 'anthropic' | 'ollama'
  apiKey: '',
  model: 'gemini-2.5-flash',
  baseUrl: '',
  reasoningMode: true,
  autoLearnMemory: true,
  injectCurrentSvg: true,
  maxContextMessages: 6
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('conversations')) {
        db.createObjectStore('conversations', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('generations')) {
        db.createObjectStore('generations', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('memories')) {
        db.createObjectStore('memories', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll(storeName) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(storeName, item) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).put(item);
    req.onsuccess = () => resolve(item);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(storeName, id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbClear(storeName) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export class MemoryStore {
  constructor() {
    this.conversations = [];
    this.generations = [];
    this.memories = [];
  }

  async init() {
    const [convs, gens, mems] = await Promise.all([
      idbGetAll('conversations'),
      idbGetAll('generations'),
      idbGetAll('memories')
    ]);

    this.conversations = convs.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    this.generations = gens.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    if (mems.length === 0) {
      for (const m of DEFAULT_MEMORIES) {
        const item = { ...m, createdAt: Date.now() };
        await idbPut('memories', item);
        this.memories.push(item);
      }
    } else {
      this.memories = mems.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
    }
  }

  // Conversations
  async saveConversation(conv) {
    conv.updatedAt = Date.now();
    await idbPut('conversations', conv);
    const idx = this.conversations.findIndex(c => c.id === conv.id);
    if (idx >= 0) this.conversations[idx] = conv;
    else this.conversations.unshift(conv);
    this.conversations.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return conv;
  }

  async deleteConversation(id) {
    await idbDelete('conversations', id);
    this.conversations = this.conversations.filter(c => c.id !== id);
  }

  // Generations Archive
  async saveGeneration(gen) {
    await idbPut('generations', gen);
    const idx = this.generations.findIndex(g => g.id === gen.id);
    if (idx >= 0) this.generations[idx] = gen;
    else this.generations.unshift(gen);
    this.generations.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return gen;
  }

  async deleteGeneration(id) {
    await idbDelete('generations', id);
    this.generations = this.generations.filter(g => g.id !== id);
  }

  // Memory Rules
  async saveMemory(mem) {
    await idbPut('memories', mem);
    const idx = this.memories.findIndex(m => m.id === mem.id);
    if (idx >= 0) this.memories[idx] = mem;
    else this.memories.unshift(mem);
    return mem;
  }

  async deleteMemory(id) {
    await idbDelete('memories', id);
    this.memories = this.memories.filter(m => m.id !== id);
  }

  /**
   * Retrieve relevant memories, reference generations, and specific <defs> blocks matching [Ref: ...] or keywords
   */
  retrieveContextForPrompt(promptText, pinnedRefIds = []) {
    const activeMemories = this.memories.filter(m => m.enabled);
    const refTags = [...(promptText || '').matchAll(/\[Ref:\s*([^\]]+)\]/gi)].map(m => m[1].trim().toLowerCase());
    const words = (promptText || '')
      .toLowerCase()
      .split(/[^a-z0-9àâäéèêëïîôöùûüç_-]+/i)
      .filter(w => w.length >= 3);

    const scoredGens = this.generations.map(g => {
      let score = pinnedRefIds.includes(g.id) ? 100 : 0;
      if (g.favorite) score += 3;
      const hay = `${g.title} ${g.prompt} ${(g.tags || []).join(' ')} ${(g.defsIds || []).join(' ')}`.toLowerCase();
      for (const rt of refTags) {
        for (const tok of rt.split(/\s+/)) {
          if (tok.length >= 3 && hay.includes(tok)) score += 25;
        }
      }
      for (const w of words) {
        if (hay.includes(w)) score += 5;
      }
      return { gen: g, score };
    });

    const relevantGens = scoredGens
      .filter(s => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map(s => s.gen);

    // Extract matching <defs> XML blocks from archived generations so AI can reuse exact vector references
    const matchedDefsSnippets = [];
    const searchTokens = [...new Set([...refTags.flatMap(t => t.split(/\s+/)), ...words])].filter(t => t.length >= 3);
    for (const g of relevantGens) {
      if (!g.svgCode) continue;
      try {
        const doc = new DOMParser().parseFromString(g.svgCode, 'image/svg+xml');
        const defs = doc.querySelectorAll('defs > [id]');
        for (const el of defs) {
          const id = (el.getAttribute('id') || '').toLowerCase();
          if (searchTokens.some(tok => id.includes(tok)) || id.includes('mandala') || id.includes('halo')) {
            const xml = new XMLSerializer().serializeToString(el);
            if (xml.length < 4500 && matchedDefsSnippets.length < 4) {
              matchedDefsSnippets.push({ sourceTitle: g.title, id: el.getAttribute('id'), xml });
            }
          }
        }
      } catch {
        // ignore parse edge cases
      }
    }

    return { activeMemories, relevantGens, matchedDefsSnippets };
  }

  /**
   * Automatically distill useful preference/style insights from a user prompt
   */
  extractPreferenceFromPrompt(promptText) {
    const rules = [];
    const low = promptText.toLowerCase();
    const hexMatches = promptText.match(/#[0-9a-fA-F]{6}\b/g);
    if (hexMatches && hexMatches.length >= 2) {
      rules.push({
        category: 'palette',
        content: `Palette demandée par l'utilisateur : ${[...new Set(hexMatches)].join(', ')}.`
      });
    }
    if (low.includes('toujours') || low.includes('garde ce style') || low.includes('préfère') || low.includes('n\'oublie pas')) {
      rules.push({
        category: 'regle',
        content: `Consigne mémorisée : "${promptText.trim().slice(0, 180)}"`
      });
    }
    return rules;
  }

  // Full Backup Export / Import
  async exportFullBackup(settings) {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      conversations: this.conversations,
      generations: this.generations,
      memories: this.memories,
      settings: { ...settings, apiKey: '' } // never leak API key in shared backups by default
    };
  }

  async importFullBackup(data) {
    if (!data || typeof data !== 'object') throw new Error('Fichier JSON invalide');
    if (Array.isArray(data.conversations)) {
      await idbClear('conversations');
      for (const c of data.conversations) await idbPut('conversations', c);
    }
    if (Array.isArray(data.generations)) {
      await idbClear('generations');
      for (const g of data.generations) await idbPut('generations', g);
    }
    if (Array.isArray(data.memories)) {
      await idbClear('memories');
      for (const m of data.memories) await idbPut('memories', m);
    }
    await this.init();
  }
}
