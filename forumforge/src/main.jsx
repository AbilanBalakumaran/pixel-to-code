import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const DEMO_SOURCES = [
  { id: 'reddit-01', title: 'La vraie question derrière la fin de Jujutsu Kaisen', domain: 'reddit.com/r/anime', url: 'https://www.reddit.com/r/anime/', excerpt: 'Les lecteurs opposent la cohérence émotionnelle de la conclusion à la logique des règles établies par le manga.', date: 'il y a 2 jours', type: 'Forum' },
  { id: 'myanimelist-02', title: 'Pourquoi cette décision divise autant les fans ?', domain: 'myanimelist.net/forum', url: 'https://myanimelist.net/forum/', excerpt: 'Un échange très suivi confronte les arguments sur le rythme, la mise en scène et les attentes construites pendant l’arc final.', date: 'il y a 5 jours', type: 'Forum' },
  { id: 'anilist-03', title: 'Théories et contre-théories sur le dernier épisode', domain: 'anilist.co', url: 'https://anilist.co/forum/', excerpt: 'La communauté compare plusieurs lectures de la scène finale et repère les indices qui soutiennent chaque interprétation.', date: 'il y a 1 semaine', type: 'Discussion' },
  { id: 'youtube-04', title: 'Les détails que la discussion oublie peut-être', domain: 'youtube.com/comments', url: 'https://www.youtube.com/', excerpt: 'Dans les commentaires, une minorité rappelle le contexte de production et propose une lecture moins binaire du débat.', date: 'il y a 1 semaine', type: 'Commentaires' },
];

const DEMO_ANALYSIS = {
  angle: 'Ce n’est pas seulement une querelle sur la fin : c’est un conflit entre deux façons de mesurer la cohérence d’une histoire.',
  ideas: [
    { label: 'Lecture émotionnelle', text: 'La fin fonctionne si elle respecte la trajectoire intime des personnages, même si elle laisse des questions ouvertes.' },
    { label: 'Lecture mécanique', text: 'La fin est jugée sur les règles posées par l’univers et sur la capacité de l’auteur à payer ses promesses narratives.' },
    { label: 'Point de friction', text: 'Les deux camps utilisent le mot « cohérence », mais ne parlent pas de la même cohérence.' },
  ],
  tensions: [
    { side: 'POUR', text: 'Une conclusion ouverte peut être le choix le plus honnête pour une histoire centrée sur la perte.' },
    { side: 'CONTRE', text: 'Une émotion forte ne compense pas une règle narrative abandonnée au dernier moment.' },
  ],
  script: `ACCROCHE\nPourquoi une même fin peut-elle être brillante pour certains… et complètement ratée pour d’autres ?\n\nCONTEXTE\nDepuis la conclusion de l’arc final, les forums anime tournent autour d’un désaccord très précis : faut-il juger une fin sur l’émotion qu’elle produit, ou sur les règles qu’elle a elle-même établies ?\n\nDÉVELOPPEMENT\nLe premier camp défend une lecture émotionnelle. Pour lui, une histoire n’est pas un contrat comptable. Si la dernière décision respecte la trajectoire des personnages, les zones d’ombre deviennent une partie du propos.\n\nEn face, une autre lecture réclame une logique plus mécanique. Les indices, les pouvoirs et les promesses narratives doivent aboutir. Sinon, la surprise ressemble moins à un choix qu’à une sortie de secours.\n\nTRANSITION\nLe détail intéressant, c’est que les deux camps emploient le même mot : cohérence. Mais ils ne mesurent pas la même chose.\n\nCONCLUSION\nLe débat ne permet donc pas de trancher définitivement la qualité de la fin. Il montre surtout ce que chacun attend d’un anime : une émotion qui reste, ou une mécanique qui tient. Et vous, de quel côté placez-vous la cohérence ?`,
};

const STEPS = [
  { id: 'collect', number: '01', label: 'Collecter', caption: 'Trouver les discussions' },
  { id: 'analyze', number: '02', label: 'Raisonner', caption: 'Cartographier les idées' },
  { id: 'script', number: '03', label: 'Écrire', caption: 'Relire la narration' },
  { id: 'montage', number: '04', label: 'Monter', caption: 'Préparer les scènes' },
];

const SCENES = [
  { id: 1, tag: 'OUVERTURE', duration: '00:00 — 00:04', seconds: 4, title: 'Le paradoxe de la fin', description: 'Fond animé sombre, titre en surimpression et question d’accroche.', image: 'NIGHT / CITY', imageUrl: '', narration: 'Pourquoi une même fin peut-elle être brillante pour certains… et complètement ratée pour d’autres ?', tone: 'coral' },
  { id: 2, tag: 'CONTEXTE', duration: '00:04 — 00:08', seconds: 4, title: 'Le débat prend forme', description: 'Capture de forum stylisée, titres de discussions et citations courtes.', image: 'THREAD / BOARD', imageUrl: '', narration: 'Depuis la conclusion de l’arc final, les forums anime tournent autour d’un désaccord très précis.', tone: 'ink' },
  { id: 3, tag: 'ARGUMENT 01', duration: '00:08 — 00:12', seconds: 4, title: 'La lecture émotionnelle', description: 'Visuel horizontal de personnage en silhouette, texte de narration à gauche.', image: 'CHARACTER / SHADOW', imageUrl: '', narration: 'Le premier camp défend une lecture émotionnelle : une histoire n’est pas un contrat comptable.', tone: 'paper' },
  { id: 4, tag: 'ARGUMENT 02', duration: '00:12 — 00:16', seconds: 4, title: 'La lecture mécanique', description: 'Schéma de règles, flèches et indices relevés dans les échanges.', image: 'RULES / MAP', imageUrl: '', narration: 'En face, une autre lecture réclame une logique plus mécanique : les promesses narratives doivent aboutir.', tone: 'red' },
  { id: 5, tag: 'CONCLUSION', duration: '00:16 — 00:20', seconds: 4, title: 'Deux façons de mesurer', description: 'Retour à la question initiale, call-to-action commentaire.', image: 'SPLIT / FRAME', imageUrl: '', narration: 'Et vous, de quel côté placez-vous la cohérence : dans l’émotion qui reste ou dans la mécanique qui tient ?', tone: 'coral' },
];

