// KinetiSVG Chat Studio — Chatbot + Memory + Live SVG Animation Studio

import { PRESETS } from './presets.js';
import {
  parseSvgDocument,
  parseCssText,
  extractTimelineTracks,
  estimateDuration,
  extractPalette,
  parseViewBox
} from './svgParser.js';
import {
  updateTrackInCss,
  updateKeyframeStopsInCss,
  removeTrackFromCss
} from './cssGenerator.js';
import { TimelineEngine } from './timelineEngine.js';
import { CurveEditor } from './curveEditor.js';
import {
  serializeCleanSvg,
  exportSvgFile,
  exportHtmlPlayer,
  exportPngFrame,
  exportWebmVideo,
  downloadBlob
} from './exporter.js';
import {
  MemoryStore,
  loadSettings,
  saveSettings
} from './memoryStore.js';
import {
  buildSystemPrompt,
  generateWithAi,
  enrichSvgWithAi,
  testAiConnection
} from './aiEngine.js';

class ChatStudioApp {
  constructor() {
    this.store = new MemoryStore();
    this.settings = loadSettings();
    if (this.settings.provider === 'offline') {
      this.settings.provider = 'gemini';
      saveSettings(this.settings);
    }
    this.activeConvId = null;
    this.pinnedRefIds = [];

    this.svgEl = null;
    this.parsedCss = { keyframes: new Map(), rules: [] };
    this.tracks = [];
    this.selectedTrackId = null;
    this.codeTab = 'css';
    this.isGenerating = false;

    // Preview zoom/pan
    this.viewBox = { x: 0, y: 0, width: 1920, height: 1080 };
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;

    this.timeline = new TimelineEngine({
      onTick: (t) => this.onTimelineTick(t),
      onStateChange: (st) => this.onTimelineStateChange(st)
    });

    this.curveEditor = new CurveEditor(
      document.getElementById('curve-editor-container'),
      (timingStr) => this.onCurveChanged(timingStr)
    );

    this.init().catch(err => {
      console.error(err);
      this.showToast('Erreur init : ' + err.message);
    });
  }

  async init() {
    await this.store.init();

    // Seed initial showcase conversation + archived generation if empty
    if (this.store.conversations.length === 0) {
      const showcase = PRESETS[0];
      const gen = {
        id: 'gen-showcase-1',
        title: showcase.name,
        prompt: 'Triptyque Goku · Luffy · Wukong avec bordures Jali, halos rotatifs et sauts pose-à-pose (12 principes)',
        svgCode: showcase.svg,
        tags: ['triptyque', 'jali', 'goku', 'luffy', 'wukong', 'pose-à-pose', 'stroke-dashoffset'],
        favorite: true,
        createdAt: Date.now(),
        conversationId: 'conv-welcome',
        defsIds: this.extractDefsIds(showcase.svg),
        palette: ['#e6d5b8', '#b84a27', '#d4a84f', '#1f1c18']
      };
      await this.store.saveGeneration(gen);

      const conv = {
        id: 'conv-welcome',
        title: 'Triptyque Goku · Luffy · Wukong',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [
          {
            id: 'm-welcome-1',
            role: 'user',
            text: 'Crée une scène triptyque animée 1920×1080 avec bordure Jali tracée en stroke-dashoffset, 3 arches échelonnées et Goku, Luffy et Sun Wukong animés selon les 12 principes.',
            timestamp: Date.now() - 2000
          },
          {
            id: 'm-welcome-2',
            role: 'assistant',
            text: 'Voici votre scène de référence chargée dans le Studio Live à droite. Vous pouvez scrubber la timeline à la milliseconde, mémoriser des préférences dans l’onglet Mémoire, ou me demander des modifications / nouvelles scènes juste en dessous !',
            svgCode: showcase.svg,
            generationId: gen.id,
            timestamp: Date.now()
          }
        ]
      };
      await this.store.saveConversation(conv);
    }

    this.bindUI();
    this.syncSettingsUI();
    this.renderConversationsList();
    this.renderMemoryRules();
    this.renderGenerationsArchive();
    this.updateStatusPills();

    // Open most recent conversation
    if (this.store.conversations.length > 0) {
      this.openConversation(this.store.conversations[0].id);
    }
  }