const SOURCE_FILTERS = [
  { id: 'forums', label: 'Forums', types: ['Forum', 'Discussion'] },
  { id: 'comments', label: 'Commentaires', types: ['Commentaires'] },
  { id: 'blogs', label: 'Blogs', types: ['Article', 'Blog'] },
  { id: 'videos', label: 'Vidéos', types: ['Vidéo'] },
];
const STORAGE_KEY = 'forumforge-project-v1';
const DEMO_ANIME = { title: 'Jujutsu Kaisen', japaneseTitle: '呪術廻戦', synopsis: 'Un anime d’action surnaturelle où les choix des personnages et les règles de leur monde nourrissent autant les débats que les combats.', source: 'Déduit de la requête et des discussions sélectionnées', confidence: 'ÉLEVÉE', coverUrl: 'https://cdn.myanimelist.net/images/anime/1171/109222l.jpg' };
const NAV_ITEMS = [{ id: 'production', label: 'Production', icon: 'play' }, { id: 'subjects', label: 'Sujets', icon: 'search' }, { id: 'history', label: 'Historique', icon: 'history' }, { id: 'settings', label: 'Paramètres', icon: 'settings' }];
const THEMES = [
  { id: 'ending', index: '01', eyebrow: 'DÉBAT / FIN', title: 'Les fins qui divisent', description: 'Pourquoi une conclusion peut-elle rendre une communauté impossible à départager ?', query: 'anime fin controversée débat forum', tone: 'coral', meta: 'Débat · 5 scènes' },
  { id: 'theory', index: '02', eyebrow: 'THÉORIE / INDICE', title: 'La théorie qui tient debout', description: 'Recouper les indices, les contre-arguments et le détail que tout le monde a oublié.', query: 'anime théorie indices explication forum', tone: 'ink', meta: 'Théorie · 4 scènes' },
  { id: 'character', index: '03', eyebrow: 'PERSONNAGE / ARC', title: 'Le personnage sous-estimé', description: 'Faire émerger l’argument caché derrière un personnage que les discussions négligent.', query: 'anime personnage sous-estimé débat fans', tone: 'paper', meta: 'Analyse · 5 scènes' },
  { id: 'powerscaling', index: '04', eyebrow: 'POWER SCALING', title: 'Qui gagnerait vraiment ?', description: 'Comparer les arguments de puissance sans laisser le bruit du fandom décider à la place des faits.', query: 'anime power scaling débat arguments forum', tone: 'red', meta: 'Comparaison · 6 scènes' },
  { id: 'adaptation', index: '05', eyebrow: 'MANGA / ANIME', title: 'L’adaptation a-t-elle trahi l’idée ?', description: 'Mettre face à face la version papier, la mise en scène et les attentes de la communauté.', query: 'adaptation manga anime différence débat forum', tone: 'coral', meta: 'Adaptation · 5 scènes' },
  { id: 'hidden', index: '06', eyebrow: 'DÉTAIL CACHÉ', title: 'Le détail que personne ne voit', description: 'Partir d’un commentaire, vérifier le raisonnement et construire un angle court et solide.', query: 'anime détail caché analyse commentaire forum', tone: 'ink', meta: 'Découverte · 4 scènes' },
];

function Icon({ name, size = 18 }) {
  const paths = {
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" /></>,
    arrow: <><path d="M4 12h15" /><path d="m13 6 6 6-6 6" /></>,
    chevron: <path d="m8 10 4 4 4-4" />,
    link: <><path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1" /><path d="M14 11a5 5 0 0 0-7.1-.1l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1" /></>,
    play: <path d="m9 6 9 6-9 6V6Z" />,
    pause: <><path d="M8 6v12" /><path d="M16 6v12" /></>,
    download: <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 20h16" /></>,
    history: <><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M12 7v5l3 2" /></>,
    settings: <><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" /><path d="M19 12h2M3 12h2M12 3v2M12 19v2" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  };
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name] || paths.plus}</svg>;
}

function ThemeLibrary({ onSelect }) {
  return <div className="theme-shell">
    <header className="theme-topbar"><div className="brand"><span className="brand-mark">FF/</span><span>ForumForge</span></div><span className="theme-version">ANIME DEBATE LAB · v0.1</span></header>
    <main className="theme-main">
      <div className="theme-kicker"><span className="red-line" /> BIBLIOTHÈQUE DE SUJETS</div>
      <h1>Choisis un thème.<br /><em>On fabrique le film.</em></h1>
      <p className="theme-intro">Pars d’une question qui mérite une vidéo. ForumForge collecte les discussions, construit le raisonnement et prépare un montage horizontal.</p>
      <div className="theme-toolbar"><span>6 angles prêts à lancer</span><span className="theme-toolbar-note">1 thème → 1 script → 1 vidéo</span></div>
      <section className="theme-grid" aria-label="Thèmes à aborder">{THEMES.map((theme) => <button key={theme.id} className={`theme-card theme-tone-${theme.tone}`} onClick={() => onSelect(theme)}><div className="theme-card-top"><span>{theme.index}</span><span>{theme.eyebrow}</span></div><div className="theme-graphic"><span>{theme.id === 'ending' ? 'VS' : theme.id === 'theory' ? '?' : theme.id === 'character' ? '01' : theme.id === 'powerscaling' ? '∞' : theme.id === 'adaptation' ? '↔' : '◌'}</span></div><div className="theme-card-bottom"><h2>{theme.title}</h2><p>{theme.description}</p><div className="theme-meta"><span>{theme.meta}</span><Icon name="arrow" size={15} /></div></div></button>)}</section>
      <footer className="theme-footer"><span><span className="brand-mark small">FF/</span> Une idée de communauté, racontée proprement.</span><span>Les sources restent traçables · les opinions restent des opinions</span></footer>
    </main>
  </div>;
}