  bindUI() {
    // Presets dropdown
    const presetSelect = document.getElementById('preset-select');
    PRESETS.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      presetSelect.appendChild(opt);
    });
    presetSelect.onchange = () => {
      const p = PRESETS.find(x => x.id === presetSelect.value);
      if (p) this.insertSvgMessageToCurrentConv(p.name, p.svg);
    };

    // Left tabs & Studio tabs
    document.querySelectorAll('[data-left-tab]').forEach(btn => {
      btn.onclick = () => this.switchTabs('left', btn.dataset.leftTab);
    });
    document.querySelectorAll('[data-studio-tab]').forEach(btn => {
      btn.onclick = () => this.switchTabs('studio', btn.dataset.studioTab);
    });

    // New conversation
    document.getElementById('btn-new-conv').onclick = () => this.createNewConversation();
    document.getElementById('conv-search').oninput = () => this.renderConversationsList();
    document.getElementById('archive-search').oninput = () => this.renderGenerationsArchive();

    // Rename active conversation
    document.getElementById('active-conv-title').onchange = async (e) => {
      const conv = this.getActiveConv();
      if (!conv) return;
      conv.title = e.target.value.trim() || 'Conversation sans titre';
      await this.store.saveConversation(conv);
      this.renderConversationsList();
    };

    // Toggle Studio pane
    document.getElementById('btn-toggle-studio').onclick = (e) => {
      const grid = document.querySelector('.main-grid');
      const hidden = grid.classList.toggle('studio-hidden');
      e.currentTarget.classList.toggle('active', !hidden);
      setTimeout(() => this.fitPreviewToScreen(), 50);
    };

    // Chat send
    const chatInput = document.getElementById('chat-input');
    document.getElementById('btn-send-prompt').onclick = () => this.handleSendPrompt();
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.handleSendPrompt();
      }
    });

    // Prompt quick chips
    document.querySelectorAll('[data-chip]').forEach(chip => {
      chip.onclick = () => {
        const txt = chip.getAttribute('data-chip');
        chatInput.value = chatInput.value ? `${chatInput.value}\n${txt}` : txt;
        chatInput.focus();
      };
    });

    // Copy Enriched Mega-Prompt
    document.getElementById('btn-copy-megaprompt').onclick = async () => {
      const prompt = chatInput.value.trim() || 'Décris ta scène SVG animée ici';
      const ctx = this.store.retrieveContextForPrompt(prompt, this.pinnedRefIds);
      const sys = buildSystemPrompt({
        activeMemories: ctx.activeMemories,
        relevantGens: ctx.relevantGens,
        matchedDefsSnippets: ctx.matchedDefsSnippets,
        currentSvg: this.settings.injectCurrentSvg && this.svgEl ? serializeCleanSvg(this.svgEl) : ''
      });
      const full = `${sys}\n\n### DEMANDE UTILISATEUR :\n${prompt}`;
      try {
        await navigator.clipboard.writeText(full);
        this.showToast('Prompt Enrichi (Système + Mémoire + Références <defs>) copié !');
      } catch {
        this.showToast('Impossible de copier automatiquement dans le presse-papiers.');
      }
    };

    document.getElementById('provider-pill').onclick = () => {
      this.switchTabs('left', 'settings');
      setTimeout(() => document.getElementById('cfg-apikey')?.focus(), 50);
    };

    // Import & Paste SVG
    const fileInput = document.getElementById('file-import-input');
    document.getElementById('btn-import-svg').onclick = () => fileInput.click();
    fileInput.onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const xml = await f.text();
      await this.insertSvgMessageToCurrentConv(f.name.replace(/\.svg$/i, ''), xml);
      fileInput.value = '';
    };

    const pasteModal = document.getElementById('paste-modal');
    document.getElementById('btn-paste-svg').onclick = () => pasteModal.classList.remove('hidden');
    document.getElementById('btn-close-paste').onclick = () => pasteModal.classList.add('hidden');
    document.getElementById('btn-cancel-paste').onclick = () => pasteModal.classList.add('hidden');
    document.getElementById('btn-confirm-paste').onclick = async () => {
      const title = document.getElementById('paste-title').value.trim() || 'SVG collé';
      const code = document.getElementById('paste-svg-input').value.trim();
      if (!code) return;
      await this.insertSvgMessageToCurrentConv(title, code);
      document.getElementById('paste-svg-input').value = '';
      pasteModal.classList.add('hidden');
    };

    // Memory rule modal
    const memModal = document.getElementById('memory-modal');
    document.getElementById('btn-add-memory').onclick = () => memModal.classList.remove('hidden');
    document.getElementById('btn-close-mem').onclick = () => memModal.classList.add('hidden');
    document.getElementById('btn-cancel-mem').onclick = () => memModal.classList.add('hidden');
    document.getElementById('btn-save-mem').onclick = async () => {
      const category = document.getElementById('mem-category').value;
      const content = document.getElementById('mem-content').value.trim();
      if (!content) return;
      await this.store.saveMemory({
        id: 'mem-' + Date.now(),
        category,
        enabled: true,
        pinned: true,
        content,
        createdAt: Date.now()
      });
      document.getElementById('mem-content').value = '';
      memModal.classList.add('hidden');
      this.renderMemoryRules();
      this.updateStatusPills();
      this.showToast('Règle ajoutée à la mémoire !');
    };

    // Save current SVG to archive
    document.getElementById('btn-save-current-to-memory').onclick = async () => {
      if (!this.svgEl) return;
      const conv = this.getActiveConv();
      const title = prompt('Nom pour archiver ce SVG dans la mémoire :', conv?.title || 'Création SVG');
      if (!title) return;
      const xml = serializeCleanSvg(this.svgEl);
      await this.archiveSvgGeneration(title, 'Sauvegarde manuelle depuis le Studio', xml, true);
      this.showToast('SVG mémorisé dans l’archive !');
    };

    // Settings UI
    const updateCfg = () => {
      this.settings.provider = document.getElementById('cfg-provider').value;
      this.settings.apiKey = document.getElementById('cfg-apikey').value;
      this.settings.model = document.getElementById('cfg-model').value;
      this.settings.baseUrl = document.getElementById('cfg-baseurl').value;
      this.settings.reasoningMode = document.getElementById('cfg-reasoning').checked;
      this.settings.autoLearnMemory = document.getElementById('cfg-autolearn').checked;
      this.settings.injectCurrentSvg = document.getElementById('cfg-inject-svg').checked;
      saveSettings(this.settings);
      this.updateProviderFieldsVisibility();
      this.updateStatusPills();
    };
    ['cfg-provider', 'cfg-apikey', 'cfg-model', 'cfg-baseurl', 'cfg-reasoning', 'cfg-autolearn', 'cfg-inject-svg'].forEach(id => {
      const el = document.getElementById(id);
      el.addEventListener('change', updateCfg);
      if (el.tagName === 'INPUT' && el.type !== 'checkbox') {
        el.addEventListener('input', updateCfg);
      }
    });

    // Provider defaults when switching provider
    document.getElementById('cfg-provider').addEventListener('change', (e) => {
      const p = e.target.value;
      const modelIn = document.getElementById('cfg-model');
      if (p === 'gemini' || p === 'vertex') modelIn.value = 'gemini-2.5-flash';
      else if (p === 'groq') modelIn.value = 'llama-3.3-70b-versatile';
      else if (p === 'openai') modelIn.value = 'gpt-4o';
      else if (p === 'anthropic') modelIn.value = 'claude-3-7-sonnet-latest';
      else if (p === 'openrouter') modelIn.value = 'google/gemini-2.5-flash';
      else if (p === 'ollama') modelIn.value = 'qwen2.5-coder';
      updateCfg();
    });

    document.getElementById('btn-test-ai').onclick = async () => {
      const st = document.getElementById('ai-test-status');
      st.textContent = 'Test…';
      try {
        await testAiConnection(this.settings);
        st.textContent = 'Connecté ✓';
        this.showToast('Clé IA acceptée et fonctionnelle !');
      } catch (err) {
        st.textContent = 'Erreur ✕';
        this.showToast('Échec test : ' + err.message);
      }
    };

    // Backup Export / Import
    document.getElementById('btn-export-backup').onclick = async () => {
      const data = await this.store.exportFullBackup(this.settings);
      downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'kinetisvg-backup.json');
      this.showToast('Backup JSON exporté !');
    };
    const backupIn = document.getElementById('backup-file-input');
    document.getElementById('btn-import-backup').onclick = () => backupIn.click();
    backupIn.onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const json = JSON.parse(await f.text());
        await this.store.importFullBackup(json);
        this.renderConversationsList();
        this.renderMemoryRules();
        this.renderGenerationsArchive();
        this.updateStatusPills();
        if (this.store.conversations.length > 0) this.openConversation(this.store.conversations[0].id);
        this.showToast('Backup importé avec succès !');
      } catch (err) {
        this.showToast('Erreur backup : ' + err.message);
      }
      backupIn.value = '';
    };

    // Studio Transport & Scrubber
    document.getElementById('btn-tl-play').onclick = () => this.timeline.togglePlay();
    document.getElementById('btn-tl-start').onclick = () => { this.timeline.pause(); this.timeline.seek(0); };
    document.getElementById('btn-tl-prev').onclick = () => this.timeline.stepFrame(-1);
    document.getElementById('btn-tl-next').onclick = () => this.timeline.stepFrame(1);
    document.getElementById('btn-tl-loop').onclick = (e) => {
      const next = !this.timeline.loop;
      this.timeline.setLoop(next);
      e.currentTarget.classList.toggle('active', next);
    };
    document.getElementById('tl-speed').onchange = (e) => this.timeline.setSpeed(e.target.value);
    document.getElementById('tl-duration').onchange = (e) => {
      this.timeline.setDuration(e.target.value);
      document.getElementById('studio-scrubber').max = String(this.timeline.duration);
      this.renderTimelineTracks();
    };
    document.getElementById('studio-scrubber').oninput = (e) => {
      this.timeline.pause();
      this.timeline.seek(parseFloat(e.target.value));
    };

    // Preview Zoom / Pan
    const vp = document.getElementById('canvas-viewport');
    document.getElementById('btn-zoom-in').onclick = () => this.zoomPreview(1.2);
    document.getElementById('btn-zoom-out').onclick = () => this.zoomPreview(0.83);
    document.getElementById('btn-zoom-fit').onclick = () => this.fitPreviewToScreen();
    vp.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomPreview(e.deltaY < 0 ? 1.12 : 0.89);
    }, { passive: false });
    window.addEventListener('resize', () => this.fitPreviewToScreen());

    // Timeline filter & track inspector
    document.getElementById('tl-filter').onchange = () => this.renderTimelineTracks();
    document.getElementById('tl-search').oninput = () => this.renderTimelineTracks();
    ['trk-delay', 'trk-duration', 'trk-iter', 'trk-fill', 'trk-origin'].forEach(id => {
      document.getElementById(id).onchange = () => this.updateSelectedTrackFromInspector();
    });
    document.getElementById('btn-delete-track').onclick = () => this.deleteSelectedTrack();

    // Code Editor inside Studio
    document.querySelectorAll('[data-code-tab]').forEach(btn => {
      btn.onclick = () => {
        this.codeTab = btn.dataset.codeTab;
        document.querySelectorAll('[data-code-tab]').forEach(b => b.classList.toggle('active', b === btn));
        this.syncCodeEditor();
      };
    });
    document.getElementById('btn-apply-code').onclick = () => this.applyCodeEditor();

    // Exports
    document.getElementById('btn-export-svg').onclick = () => {
      if (!this.svgEl) return;
      exportSvgFile(this.svgEl, 'scene-animee.svg');
      this.showToast('SVG autonome téléchargé !');
    };
    document.getElementById('btn-export-html').onclick = () => {
      if (!this.svgEl) return;
      exportHtmlPlayer(this.svgEl, this.timeline.duration, 'scene-player.html');
      this.showToast('Lecteur HTML téléchargé !');
    };
    document.getElementById('btn-export-png').onclick = async () => {
      if (!this.svgEl) return;
      await exportPngFrame(this.svgEl, this.timeline.currentTime, `frame-${this.timeline.currentTime.toFixed(2)}s.png`);
      this.showToast('PNG capturé à ' + this.timeline.currentTime.toFixed(2) + 's');
    };
    document.getElementById('btn-export-webm').onclick = async () => {
      if (!this.svgEl) return;
      this.showToast('Rendu WebM en cours…');
      await exportWebmVideo(this.svgEl, this.timeline.duration, 24, (p) => {
        this.showToast(`Export WebM : ${Math.round(p * 100)}%`);
      });
      this.showToast('Vidéo WebM téléchargée !');
    };
  }

  switchTabs(group, tabName) {
    const attr = group === 'left' ? 'leftTab' : 'studioTab';
    const dataAttr = group === 'left' ? 'data-left-tab' : 'data-studio-tab';
    const prefix = group === 'left' ? 'left-tab-' : 'studio-tab-';
    const parentSelector = group === 'left' ? '.panel-left' : '.studio-bottom';

    document.querySelectorAll(`[${dataAttr}]`).forEach(b => {
      b.classList.toggle('active', b.dataset[attr] === tabName);
    });
    document.querySelectorAll(`${parentSelector} .tab-pane`).forEach(p => {
      p.classList.toggle('active', p.id === prefix + tabName);
    });
    if (group === 'studio' && tabName === 'code') {
      this.syncCodeEditor();
    }
  }

  syncSettingsUI() {
    document.getElementById('cfg-provider').value = this.settings.provider;
    document.getElementById('cfg-apikey').value = this.settings.apiKey || '';
    document.getElementById('cfg-model').value = this.settings.model || '';
    document.getElementById('cfg-baseurl').value = this.settings.baseUrl || '';
    document.getElementById('cfg-reasoning').checked = this.settings.reasoningMode !== false;
    document.getElementById('cfg-autolearn').checked = this.settings.autoLearnMemory !== false;
    document.getElementById('cfg-inject-svg').checked = this.settings.injectCurrentSvg !== false;
    this.updateProviderFieldsVisibility();
  }

  updateProviderFieldsVisibility() {
    const p = this.settings.provider;
    document.getElementById('cfg-key-row').style.display = p === 'ollama' ? 'none' : '';
    document.getElementById('cfg-url-row').style.display = (p === 'openai' || p === 'openrouter' || p === 'groq' || p === 'ollama') ? '' : 'none';
  }

  updateStatusPills() {
    const hasKey = this.settings.provider === 'ollama' || Boolean(this.settings.apiKey?.trim());
    const names = {
      gemini: `Gemini (${this.settings.model || '2.5-flash'})`,
      vertex: `Vertex Express (${this.settings.model || '2.5-flash'})`,
      groq: `Groq (${this.settings.model || 'llama'})`,
      openai: `OpenAI (${this.settings.model || 'gpt-4o'})`,
      openrouter: `OpenRouter (${this.settings.model || 'flash'})`,
      anthropic: 'Claude',
      ollama: `Ollama (${this.settings.model || 'local'})`
    };
    const pill = document.getElementById('provider-pill');
    const baseName = names[this.settings.provider] || this.settings.provider;
    pill.textContent = hasKey ? `${baseName} ✓` : `${baseName} · Clé requise`;
    pill.style.borderColor = hasKey ? 'rgba(52, 211, 153, 0.5)' : 'rgba(239, 68, 68, 0.45)';
    const activeCount = this.store.memories.filter(m => m.enabled).length;
    document.getElementById('memory-pill').textContent = `${activeCount} règle${activeCount > 1 ? 's' : ''} en mémoire`;
  }

  // ======================== CONVERSATIONS ========================

  getActiveConv() {
    return this.store.conversations.find(c => c.id === this.activeConvId) || null;
  }

  async createNewConversation() {
    const conv = {
      id: 'conv-' + Date.now(),
      title: 'Nouvelle scène SVG',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: []
    };
    await this.store.saveConversation(conv);
    this.renderConversationsList();
    this.openConversation(conv.id);
  }

  openConversation(convId) {
    this.activeConvId = convId;
    const conv = this.getActiveConv();
    if (!conv) return;

    document.getElementById('active-conv-title').value = conv.title;
    this.renderConversationsList();
    this.renderMessages();

    // Load last SVG in conversation into Live Studio
    const lastSvgMsg = [...conv.messages].reverse().find(m => m.svgCode);
    if (lastSvgMsg) {
      this.loadSvgIntoStudio(lastSvgMsg.svgCode);
    } else if (this.store.generations.length > 0 && !this.svgEl) {
      this.loadSvgIntoStudio(this.store.generations[0].svgCode);
    }
    this.updateChatContextInfo();
  }

  renderConversationsList() {
    const list = document.getElementById('conversations-list');
    const q = document.getElementById('conv-search').value.trim().toLowerCase();
    list.innerHTML = '';

    const items = this.store.conversations.filter(c => !q || (c.title || '').toLowerCase().includes(q));
    items.forEach(c => {
      const div = document.createElement('div');
      div.className = 'conv-item' + (c.id === this.activeConvId ? ' active' : '');
      const svgCount = c.messages.filter(m => m.svgCode).length;

      div.innerHTML = `
        <div class="conv-item-top">
          <span class="conv-item-title"></span>
          <button class="conv-del-btn" title="Supprimer">✕</button>
        </div>
        <div class="conv-item-meta">
          <span>${c.messages.length} msg · ${svgCount} SVG</span>
          <span>${new Date(c.updatedAt || c.createdAt).toLocaleDateString('fr-FR')}</span>
        </div>
      `;
      div.querySelector('.conv-item-title').textContent = c.title || 'Sans titre';
      div.querySelector('.conv-del-btn').onclick = async (e) => {
        e.stopPropagation();
        await this.store.deleteConversation(c.id);
        if (this.activeConvId === c.id) {
          if (this.store.conversations.length > 0) this.openConversation(this.store.conversations[0].id);
          else await this.createNewConversation();
        } else {
          this.renderConversationsList();
        }
      };
      div.onclick = () => this.openConversation(c.id);
      list.appendChild(div);
    });
  }

  renderMessages() {
    const box = document.getElementById('chat-messages');
    const conv = this.getActiveConv();
    box.innerHTML = '';
    if (!conv) return;

    if (conv.messages.length === 0) {
      const welcome = document.createElement('div');
      welcome.className = 'chat-welcome';
      welcome.innerHTML = `
        <h3>Studio Chatbot d'Animation SVG</h3>
        <p>Décrivez la scène animée que vous souhaitez créer. Vos <strong>${this.store.memories.filter(m => m.enabled).length} règles de style en mémoire</strong> et vos <strong>${this.store.generations.length} générations archivées</strong> sont automatiquement prises en compte pour rester fidèles à votre patte artistique.</p>
      `;
      box.appendChild(welcome);
      return;
    }

    conv.messages.forEach(msg => {
      const row = document.createElement('div');
      row.className = `msg-row ${msg.role}`;

      const bubble = document.createElement('div');
      bubble.className = 'msg-bubble';
      // Strip fenced SVG code from visible bubble text to keep chat clean (available via "Code" button)
      const cleanText = (msg.text || '').replace(/```(?:svg|xml|html)?[\s\S]*?```/gi, '[Code SVG généré ci-dessous]').trim();
      bubble.textContent = cleanText || (msg.svgCode ? 'Code SVG prêt.' : '');

      if (msg.svgCode) {
        const card = this.buildSvgResultCard(msg);
        bubble.appendChild(card);
      }
      if (msg.needsApiKey) {
        const setupBox = document.createElement('div');
        setupBox.className = 'svg-card-actions';
        setupBox.style.marginTop = '8px';
        const cfgBtn = document.createElement('button');
        cfgBtn.className = 'btn btn-primary btn-sm';
        cfgBtn.textContent = '🔑 Configurer ma clé API (Gemini gratuit / OpenRouter / Groq)';
        cfgBtn.onclick = () => {
          this.switchTabs('left', 'settings');
          setTimeout(() => document.getElementById('cfg-apikey')?.focus(), 50);
        };
        const copyBtn = document.createElement('button');
        copyBtn.className = 'btn btn-ghost btn-sm';
        copyBtn.textContent = '📋 Copier le Prompt Enrichi';
        copyBtn.onclick = () => document.getElementById('btn-copy-megaprompt').click();
        setupBox.append(cfgBtn, copyBtn);
        bubble.appendChild(setupBox);
      }

      row.appendChild(bubble);
      box.appendChild(row);
    });

    box.scrollTop = box.scrollHeight;
  }

  buildSvgResultCard(msg) {
    const card = document.createElement('div');
    card.className = 'svg-result-card';

    let statsText = 'SVG valide';
    try {
      const parsedRoot = parseSvgDocument(msg.svgCode);
      const styleEl = parsedRoot.querySelector('style');
      const parsedCss = parseCssText(styleEl ? styleEl.textContent : '');
      const tracks = extractTimelineTracks(parsedCss, null);
      const defsCount = parsedRoot.querySelectorAll('defs > *').length;
      statsText = `${defsCount} <defs> · ${parsedCss.keyframes.size} @keyframes · ${tracks.length} pistes · ~${estimateDuration(tracks)}s`;
    } catch {
      statsText = 'SVG';
    }

    const head = document.createElement('div');
    head.className = 'svg-card-head';
    head.innerHTML = `<span class="svg-card-title">Scène SVG Animée</span><span class="svg-card-stats">${statsText}</span>`;

    const actions = document.createElement('div');
    actions.className = 'svg-card-actions';

    const btnLoad = document.createElement('button');
    btnLoad.className = 'btn btn-primary btn-sm';
    btnLoad.textContent = '▶ Voir dans le Studio';
    btnLoad.onclick = () => {
      this.loadSvgIntoStudio(msg.svgCode);
      this.timeline.restart();
    };

    const btnMem = document.createElement('button');
    btnMem.className = 'btn btn-accent-soft btn-sm';
    btnMem.textContent = msg.generationId ? '★ Mémorisé' : '★ Mémoriser';
    btnMem.onclick = async () => {
      const g = await this.archiveSvgGeneration(this.getActiveConv()?.title || 'Création SVG', msg.text || '', msg.svgCode, true);
      msg.generationId = g.id;
      await this.store.saveConversation(this.getActiveConv());
      btnMem.textContent = '★ Mémorisé';
      this.showToast('Sauvegardé dans votre mémoire & archive !');
    };

    const btnEnrich = document.createElement('button');
    btnEnrich.className = 'btn btn-ghost btn-sm';
    btnEnrich.textContent = '✨ Détailler davantage';
    btnEnrich.onclick = () => this.handleEnrichSvg(msg);

    const btnCode = document.createElement('button');
    btnCode.className = 'btn btn-ghost btn-sm';
    btnCode.textContent = 'Code';
    btnCode.onclick = () => {
      this.loadSvgIntoStudio(msg.svgCode);
      this.switchTabs('studio', 'code');
    };

    const btnDl = document.createElement('button');
    btnDl.className = 'btn btn-ghost btn-sm';
    btnDl.textContent = 'Télécharger .SVG';
    btnDl.onclick = () => {
      downloadBlob(new Blob([msg.svgCode], { type: 'image/svg+xml;charset=utf-8' }), 'scene-animee.svg');
    };

    actions.append(btnLoad, btnMem, btnEnrich, btnCode, btnDl);
    card.append(head, actions);
    return card;
  }

  async handleSendPrompt() {
    if (this.isGenerating) return;
    const chatInput = document.getElementById('chat-input');
    const prompt = chatInput.value.trim();
    if (!prompt) return;

    const conv = this.getActiveConv();
    if (!conv) return;

    // Auto-title conversation on first prompt
    if (conv.messages.length === 0 || conv.title === 'Nouvelle scène SVG') {
      conv.title = prompt.slice(0, 42) + (prompt.length > 42 ? '…' : '');
      document.getElementById('active-conv-title').value = conv.title;
    }

    // 1. Add user message
    conv.messages.push({
      id: 'msg-' + Date.now(),
      role: 'user',
      text: prompt,
      timestamp: Date.now()
    });
    chatInput.value = '';
    await this.store.saveConversation(conv);
    this.renderConversationsList();
    this.renderMessages();

    // 2. Auto-learn preferences if enabled
    if (this.settings.autoLearnMemory) {
      const learned = this.store.extractPreferenceFromPrompt(prompt);
      for (const r of learned) {
        await this.store.saveMemory({
          id: 'mem-' + Date.now() + '-' + Math.floor(Math.random() * 100),
          category: r.category,
          enabled: true,
          pinned: false,
          content: r.content,
          createdAt: Date.now()
        });
      }
      if (learned.length > 0) {
        this.renderMemoryRules();
        this.updateStatusPills();
      }
    }

    // 3. Build memory-augmented prompt & call real multi-step AI reasoning engine
    this.isGenerating = true;
    const sendBtn = document.getElementById('btn-send-prompt');
    sendBtn.disabled = true;
    sendBtn.textContent = 'Réflexion…';

    const chatBox = document.getElementById('chat-messages');
    const thinkingRow = document.createElement('div');
    thinkingRow.className = 'msg-row assistant';
    thinkingRow.innerHTML = `<div class="msg-bubble" id="thinking-live-text">🧠 Initialisation de la réflexion artistique…</div>`;
    chatBox.appendChild(thinkingRow);
    chatBox.scrollTop = chatBox.scrollHeight;
    const updateThinking = (status) => {
      const el = document.getElementById('thinking-live-text');
      if (el) el.textContent = status;
    };

    try {
      const ctx = this.store.retrieveContextForPrompt(prompt, this.pinnedRefIds);
      const lastSvgInConv = [...conv.messages].reverse().find(m => m.svgCode)?.svgCode || '';
      const currentSvg = this.settings.injectCurrentSvg ? (lastSvgInConv || (this.svgEl ? serializeCleanSvg(this.svgEl) : '')) : '';

      const systemPrompt = buildSystemPrompt({
        activeMemories: ctx.activeMemories,
        relevantGens: ctx.relevantGens,
        matchedDefsSnippets: ctx.matchedDefsSnippets,
        currentSvg
      });

      const recentMsgs = conv.messages.slice(-(this.settings.maxContextMessages || 6));
      const res = await generateWithAi({
        settings: this.settings,
        messages: recentMsgs,
        systemPrompt,
        onProgress: updateThinking
      });

      let genId = null;
      if (res.svgCode) {
        const noLoop = /sans\s+jouer\s+en\s+boucle|sans\s+boucle|no\s+loop/i.test(prompt);
        this.timeline.setLoop(!noLoop);
        document.getElementById('btn-tl-loop').classList.toggle('active', !noLoop);
        const gen = await this.archiveSvgGeneration(conv.title, prompt, res.svgCode, false);
        genId = gen.id;
        this.loadSvgIntoStudio(res.svgCode);
        this.timeline.restart();
      }

      conv.messages.push({
        id: 'msg-' + (Date.now() + 1),
        role: 'assistant',
        text: res.text,
        svgCode: res.svgCode || null,
        generationId: genId,
        timestamp: Date.now()
      });

      await this.store.saveConversation(conv);
      this.renderConversationsList();
      this.renderMessages();
    } catch (err) {
      if (err.message === 'NO_API_KEY') {
        conv.messages.push({
          id: 'msg-nokey-' + Date.now(),
          role: 'assistant',
          needsApiKey: true,
          text: `Pour que le chatbot réfléchisse réellement et crée une scène SVG animée originale adaptée à **n'importe quel prompt** (sans modèle préfabriqué), renseignez une clé API dans **IA & Data** :\n• **Google Gemini** (clé gratuite via Google AI Studio : aistudio.google.com)\n• **OpenRouter** (modèles gratuits \`free\` ou Pro)\n• **Groq** (clé gratuite) · **Claude** · **OpenAI** · **Ollama** en local.\n\nVous pouvez aussi cliquer sur **« Copier le Prompt Enrichi »** pour utiliser votre mémoire + références dans un autre LLM puis coller le SVG via **« Coller SVG »**.`,
          timestamp: Date.now()
        });
      } else {
        conv.messages.push({
          id: 'msg-err-' + Date.now(),
          role: 'assistant',
          text: `❌ Erreur IA : ${err.message}`,
          timestamp: Date.now()
        });
      }
      await this.store.saveConversation(conv);
      this.renderMessages();
    } finally {
      thinkingRow.remove();
      this.isGenerating = false;
      sendBtn.disabled = false;
      sendBtn.textContent = 'Générer SVG ▶';
    }
  }

  async handleEnrichSvg(sourceMsg) {
    if (this.isGenerating || !sourceMsg?.svgCode) return;
    const conv = this.getActiveConv();
    if (!conv) return;

    this.isGenerating = true;
    const chatBox = document.getElementById('chat-messages');
    const thinkingRow = document.createElement('div');
    thinkingRow.className = 'msg-row assistant';
    thinkingRow.innerHTML = `<div class="msg-bubble" id="thinking-live-text">✨ Enrichissement vectoriel en cours…</div>`;
    chatBox.appendChild(thinkingRow);
    chatBox.scrollTop = chatBox.scrollHeight;

    try {
      const ctx = this.store.retrieveContextForPrompt(conv.title, this.pinnedRefIds);
      const systemPrompt = buildSystemPrompt({
        activeMemories: ctx.activeMemories,
        relevantGens: ctx.relevantGens,
        matchedDefsSnippets: ctx.matchedDefsSnippets
      });
      const res = await enrichSvgWithAi({
        settings: this.settings,
        currentSvg: sourceMsg.svgCode,
        originalPrompt: conv.title,
        systemPrompt,
        onProgress: (s) => {
          const el = document.getElementById('thinking-live-text');
          if (el) el.textContent = s;
        }
      });

      let genId = null;
      if (res.svgCode) {
        const gen = await this.archiveSvgGeneration(`${conv.title} (Enrichi)`, 'Passe d’enrichissement vectoriel', res.svgCode, false);
        genId = gen.id;
        this.loadSvgIntoStudio(res.svgCode);
        this.timeline.restart();
      }
      conv.messages.push({
        id: 'msg-' + Date.now(),
        role: 'assistant',
        text: res.text,
        svgCode: res.svgCode || null,
        generationId: genId,
        timestamp: Date.now()
      });
      await this.store.saveConversation(conv);
      this.renderConversationsList();
      this.renderMessages();
    } catch (err) {
      this.showToast('Erreur enrichissement : ' + err.message);
    } finally {
      thinkingRow.remove();
      this.isGenerating = false;
    }
  }

  async insertSvgMessageToCurrentConv(title, svgCode) {
    try {
      parseSvgDocument(svgCode);
      const conv = this.getActiveConv();
      if (!conv) return;
      const gen = await this.archiveSvgGeneration(title, `Importé : ${title}`, svgCode, false);
      conv.messages.push({
        id: 'msg-' + Date.now(),
        role: 'assistant',
        text: `Modèle / SVG chargé : **${title}**`,
        svgCode,
        generationId: gen.id,
        timestamp: Date.now()
      });
      await this.store.saveConversation(conv);
      this.renderConversationsList();
      this.renderMessages();
      this.loadSvgIntoStudio(svgCode);
      this.timeline.restart();
    } catch (err) {
      this.showToast('SVG invalide : ' + err.message);
    }
  }

  updateChatContextInfo() {
    const activeMem = this.store.memories.filter(m => m.enabled).length;
    const refs = this.pinnedRefIds.length;
    document.getElementById('chat-context-info').textContent =
      `Mémoire active : ${activeMem} règles · ${refs} référence(s) épinglée(s)`;
  }

  // ======================== MEMORY & ARCHIVE ========================

  extractDefsIds(svgCode) {
    try {
      const doc = parseSvgDocument(svgCode);
      return Array.from(doc.querySelectorAll('defs > [id]')).map(el => el.getAttribute('id'));
    } catch {
      return [];
    }
  }

  async archiveSvgGeneration(title, prompt, svgCode, favorite = false) {
    const doc = parseSvgDocument(svgCode);
    const gen = {
      id: 'gen-' + Date.now() + '-' + Math.floor(Math.random() * 100),
      title,
      prompt,
      svgCode,
      tags: prompt.toLowerCase().split(/\s+/).filter(w => w.length >= 4).slice(0, 8),
      favorite,
      createdAt: Date.now(),
      conversationId: this.activeConvId,
      defsIds: this.extractDefsIds(svgCode),
      palette: extractPalette(doc).slice(0, 8)
    };
    await this.store.saveGeneration(gen);
    this.renderGenerationsArchive();
    return gen;
  }

  renderMemoryRules() {
    const list = document.getElementById('memory-rules-list');
    list.innerHTML = '';
    this.store.memories.forEach(mem => {
      const card = document.createElement('div');
      card.className = 'mem-card' + (mem.enabled ? '' : ' disabled');

      const head = document.createElement('div');
      head.className = 'mem-card-head';

      const left = document.createElement('div');
      left.style.display = 'flex';
      left.style.alignItems = 'center';
      left.style.gap = '6px';

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = mem.enabled;
      chk.onchange = async () => {
        mem.enabled = chk.checked;
        await this.store.saveMemory(mem);
        this.renderMemoryRules();
        this.updateStatusPills();
        this.updateChatContextInfo();
      };

      const cat = document.createElement('span');
      cat.className = 'mem-cat';
      cat.textContent = mem.category;
      left.append(chk, cat);

      const delBtn = document.createElement('button');
      delBtn.className = 'conv-del-btn';
      delBtn.textContent = '✕';
      delBtn.onclick = async () => {
        await this.store.deleteMemory(mem.id);
        this.renderMemoryRules();
        this.updateStatusPills();
      };

      head.append(left, delBtn);

      const txt = document.createElement('div');
      txt.className = 'mem-content';
      txt.textContent = mem.content;

      card.append(head, txt);
      list.appendChild(card);
    });
  }

  renderGenerationsArchive() {
    const list = document.getElementById('generations-archive');
    const q = document.getElementById('archive-search').value.trim().toLowerCase();
    const filtered = this.store.generations.filter(g => {
      if (!q) return true;
      return `${g.title} ${g.prompt} ${(g.defsIds || []).join(' ')}`.toLowerCase().includes(q);
    });
    document.getElementById('archive-count').textContent = String(filtered.length);
    list.innerHTML = '';

    filtered.forEach(g => {
      const card = document.createElement('div');
      card.className = 'archive-card';

      const isPinned = this.pinnedRefIds.includes(g.id);
      card.innerHTML = `
        <div class="archive-title">${g.favorite ? '★ ' : ''}${g.title}</div>
        <div class="archive-meta">${(g.defsIds || []).length} symboles &lt;defs&gt; · ${new Date(g.createdAt).toLocaleDateString('fr-FR')}</div>
      `;

      const actions = document.createElement('div');
      actions.className = 'archive-actions';

      const btnLoad = document.createElement('button');
      btnLoad.className = 'btn-xs';
      btnLoad.textContent = '▶ Aperçu';
      btnLoad.onclick = () => {
        this.loadSvgIntoStudio(g.svgCode);
        this.timeline.restart();
      };

      const btnRef = document.createElement('button');
      btnRef.className = 'btn-xs' + (isPinned ? ' active' : '');
      btnRef.textContent = isPinned ? '📌 En référence' : '📌 Réutiliser';
      btnRef.onclick = () => {
        if (this.pinnedRefIds.includes(g.id)) {
          this.pinnedRefIds = this.pinnedRefIds.filter(id => id !== g.id);
        } else {
          this.pinnedRefIds.push(g.id);
        }
        this.renderGenerationsArchive();
        this.renderPinnedRefsBar();
        this.updateChatContextInfo();
      };

      const btnDel = document.createElement('button');
      btnDel.className = 'btn-xs btn-danger-soft';
      btnDel.textContent = '✕';
      btnDel.onclick = async () => {
        await this.store.deleteGeneration(g.id);
        this.pinnedRefIds = this.pinnedRefIds.filter(id => id !== g.id);
        this.renderGenerationsArchive();
        this.renderPinnedRefsBar();
      };

      actions.append(btnLoad, btnRef, btnDel);
      card.appendChild(actions);
      list.appendChild(card);
    });
  }

  renderPinnedRefsBar() {
    const bar = document.getElementById('pinned-refs-bar');
    bar.innerHTML = '';
    if (this.pinnedRefIds.length === 0) {
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    this.pinnedRefIds.forEach(id => {
      const g = this.store.generations.find(x => x.id === id);
      if (!g) return;
      const pill = document.createElement('span');
      pill.className = 'ref-pill';
      pill.innerHTML = `📌 Réf: ${g.title} <button title="Retirer">✕</button>`;
      pill.querySelector('button').onclick = () => {
        this.pinnedRefIds = this.pinnedRefIds.filter(x => x !== id);
        this.renderPinnedRefsBar();
        this.renderGenerationsArchive();
        this.updateChatContextInfo();
      };
      bar.appendChild(pill);
    });
  }

  // ======================== LIVE STUDIO STAGE ========================

  loadSvgIntoStudio(svgText) {
    const parsedRoot = parseSvgDocument(svgText);
    const imported = document.importNode(parsedRoot, true);
    const mount = document.getElementById('svg-mount');
    mount.innerHTML = '';
    mount.appendChild(imported);
    this.svgEl = imported;
    this.viewBox = parseViewBox(this.svgEl);
    this.selectedTrackId = null;

    this.refreshStudioFromSvg();
    this.fitPreviewToScreen();
    this.timeline.seek(0);
    this.timeline.play();
  }

  refreshStudioFromSvg() {
    if (!this.svgEl) return;
    const styleEl = this.svgEl.querySelector('style');
    this.parsedCss = parseCssText(styleEl ? styleEl.textContent : '');
    this.tracks = extractTimelineTracks(this.parsedCss, this.svgEl);

    const dur = estimateDuration(this.tracks);
    this.timeline.attachSvg(this.svgEl, dur);
    document.getElementById('tl-duration').value = dur.toFixed(1);
    document.getElementById('studio-scrubber').max = String(dur);

    this.renderTimelineTracks();
    this.renderDefsGrid();
    this.refreshTrackInspector();
    this.syncCodeEditor();
  }

  fitPreviewToScreen() {
    const vp = document.getElementById('canvas-viewport');
    const stage = document.getElementById('canvas-stage');
    const rect = vp.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const pad = 20;
    this.zoom = Math.max(0.05, Math.min(2.0, Math.min((rect.width - pad) / this.viewBox.width, (rect.height - pad) / this.viewBox.height)));
    this.panX = (rect.width - this.viewBox.width * this.zoom) / 2;
    this.panY = (rect.height - this.viewBox.height * this.zoom) / 2;
    stage.style.width = `${this.viewBox.width}px`;
    stage.style.height = `${this.viewBox.height}px`;
    stage.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
    document.getElementById('zoom-readout').textContent = `${Math.round(this.zoom * 100)}%`;
  }

  zoomPreview(factor) {
    const vp = document.getElementById('canvas-viewport');
    const stage = document.getElementById('canvas-stage');
    const rect = vp.getBoundingClientRect();
    const prev = this.zoom;
    this.zoom = Math.max(0.05, Math.min(4, prev * factor));
    const ratio = this.zoom / prev;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    this.panX = cx - (cx - this.panX) * ratio;
    this.panY = cy - (cy - this.panY) * ratio;
    stage.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
    document.getElementById('zoom-readout').textContent = `${Math.round(this.zoom * 100)}%`;
  }

  renderTimelineTracks() {
    const dur = this.timeline.duration;
    const filter = document.getElementById('tl-filter').value;
    const q = document.getElementById('tl-search').value.trim().toLowerCase();

    const filtered = this.tracks.filter(tr => {
      if (filter === 'finite' && tr.iterationCount === 'infinite') return false;
      if (filter === 'infinite' && tr.iterationCount !== 'infinite') return false;
      if (q && !tr.selector.toLowerCase().includes(q) && !tr.animName.toLowerCase().includes(q)) return false;
      return true;
    });

    document.getElementById('track-count').textContent = String(filtered.length);
    const list = document.getElementById('timeline-tracks');
    list.innerHTML = '';

    filtered.forEach(tr => {
      const row = document.createElement('div');
      row.className = 'tl-row' + (tr.id === this.selectedTrackId ? ' selected' : '');

      const label = document.createElement('div');
      label.className = 'tl-label';
      label.innerHTML = `<span class="tl-selector-txt" title="${tr.selector}">${tr.selector}</span>`;
      label.onclick = () => this.selectTrack(tr.id);

      const lane = document.createElement('div');
      lane.className = 'tl-lane';

      const bar = document.createElement('div');
      let typeCls = 'type-motion';
      if (tr.iterationCount === 'infinite') typeCls = 'type-infinite';
      else if (tr.timing.includes('steps')) typeCls = 'type-pose';
      else if (tr.animName.toLowerCase().includes('draw')) typeCls = 'type-draw';

      bar.className = `tl-bar ${typeCls}` + (tr.id === this.selectedTrackId ? ' selected' : '');
      const leftPct = Math.min(98, (tr.delay / dur) * 100);
      const effDur = tr.iterationCount === 'infinite' ? Math.max(0.5, dur - tr.delay) : Math.max(0.15, tr.duration);
      const widthPct = Math.max(2, Math.min(100 - leftPct, (effDur / dur) * 100));
      bar.style.left = `${leftPct}%`;
      bar.style.width = `${widthPct}%`;
      bar.textContent = tr.iterationCount === 'infinite' ? `∞ ${tr.animName}` : `${tr.animName} (${tr.duration.toFixed(2)}s)`;

      const handleR = document.createElement('div');
      handleR.className = 'tl-handle-r';
      bar.appendChild(handleR);

      bar.onpointerdown = (e) => {
        e.stopPropagation();
        this.selectTrack(tr.id);
        const laneRect = lane.getBoundingClientRect();
        const startX = e.clientX;
        const origDelay = tr.delay;
        const origDur = tr.duration;
        const isResize = e.target === handleR;

        const onMove = (ev) => {
          const dt = ((ev.clientX - startX) / laneRect.width) * dur;
          if (isResize) {
            const nextDur = Math.max(0.05, Number((origDur + dt).toFixed(2)));
            bar.style.width = `${Math.max(2, Math.min(100 - leftPct, (nextDur / dur) * 100))}%`;
            bar.dataset.pendingDur = String(nextDur);
          } else {
            const nextDelay = Math.max(0, Number((origDelay + dt).toFixed(2)));
            bar.style.left = `${Math.min(98, (nextDelay / dur) * 100)}%`;
            bar.dataset.pendingDelay = String(nextDelay);
          }
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          const styleEl = this.svgEl.querySelector('style');
          if (!styleEl) return;
          if (bar.dataset.pendingDur !== undefined) {
            this.applyCssUpdate(updateTrackInCss(styleEl.textContent, tr.selector, tr.animIndex, { duration: parseFloat(bar.dataset.pendingDur) }));
          } else if (bar.dataset.pendingDelay !== undefined) {
            this.applyCssUpdate(updateTrackInCss(styleEl.textContent, tr.selector, tr.animIndex, { delay: parseFloat(bar.dataset.pendingDelay) }));
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      };

      lane.appendChild(bar);
      row.append(label, lane);
      list.appendChild(row);
    });
  }

  selectTrack(trackId) {
    this.selectedTrackId = trackId;
    this.renderTimelineTracks();
    this.refreshTrackInspector();
    this.switchTabs('studio', 'curves');
  }

  refreshTrackInspector() {
    const noMsg = document.getElementById('no-track-msg');
    const body = document.getElementById('track-inspector-body');
    const tr = this.tracks.find(t => t.id === this.selectedTrackId);
    if (!tr) {
      noMsg.classList.remove('hidden');
      body.classList.add('hidden');
      return;
    }
    noMsg.classList.add('hidden');
    body.classList.remove('hidden');

    document.getElementById('track-title-badge').textContent = tr.selector;
    document.getElementById('trk-delay').value = tr.delay.toFixed(2);
    document.getElementById('trk-duration').value = tr.duration.toFixed(2);
    document.getElementById('trk-iter').value = ['1', '2', '3', 'infinite'].includes(tr.iterationCount) ? tr.iterationCount : '1';
    document.getElementById('trk-fill').value = tr.fillMode || 'none';
    document.getElementById('trk-origin').value = tr.transformOrigin || '';
    this.curveEditor.setValue(tr.timing);

    const kfList = document.getElementById('kf-stops-list');
    kfList.innerHTML = '';
    if (tr.keyframe) {
      tr.keyframe.stops.forEach((stop, idx) => {
        const row = document.createElement('div');
        row.className = 'kf-stop-row';
        const selIn = document.createElement('input');
        selIn.className = 'input-xs';
        selIn.value = stop.selector;
        const declIn = document.createElement('input');
        declIn.className = 'input-sm';
        declIn.value = Object.entries(stop.declarations).map(([k, v]) => `${k}: ${v}`).join('; ');

        const commit = () => {
          const declObj = {};
          declIn.value.split(';').forEach(p => {
            const c = p.indexOf(':');
            if (c > 0) declObj[p.slice(0, c).trim()] = p.slice(c + 1).trim();
          });
          const nextStops = tr.keyframe.stops.map((s, i) => i === idx ? { selector: selIn.value.trim(), declarations: declObj } : s);
          const styleEl = this.svgEl.querySelector('style');
          this.applyCssUpdate(updateKeyframeStopsInCss(styleEl.textContent, tr.keyframe.name, nextStops));
        };
        selIn.onchange = commit;
        declIn.onchange = commit;
        row.append(selIn, declIn);
        kfList.appendChild(row);
      });
    }
  }

  updateSelectedTrackFromInspector() {
    const tr = this.tracks.find(t => t.id === this.selectedTrackId);
    const styleEl = this.svgEl?.querySelector('style');
    if (!tr || !styleEl) return;
    const nextCss = updateTrackInCss(styleEl.textContent, tr.selector, tr.animIndex, {
      delay: parseFloat(document.getElementById('trk-delay').value) || 0,
      duration: parseFloat(document.getElementById('trk-duration').value) || 0.5,
      iterationCount: document.getElementById('trk-iter').value,
      fillMode: document.getElementById('trk-fill').value,
      transformOrigin: document.getElementById('trk-origin').value
    });
    this.applyCssUpdate(nextCss);
  }

  onCurveChanged(timingStr) {
    const tr = this.tracks.find(t => t.id === this.selectedTrackId);
    const styleEl = this.svgEl?.querySelector('style');
    if (!tr || !styleEl) return;
    this.applyCssUpdate(updateTrackInCss(styleEl.textContent, tr.selector, tr.animIndex, { timing: timingStr }));
  }

  deleteSelectedTrack() {
    const tr = this.tracks.find(t => t.id === this.selectedTrackId);
    const styleEl = this.svgEl?.querySelector('style');
    if (!tr || !styleEl) return;
    this.selectedTrackId = null;
    this.applyCssUpdate(removeTrackFromCss(styleEl.textContent, tr.selector, tr.animIndex));
  }

  applyCssUpdate(newCss) {
    const styleEl = this.svgEl.querySelector('style');
    if (styleEl) styleEl.textContent = '\n' + newCss + '\n';
    this.refreshStudioFromSvg();
    this.timeline.applyCurrentStateToAnimations();
  }

  renderDefsGrid() {
    const grid = document.getElementById('defs-grid');
    grid.innerHTML = '';
    const defs = this.svgEl?.querySelector('defs');
    if (!defs) return;
    Array.from(defs.children).forEach(item => {
      const id = item.getAttribute('id');
      const tag = item.tagName.toLowerCase();
      if (!id || tag === 'clippath' || tag === 'pattern') return;

      const card = document.createElement('div');
      card.className = 'def-card';
      const thumb = document.createElement('div');
      thumb.className = 'def-thumb';
      const thumbVb = id.includes('arch') ? `0 0 ${this.viewBox.width} ${this.viewBox.height}` : '-220 -360 440 520';
      thumb.innerHTML = `<svg viewBox="${thumbVb}">${new XMLSerializer().serializeToString(item)}</svg>`;

      const title = document.createElement('div');
      title.className = 'def-id';
      title.textContent = `#${id}`;

      const btnCite = document.createElement('button');
      btnCite.className = 'btn-xs';
      btnCite.textContent = '+ Citer dans prompt';
      btnCite.onclick = () => {
        const input = document.getElementById('chat-input');
        input.value = `${input.value} #${id}`.trim();
        input.focus();
      };

      card.append(thumb, title, btnCite);
      grid.appendChild(card);
    });
  }

  syncCodeEditor() {
    const area = document.getElementById('code-editor-area');
    if (!this.svgEl) { area.value = ''; return; }
    if (this.codeTab === 'css') {
      const styleEl = this.svgEl.querySelector('style');
      area.value = styleEl ? styleEl.textContent.trim() : '';
    } else {
      area.value = serializeCleanSvg(this.svgEl);
    }
  }

  applyCodeEditor() {
    const code = document.getElementById('code-editor-area').value;
    try {
      if (this.codeTab === 'css') {
        this.applyCssUpdate(code);
      } else {
        this.loadSvgIntoStudio(code);
      }
      this.showToast('Code appliqué au SVG !');
    } catch (err) {
      this.showToast('Erreur code : ' + err.message);
    }
  }

  onTimelineTick(t) {
    document.getElementById('tl-timecode').textContent = `${t.toFixed(2).padStart(5, '0')}s`;
    document.getElementById('studio-scrubber').value = t.toFixed(2);
  }

  onTimelineStateChange(st) {
    document.getElementById('btn-tl-play').textContent = st.isPlaying ? '⏸' : '▶';
  }

  showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => t.classList.add('hidden'), 2800);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.chatStudio = new ChatStudioApp();
});