function App() {
  const [query, setQuery] = useState('Jujutsu Kaisen — la fin divise les fans');
  const [sources, setSources] = useState(DEMO_SOURCES);
  const [selectedIds, setSelectedIds] = useState(new Set(DEMO_SOURCES.map((source) => source.id)));
  const [activeFilters, setActiveFilters] = useState(new Set(['forums', 'comments']));
  const [analysis, setAnalysis] = useState(DEMO_ANALYSIS);
  const [script, setScript] = useState(DEMO_ANALYSIS.script);
  const [stage, setStage] = useState('collect');
  const [tab, setTab] = useState('sources');
  const [busy, setBusy] = useState(false);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [toast, setToast] = useState('Mode démo prêt · les clés API restent côté serveur');
  const [activeScene, setActiveScene] = useState(2);
  const [scenes, setScenes] = useState(SCENES);
  const [view, setView] = useState('themes');
  const [section, setSection] = useState('subjects');
  const [anime, setAnime] = useState(DEMO_ANIME);
  const [visuals, setVisuals] = useState([]);
  const [videoUrl, setVideoUrl] = useState('');
  const [renderingVideo, setRenderingVideo] = useState(false);
  const [providers, setProviders] = useState({ tavily: false, gemini: false, voice: false });
  const [hydrated, setHydrated] = useState(false);

  const selectedSources = useMemo(() => sources.filter((source) => selectedIds.has(source.id)), [sources, selectedIds]);
  const visibleSources = useMemo(() => {
    const selectedTypes = new Set(SOURCE_FILTERS.filter((filter) => activeFilters.has(filter.id)).flatMap((filter) => filter.types));
    return sources.filter((source) => !selectedTypes.size || selectedTypes.has(source.type));
  }, [activeFilters, sources]);
  const wordCount = script.trim() ? script.trim().split(/\s+/).length : 0;
  const readingTime = Math.max(1, Math.round(wordCount / 140));
  const projectName = query.split(/[—–-]/)[0].trim() || 'Projet sans titre';

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved) {
        setQuery(saved.query || query);
        setSources(Array.isArray(saved.sources) && saved.sources.length ? saved.sources : DEMO_SOURCES);
        setSelectedIds(new Set(Array.isArray(saved.selectedIds) ? saved.selectedIds : DEMO_SOURCES.map((source) => source.id)));
        setAnalysis(saved.analysis || DEMO_ANALYSIS);
        setScript(saved.script || DEMO_ANALYSIS.script);
        setScenes(Array.isArray(saved.scenes) && saved.scenes.length ? saved.scenes : SCENES);
        setStage(saved.stage || 'collect');
      }
    } catch {
      // Une sauvegarde locale corrompue ne doit pas empêcher l’ouverture du studio.
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    fetch('/api/health')
      .then((response) => response.ok ? response.json() : null)
      .then((data) => data?.providers && setProviders(data.providers))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ query, sources, selectedIds: [...selectedIds], analysis, script, scenes, stage }));
    } catch {
      // Le studio reste utilisable même si le navigateur bloque le stockage local.
    }
  }, [analysis, hydrated, query, scenes, script, selectedIds, sources, stage]);

  function notify(message) {
    setToast(message);
  }

  function updateScene(id, field, value) {
    setScenes((current) => current.map((scene) => scene.id === id ? { ...scene, [field]: value } : scene));
  }

  function scenesForApi() {
    return scenes.map((scene) => ({ ...scene, imageUrl: String(scene.imageUrl || '').startsWith('data:') ? '' : scene.imageUrl }));
  }

  function selectTheme(theme) {
    setQuery(theme.query);
    setView('studio');
    setSection('production');
    setStage('collect');
    notify(`Thème « ${theme.title} » sélectionné · prêt à lancer`);
  }

  function toggleSource(id) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function toggleFilter(id) {
    setActiveFilters((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function updateProviderState(data) {
    if (data?.mode === 'tavily') setProviders((current) => ({ ...current, tavily: true }));
    if (data?.mode === 'gemini') setProviders((current) => ({ ...current, gemini: true }));
  }

  async function collectSources() {
    setBusy(true);
    notify('Collecte en cours · lecture des discussions publiques');
    try {
      const response = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) });
      const data = await response.json();
      const nextSources = data.sources?.length ? data.sources : DEMO_SOURCES;
      setSources(nextSources);
      setSelectedIds(new Set(nextSources.map((source) => source.id)));
      updateProviderState(data);
      setStage('collect');
      notify(data.mode === 'tavily' ? 'Collecte Tavily terminée · sélectionnez les sources fortes' : 'Mode démo · sources prêtes pour l’analyse');
    } catch {
      setSources(DEMO_SOURCES);
      setSelectedIds(new Set(DEMO_SOURCES.map((source) => source.id)));
      notify('Serveur indisponible · retour au jeu de données démo');
    } finally {
      setBusy(false);
    }
  }

  async function analyzeSources() {
    if (!selectedSources.length) return notify('Sélectionnez au moins une source pour raisonner');
    setBusy(true);
    notify('Analyse éditoriale · extraction des tensions et raisonnements');
    try {
      const response = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sources: selectedSources }) });
      const data = await response.json();
      setAnalysis(data.analysis || DEMO_ANALYSIS);
      setScript(data.analysis?.script || DEMO_ANALYSIS.script);
      updateProviderState(data);
      setTab('analysis');
      setStage('analyze');
      notify(data.mode === 'gemini' ? 'Analyse Gemini terminée · angle éditorial trouvé' : 'Analyse démo terminée · angle éditorial trouvé');
    } catch {
      setAnalysis(DEMO_ANALYSIS);
      setScript(DEMO_ANALYSIS.script);
      setTab('analysis');
      setStage('analyze');
      notify('Analyse de secours activée');
    } finally {
      setBusy(false);
    }
  }

  function saveScript() {
    setStage('script');
    notify('Script sauvegardé dans le dossier de production');
  }

  async function previewVoice() {
    if (voicePlaying) {
      window.speechSynthesis?.cancel();
      setVoicePlaying(false);
      notify('Prévisualisation arrêtée');
      return;
    }
    try { await fetch('/api/voice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: script }) }); } catch {}
    if (!window.speechSynthesis) return notify('La voix de prévisualisation dépend de la Web Speech API du navigateur');
    const utterance = new SpeechSynthesisUtterance(script.replace(/^[A-ZÀ-Ÿ ]+$/gm, '').replace(/\n+/g, ' '));
    utterance.lang = 'fr-FR';
    utterance.rate = 0.94;
    utterance.pitch = 0.98;
    utterance.onend = () => setVoicePlaying(false);
    utterance.onerror = () => setVoicePlaying(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setVoicePlaying(true);
    setStage('script');
    notify('Voix off en prévisualisation dans le navigateur');
  }

  async function prepareMontage() {
    setBusy(true);
    try { await fetch('/api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scenes: scenesForApi(), script }) }); } catch {}
    setStage('montage');
    setBusy(false);
    notify('Storyboard horizontal prêt · chaque scène peut recevoir son visuel');
  }

  function addVisual(url) {
    if (url && !visuals.includes(url)) setVisuals((current) => [...current, url]);
  }

  function reorderScene(id, direction) {
    setScenes((current) => {
      const index = current.findIndex((scene) => scene.id === id);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  }

  function handleSceneImage(id, event) {
    const file = event.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return notify('Choisissez un fichier image valide');
    if (file.size > 8 * 1024 * 1024) return notify('Image trop lourde · utilisez un fichier de moins de 8 Mo');
    const reader = new FileReader();
    reader.onload = () => { const url = String(reader.result); addVisual(url); updateScene(id, 'imageUrl', url); };
    reader.readAsDataURL(file);
  }

  async function generateVideo() {
    if (renderingVideo) return;
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return notify('Ce navigateur ne peut pas exporter la vidéo. Utilisez Chrome ou Edge.');
    setRenderingVideo(true);
    notify('Rendu vidéo en cours · création des scènes et des sous-titres');
    try {
      await fetch('/api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scenes: scenesForApi(), script }) });
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const context = canvas.getContext('2d');
      if (!context || !scenes.length) throw new Error('Storyboard vide');

      const loadSafeImage = (url) => new Promise((resolve) => {
        if (!url) return resolve(null);
        const image = new Image();
        if (!url.startsWith('data:')) image.crossOrigin = 'anonymous';
        image.onload = () => {
          try {
            const probe = document.createElement('canvas');
            probe.width = 2;
            probe.height = 2;
            probe.getContext('2d').drawImage(image, 0, 0, 2, 2);
            probe.getContext('2d').getImageData(0, 0, 1, 1);
            resolve(image);
          } catch {
            resolve(null);
          }
        };
        image.onerror = () => resolve(null);
        image.src = url;
      });
      const loadedImages = new Map(await Promise.all(scenes.map(async (scene) => [scene.id, await loadSafeImage(scene.imageUrl)])));
      const durations = scenes.map((scene) => Math.max(2, Number(scene.seconds) || 4));
      const totalDuration = durations.reduce((sum, seconds) => sum + seconds, 0) * 1000;
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks = [];
      const wrap = (text, maxChars) => {
        const words = String(text || '').split(/\s+/);
        const lines = [];
        let line = '';
        words.forEach((word) => {
          if ((line + ' ' + word).trim().length > maxChars) {
            if (line) lines.push(line);
            line = word;
          } else line = `${line} ${word}`.trim();
        });
        if (line) lines.push(line);
        return lines.slice(0, 3);
      };
      const drawCover = (image) => {
        const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
      };
      const draw = (elapsed) => {
        let offset = 0;
        let sceneIndex = scenes.length - 1;
        scenes.some((scene, index) => {
          const sceneDuration = durations[index] * 1000;
          if (elapsed < offset + sceneDuration) { sceneIndex = index; return true; }
          offset += sceneDuration;
          return false;
        });
        const scene = scenes[sceneIndex] || scenes[0];
        const image = loadedImages.get(scene.id);
        const hue = scene.tone === 'paper' ? '#b99b75' : scene.tone === 'red' ? '#823d42' : scene.tone === 'ink' ? '#1a1c27' : '#9d4f4a';
        const gradient = context.createLinearGradient(0, 0, 1280, 720);
        gradient.addColorStop(0, hue);
        gradient.addColorStop(1, '#171717');
        context.fillStyle = gradient;
        context.fillRect(0, 0, 1280, 720);
        if (image) drawCover(image);
        context.fillStyle = 'rgba(12, 12, 13, .55)';
        context.fillRect(0, 0, 1280, 720);
        context.fillStyle = 'rgba(12, 12, 13, .72)';
        context.fillRect(0, 510, 1280, 210);
        context.fillStyle = '#f2e8d5';
        context.font = '600 22px monospace';
        context.fillText(`FORUMFORGE  /  SCÈNE ${String(scene.id).padStart(2, '0')}`, 72, 75);
        context.fillStyle = '#f38a74';
        context.font = '700 18px monospace';
        context.fillText(scene.tag, 72, 145);
        context.fillStyle = '#fbf6ea';
        context.font = '700 62px Arial';
        wrap(scene.title, 26).slice(0, 2).forEach((line, index) => context.fillText(line, 72, 280 + (index * 75)));
        context.fillStyle = 'rgba(251,246,234,.94)';
        context.font = '26px Arial';
        wrap(scene.narration || scene.description, 74).slice(0, 2).forEach((line, index) => context.fillText(line, 72, 575 + (index * 36)));
        context.fillStyle = 'rgba(242,232,213,.34)';
        context.fillRect(72, 654, 1136, 3);
        context.fillStyle = '#f38a74';
        context.fillRect(72, 654, 1136 * Math.min(1, elapsed / totalDuration), 3);
        context.font = '18px monospace';
        context.fillStyle = '#f2e8d5';
        context.fillText(`${image ? 'IMAGE 16:9' : 'FOND DE SECOURS'}  ·  SOUS-TITRES INTÉGRÉS  ·  VOIX OFF À AJOUTER`, 72, 695);
      };
      const videoReady = new Promise((resolve, reject) => {
        recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
        recorder.onerror = () => reject(new Error('Le navigateur a interrompu le rendu vidéo'));
      });
      recorder.start();
      const started = performance.now();
      const animate = (now) => {
        const elapsed = now - started;
        draw(elapsed);
        if (elapsed < totalDuration) requestAnimationFrame(animate); else recorder.stop();
      };
      requestAnimationFrame(animate);
      const blob = await videoReady;
      stream.getTracks().forEach((track) => track.stop());
      setVideoUrl(URL.createObjectURL(blob));
      setStage('montage');
      setRenderingVideo(false);
      notify('Vidéo prête · images 16:9 et sous-titres intégrés');
    } catch (error) {
      console.error('[video]', error);
      setRenderingVideo(false);
      notify('Rendu impossible · vérifiez les images (URL CORS ou fichiers locaux) et réessayez');
    }
  }

  function exportProject() {
    const payload = { project: 'ForumForge', query, createdAt: new Date().toISOString(), sources: selectedSources, analysis, script, scenes, voice: { mode: providers.voice ? 'provider-ready' : 'browser-preview', durationEstimateSeconds: Math.round(wordCount / 2.3) }, providers };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'forumforge-production-pack.json';
    anchor.click();
    URL.revokeObjectURL(url);
    notify('Dossier JSON exporté · prêt pour une étape de rendu vidéo');
  }

  const activeStep = STEPS.findIndex((item) => item.id === stage);

  if (view === 'themes') return <ThemeLibrary onSelect={selectTheme} />;
  if (section === 'history') return <div className="simple-view"><div className="simple-view-head"><span className="brand-mark">FF/</span><h1>Historique des exports</h1><button className="ghost-button" onClick={() => setSection('production')}>Retour à la production</button></div><div className="history-card"><span className="eyebrow">EXPORT LOCAL · #001</span><h2>{anime.title} · {projectName}</h2><p>{videoUrl ? 'Un premier cut WebM est disponible dans cette session.' : 'Aucun export vidéo final dans cette session. Le dossier de production reste sauvegardé localement.'}</p>{videoUrl && <video controls src={videoUrl} />}</div></div>;
  if (section === 'settings') return <div className="simple-view"><div className="simple-view-head"><span className="brand-mark">FF/</span><h1>Paramètres du studio</h1><button className="ghost-button" onClick={() => setSection('production')}>Retour à la production</button></div><div className="settings-grid"><div className="settings-card"><span className="eyebrow">FORMAT</span><strong>1920 × 1080</strong><p>Montage horizontal longue vidéo · 16:9 FHD.</p></div><div className="settings-card"><span className="eyebrow">FOURNISSEURS</span><strong>{providers.tavily || providers.gemini ? 'Connectés côté serveur' : 'Mode démo'}</strong><p>Les secrets ne sont jamais inclus dans le bundle navigateur.</p></div><div className="settings-card"><span className="eyebrow">VOIX</span><strong>{providers.voice ? 'Fournisseur prêt' : 'Web Speech API'}</strong><p>La piste audio réelle reste à brancher au rendu final.</p></div></div></div>;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">FF/</span><span>ForumForge</span><b className="brand-badge">STUDIO PRO</b></div>
        <div className="side-rule" />
        <div className="file-label">ESPACE DE TRAVAIL</div>
        <nav className="studio-nav" aria-label="Navigation principale">{NAV_ITEMS.map((item) => <button key={item.id} className={`studio-nav-item ${section === item.id ? 'is-active' : ''}`} onClick={() => { setSection(item.id); if (item.id === 'production') setView('studio'); if (item.id === 'subjects') setView('themes'); }}><Icon name={item.icon} size={16} /><span>{item.label}</span>{item.id === 'production' && <small>01</small>}</button>)}</nav>
        <div className="file-label step-label">PIPELINE</div>
        <div className="project-card"><span className="project-number">#001 · 16:9 FHD</span><strong>{anime.title || projectName}</strong><span className="project-meta">{query || 'Sujet à définir'} · {scenes.length} scènes</span></div>
        <nav className="step-nav" aria-label="Étapes de production">
          {STEPS.map((step, index) => (
            <button key={step.id} className={`step-item ${stage === step.id ? 'is-active' : ''} ${index < activeStep ? 'is-done' : ''}`} onClick={() => setStage(step.id)}>
              <span className="step-number">{index < activeStep ? <Icon name="check" size={14} /> : step.number}</span>
              <span><strong>{step.label}</strong><small>{step.caption}</small></span>
            </button>
          ))}
        </nav>
        <div className="side-bottom"><div className="file-label">ÉTAT DU SYSTÈME</div><div className="system-status"><span className={`status-dot ${providers.tavily || providers.gemini ? 'is-live' : ''}`} /> <span>{providers.tavily || providers.gemini ? 'Fournisseurs connectés' : 'Mode démo actif'}</span></div><p>{providers.tavily || providers.gemini ? 'Tavily et Gemini répondent côté serveur. Les clés restent invisibles.' : 'Tavily et Gemini se branchent côté serveur. Aucun secret ne passe dans l’interface.'}</p></div>
      </aside>

      <main className="main-content">
        <header className="topbar"><div className="breadcrumbs"><button className="back-to-themes" onClick={() => { setSection('subjects'); setView('themes'); }}>SUJETS</button><span>/</span><strong>PRODUCTION · {anime.title.toUpperCase()}</strong></div><div className="top-actions"><button className="ghost-button" onClick={exportProject}><Icon name="download" size={15} /> Exporter le dossier</button><span className="version-stamp">v0.1 · brouillon</span></div></header>

        <section className="hero"><div className="hero-kicker"><span className="red-line" /> FICHE D’ANGLE · 02.12.2026</div><h1>{projectName}<br /><em>en débat.</em></h1><p className="hero-intro">On ne cherche pas la vérité d’un forum. On cherche le raisonnement qui mérite d’être raconté.</p><div className="hero-stats"><div><span>Sources retenues</span><strong>{selectedSources.length.toString().padStart(2, '0')}</strong></div><div><span>Arguments isolés</span><strong>{analysis.ideas?.length?.toString().padStart(2, '0') || '03'}</strong></div><div><span>Format de sortie</span><strong>16:9</strong></div></div></section>

        <section className="anime-card"><div className="anime-cover">{anime.coverUrl ? <img src={anime.coverUrl} alt={anime.title} /> : <span>ANIME</span>}</div><div className="anime-copy"><div className="anime-card-head"><span className="eyebrow">ANIME IDENTIFIÉ · {anime.confidence}</span><span className="source-chip">{anime.source}</span></div><h2>{anime.title} {anime.japaneseTitle && <small>{anime.japaneseTitle}</small>}</h2><p>{anime.synopsis}</p><div className="anime-facts"><span><b>{visuals.length}</b> visuels disponibles</span><span><b>{selectedSources.length}</b> sources liées</span><span><b>16:9</b> format de sortie</span></div></div></section>

        <section className="workspace-grid">
          <div className="workbench">
            <div className="section-heading"><div><span className="eyebrow">01 — COLLECTE</span><h2>De quoi parlent-ils vraiment ?</h2></div><span className="source-count">{visibleSources.length} / {sources.length} sources visibles</span></div>
            <div className="search-box"><Icon name="search" size={19} /><input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && collectSources()} aria-label="Sujet de recherche" /><button onClick={collectSources} disabled={busy}>{busy ? 'Collecte…' : 'Lancer la collecte'} <Icon name="arrow" size={16} /></button></div>
            <div className="filter-row"><span className="filter-label">CHERCHER DANS</span>{SOURCE_FILTERS.map((filter) => <button key={filter.id} className={`filter-pill ${activeFilters.has(filter.id) ? 'is-on' : ''}`} onClick={() => toggleFilter(filter.id)}>{filter.label}</button>)}<span className="filter-note">Cliquez pour filtrer · requête enrichie automatiquement</span></div>

            <div className="subnav"><button className={tab === 'sources' ? 'active' : ''} onClick={() => setTab('sources')}>Sources <span>{sources.length}</span></button><button className={tab === 'analysis' ? 'active' : ''} onClick={() => setTab('analysis')}>Carte des idées <span>{analysis.ideas?.length || 3}</span></button></div>

            {tab === 'sources' ? <div className="source-list">{visibleSources.map((source, index) => <article className={`source-card ${selectedIds.has(source.id) ? 'is-selected' : ''}`} key={source.id}><button className="select-box" onClick={() => toggleSource(source.id)} aria-label={`Sélectionner ${source.title}`}>{selectedIds.has(source.id) && <Icon name="check" size={14} />}</button><div className="source-index">{String(index + 1).padStart(2, '0')}</div><div className="source-body"><div className="source-meta"><span className="source-type">{source.type}</span><span>{source.domain}</span><span>·</span><span>{source.date}</span></div><h3>{source.title}</h3><p>{source.excerpt}</p><a href={source.url} target="_blank" rel="noreferrer"><Icon name="link" size={13} /> Ouvrir la discussion</a></div></article>)}{!visibleSources.length && <div className="empty-state">Aucune source dans ces filtres. Réactivez un canal de recherche.</div>}</div> : <div className="analysis-panel"><div className="angle-card"><span className="eyebrow">ANGLE ÉDITORIAL</span><p>{analysis.angle}</p></div><div className="idea-grid">{analysis.ideas?.map((idea, index) => <article className="idea-card" key={idea.label}><span className="idea-number">0{index + 1}</span><div><span className="idea-label">{idea.label}</span><p>{idea.text}</p></div></article>)}</div><div className="tension-box"><div className="eyebrow">POINT DE TENSION</div>{analysis.tensions?.map((tension) => <div className="tension-row" key={tension.side}><b>{tension.side}</b><span>{tension.text}</span></div>)}</div></div>}

            <div className="workbench-footer"><span><strong>{selectedSources.length}</strong> sources sélectionnées · <strong>{analysis.ideas?.length || 3}</strong> axes repérés</span><button className="primary-button" onClick={analyzeSources} disabled={busy || !selectedSources.length}>Transformer en raisonnement <Icon name="arrow" size={16} /></button></div>
          </div>

          <aside className="production-panel"><div className="panel-header"><div><span className="eyebrow">FICHE DE PRODUCTION</span><h2>Du fil au film.</h2></div><span className="panel-stamp">FF/001</span></div><div className="production-divider" />
            <div className="production-block"><div className="block-top"><span className="block-index">02</span><span className="block-label">SCRIPT VIDÉO</span><span className="block-status">{stage === 'script' || stage === 'montage' ? 'PRÊT' : 'À RELIRE'}</span></div><h3>Une fin, deux définitions<br />de la cohérence.</h3><p className="block-copy">Le script met en scène le désaccord sans choisir un camp à la place de la communauté.</p><div className="script-metrics"><div><strong>{wordCount}</strong><span>mots</span></div><div><strong>{readingTime}:0{Math.max(0, Math.round((wordCount / 140 % 1) * 60))}</strong><span>lecture</span></div><div><strong>FR</strong><span>langue</span></div></div><button className="outline-button" onClick={() => setStage('script')}>Ouvrir le script <Icon name="arrow" size={15} /></button></div>
            <div className="production-block voice-block"><div className="block-top"><span className="block-index">03</span><span className="block-label">VOIX OFF</span><span className="block-status neutral">{providers.voice ? 'TTS CONFIGURABLE' : 'BROWSER PREVIEW'}</span></div><div className="voice-player"><button className="play-button" onClick={previewVoice}><Icon name={voicePlaying ? 'pause' : 'play'} size={17} /></button><div className="waveform" aria-hidden="true">{Array.from({ length: 28 }, (_, index) => <i key={index} style={{ height: `${12 + ((index * 17) % 25)}px` }} className={voicePlaying && index < 15 ? 'is-playing' : ''} />)}</div><span className="voice-time">{voicePlaying ? 'LIVE' : '01:22'}</span></div><p className="tiny-note">{providers.voice ? 'Le contrat audio est configuré côté serveur ; la prévisualisation utilise encore le navigateur.' : 'Prévisualisation locale · ajoutez un fournisseur TTS pour produire un fichier audio.'}</p></div>
            <div className="production-block montage-block"><div className="block-top"><span className="block-index">04</span><span className="block-label">MONTAGE HORIZONTAL</span><span className="block-status">{stage === 'montage' ? 'PRÊT' : '5 SCÈNES'}</span></div><div className="mini-storyboard">{scenes.slice(0, 3).map((scene) => <button key={scene.id} className={`mini-scene tone-${scene.tone} ${activeScene === scene.id ? 'active' : ''}`} onClick={() => { setActiveScene(scene.id); setStage('montage'); }}><span>{String(scene.id).padStart(2, '0')}</span><small>{scene.image}</small></button>)}</div><button className="primary-button full-button" onClick={prepareMontage} disabled={busy}>Préparer le storyboard <Icon name="arrow" size={16} /></button></div>
          </aside>
        </section>

        <section className={`script-editor ${stage === 'script' ? 'is-open' : ''}`}><div className="script-editor-head"><div><span className="eyebrow">03 — ÉCRITURE</span><h2>Relire avant d’enregistrer.</h2></div><div className="editor-actions"><button className="ghost-button" onClick={previewVoice}><Icon name={voicePlaying ? 'pause' : 'play'} size={14} /> {voicePlaying ? 'Arrêter la voix' : 'Prévisualiser la voix'}</button><button className="primary-button" onClick={saveScript}>Sauvegarder le script <Icon name="check" size={15} /></button></div></div><textarea value={script} onChange={(event) => setScript(event.target.value)} aria-label="Script vidéo éditable" /><div className="editor-footer"><span>Structure détectée · accroche · contexte · développement · transition · conclusion</span><span><strong>{wordCount}</strong> mots · lecture estimée {readingTime} min</span></div></section>

        <section className="storyboard-section"><div className="section-heading"><div><span className="eyebrow">04 — STORYBOARD</span><h2>Voir le film avant le rendu.</h2></div><div className="storyboard-actions"><button className="ghost-button" onClick={exportProject}><Icon name="download" size={15} /> Exporter le plan</button><button className="primary-button" onClick={generateVideo} disabled={renderingVideo}>{renderingVideo ? 'Rendu en cours…' : 'Générer la vidéo'} <Icon name="play" size={14} /></button></div></div><div className="timeline">{scenes.map((scene) => <article key={scene.id} className={`scene-card tone-${scene.tone} ${activeScene === scene.id ? 'is-active' : ''}`} onClick={() => { setActiveScene(scene.id); setStage('montage'); }}><div className="scene-visual" style={scene.imageUrl ? { backgroundImage: `linear-gradient(140deg, rgba(0,0,0,.12), rgba(0,0,0,.68)), url(${scene.imageUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}><span className="scene-number">{String(scene.id).padStart(2, '0')}</span><span className="scene-image-label">{scene.image}</span><span className="scene-overlay">{scene.imageUrl ? 'IMAGE ASSOCIÉE' : 'IMAGE À ASSOCIER'} <Icon name="plus" size={13} /></span></div><div className="scene-info"><div><span className="scene-tag">{scene.tag}</span><span className="scene-duration">{scene.seconds}s · {scene.motion || 'zoom-in'}</span></div><h3>{scene.title}</h3><p>{scene.description}</p><div className="scene-edit-grid"><label className="scene-edit-field">IMAGE HORIZONTALE<input type="url" value={String(scene.imageUrl || '').startsWith('data:') ? '' : (scene.imageUrl || '')} placeholder="URL publique ou visuel anime" onClick={(event) => event.stopPropagation()} onChange={(event) => { updateScene(scene.id, 'imageUrl', event.target.value); addVisual(event.target.value); }} /></label><label className="scene-edit-field file-field">OU IMPORTER UN FICHIER<input type="file" accept="image/*" onClick={(event) => event.stopPropagation()} onChange={(event) => handleSceneImage(scene.id, event)} /></label><div className="scene-motion-row"><label className="scene-edit-field">MOUVEMENT<select value={scene.motion || 'zoom-in'} onClick={(event) => event.stopPropagation()} onChange={(event) => updateScene(scene.id, 'motion', event.target.value)}><option value="zoom-in">Zoom avant</option><option value="zoom-out">Dézoom</option><option value="pan-left">Panoramique gauche</option><option value="pan-right">Panoramique droite</option></select></label><label className="scene-edit-field">DURÉE<input type="number" min="2" max="90" value={scene.seconds} onClick={(event) => event.stopPropagation()} onChange={(event) => updateScene(scene.id, 'seconds', Number(event.target.value))} /></label></div><div className="scene-order"><button type="button" onClick={(event) => { event.stopPropagation(); reorderScene(scene.id, -1); }}>↑ Monter</button><button type="button" onClick={(event) => { event.stopPropagation(); reorderScene(scene.id, 1); }}>↓ Descendre</button></div><label className="scene-edit-field">VOIX OFF<textarea value={scene.narration} rows="3" onClick={(event) => event.stopPropagation()} onChange={(event) => updateScene(scene.id, 'narration', event.target.value)} /></label></div></div></article>)}</div></section>
        {videoUrl && <section className="video-output"><div><span className="eyebrow">SORTIE VIDÉO</span><h2>Le premier cut est prêt.</h2><p>Vidéo WebM générée avec les scènes, les titres et les sous-titres du storyboard.</p></div><video controls src={videoUrl} /><a className="primary-button" href={videoUrl} download="forumforge-video.webm"><Icon name="download" size={15} /> Télécharger la vidéo</a></section>}
        <footer className="page-footer"><span><span className="brand-mark small">FF/</span> ForumForge · atelier éditorial anime</span><span>Les sources restent traçables · les opinions restent des opinions</span></footer>
      </main>
      {toast && <div className="toast"><span className="toast-dot" />{toast}</div>}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
