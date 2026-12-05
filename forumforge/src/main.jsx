import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { animeIdentity, applySceneImageResults, discardSceneImage, nextSceneImage, resetSceneImage, restoreSceneImage, sceneImageCandidates, selectSceneImage, preserveSceneImages } from './scene-images.js';
import { saveVideoArchive, loadVideoArchive, saveVoiceArchive, loadVoiceArchive } from './video-archive.js';
import { createProjectSnapshot, readProjectSnapshot } from './project-snapshot.js';
import { attachSceneVideo, attachSakugabooruClip, attachYoutubeClip, autoAttachSakugabooruClips, buildSequentialSceneVideoPlaylist, calculateSequentialVideoPlaybackRate, clearDuplicateSakugabooruClips, clearSceneVideo, configureLoopingSceneVideo, configureOneShotSceneVideo, duplicateSakugabooruSceneIds, getSequentialPlaylistVisualIndex, hasSceneVisual, isSceneVideoTimeStalled, MAX_SCENE_VIDEO_SHOT_SECONDS, preloadSceneVideos, safeSceneVideo, SCENE_CUT_LEAD_FRAMES, SCENE_VIDEO_FPS, serverRenderVideoUrl, shouldDrawSceneVideoFrame, shouldUseStoryboardSceneVideos, validateSceneVideoFile } from './scene-videos.js';
import { sakugabooruMediaProxyUrl } from './sakugabooru-clips.js';
import SakugabooruClipSearch from './sakugabooru-clip-search.jsx';
import { selectAnimeSources } from '../lib/source-selection.js';
import { containsGeminiRateLimit } from '../lib/gemini-rate-limit.js';
import { narrationGroups } from '../lib/narration.js';
import { spokenNarration as cleanNarration } from '../lib/narration-text.js';
import { countScriptWords, DEFAULT_NARRATION_WPM, meetsMinimumVoiceDuration, minimumNarrationWords, minimumVoiceDurationSeconds } from '../lib/script-duration.js';
import { assembleSentenceAudio, encodeMonoWav, shotAtTime } from './audio-timeline.js';
import { buildNarrationScenes, avoidAdjacentDuplicates } from './narration-scenes.js';
import { imageMotionRect, motionForShot } from './image-motion.js';
import { buildThumbnailSvg, fallbackVideoTitle } from './thumbnail.js';
import { drawSukiWatermark } from './suki-watermark.js';
import { paginateArticleResults, sortArticleResults } from './article-results.js';
import { findPersonalGrowthTheme, PERSONAL_GROWTH_THEMES } from '../lib/personal-growth-themes.js';
import { effectiveMusicVolume, effectiveVoiceProvider, isPhilosophyProject, PHILOSOPHY_VOICE_PROFILE, requiresPhilosophyMediaRefresh } from '../lib/production-policy.js';
import { prepareBackgroundMusic } from './background-music.js';
import { selectVideoMatches } from '../lib/video-clip-selection.js';

const VIDEO_DURATION_OPTIONS = [20, 30, 45, 60, 90, 120, 180, 240, 300];
const VOICE_PROVIDER_OPTIONS = [
  { id: 'auto', label: 'Automatique (Gemini puis Aura-2)' },
  { id: 'google-translate-free', label: 'Google TTS (gratuit · timbre grave non garanti)' },
  { id: 'gemini', label: 'Gemini TTS' },
  { id: 'cloudflare-aura-2', label: 'Cloudflare Aura-2' },
];
const ARTICLE_PAGE_SIZE = 10;
const ARTICLE_RESULT_LIMIT = 30;
const formatVideoDuration = (seconds) => seconds < 60 ? `${seconds} secondes`
  : seconds % 60 === 0 ? `${seconds / 60} ${seconds === 60 ? 'minute' : 'minutes'}`
    : `${Math.floor(seconds / 60)} min ${seconds % 60}`;
const formatClipTime = (seconds) => {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}` : `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};
const youtubeSuggestionData = (candidate, match) => {
  const videoId = String(candidate?.id || '');
  const start = Math.max(0, Math.round(Number(match?.start) || 0));
  const end = Math.max(start + 1, Math.round(Number(match?.end) || start + 1));
  const sourceUrl = videoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&t=${start}s` : String(candidate?.url || '');
  return {
    videoId, title: String(candidate?.title || ''), channelTitle: String(candidate?.channelTitle || candidate?.channel || ''),
    thumbnail: String(candidate?.thumbnail || ''), score: Number(match?.score || 0), description: String(match?.description || ''), reason: String(match?.reason || ''),
    strictlyEligible: match?.strictlyEligible === true, verification: match?.verification || 'unverified',
    evidenceSource: match?.evidenceSource || '', timestampAccuracy: match?.timestampAccuracy || '', timestampVerified: match?.timestampVerified === true,
    matchType: match?.matchType || '', directnessScore: match?.directnessScore, narrationCoverage: match?.narrationCoverage,
    evidence: match?.evidence || null,
    startSec: start, endSec: end, timecodeFormatted: `${formatClipTime(start)} → ${formatClipTime(end)}`,
    youtubeUrl: sourceUrl, previewUrl: videoId ? `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?start=${start}&end=${end}&autoplay=1` : '',
    command: videoId ? `yt-dlp --download-sections "*${formatClipTime(start)}-${formatClipTime(end)}" -f "bestvideo+bestaudio/best" "https://www.youtube.com/watch?v=${videoId}"` : '',
  };
};

const DEMO_SOURCES = [];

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

DEMO_ANALYSIS.script = `HOOK
Why can the same anime ending feel brilliant to one fan and completely broken to another?

CONTEXT
Online discussions around the final arc reveal a precise disagreement: should an ending be judged by the emotion it creates, or by the rules it established?

DEVELOPMENT
One side argues for an emotional reading. A story is not an accounting contract. If the final choice respects the characters’ journey, unanswered questions can become part of the meaning.

The opposing view demands mechanical consistency. Clues, powers and narrative promises must lead somewhere. Otherwise, a surprise can feel less like a choice and more like an escape route.

TRANSITION
The interesting detail is that both sides use the same word: consistency. They simply measure different things.

CONCLUSION
The debate cannot settle the ending once and for all. It reveals what each viewer expects from anime: an emotion that stays, or a mechanism that holds. Which side defines consistency for you?`;

const STEPS = [
  { id: 'collect', number: '01', label: 'Collecter', caption: 'Trouver les discussions' },
  { id: 'analyze', number: '02', label: 'Raisonner', caption: 'Cartographier les idées' },
  { id: 'script', number: '03', label: 'Écrire', caption: 'Relire la narration' },
  { id: 'montage', number: '04', label: 'Monter', caption: 'Préparer les scènes' },
];

const SCENES = [
  { id: 1, tag: 'OPENING', duration: '00:00 — 00:04', seconds: 4, title: 'The ending paradox', description: 'Dark animated background, title overlay and opening question.', image: 'NIGHT / CITY', imageUrl: '', narration: 'Why can the same anime ending feel brilliant to one fan and completely broken to another?', tone: 'coral' },
  { id: 2, tag: 'CONTEXT', duration: '00:04 — 00:08', seconds: 4, title: 'The debate takes shape', description: 'Stylized forum board with discussion titles and short quotes.', image: 'THREAD / BOARD', imageUrl: '', narration: 'Online discussions around the final arc reveal a precise disagreement.', tone: 'ink' },
  { id: 3, tag: 'ARGUMENT 01', duration: '00:08 — 00:12', seconds: 4, title: 'The emotional reading', description: 'Horizontal character visual with narration on the left.', image: 'CHARACTER / SHADOW', imageUrl: '', narration: 'One side argues for an emotional reading: a story is not an accounting contract.', tone: 'paper' },
  { id: 4, tag: 'ARGUMENT 02', duration: '00:12 — 00:16', seconds: 4, title: 'The mechanical reading', description: 'Rules, arrows and clues mapped from the discussion.', image: 'RULES / MAP', imageUrl: '', narration: 'The opposing view demands mechanical consistency: narrative promises must lead somewhere.', tone: 'red' },
  { id: 5, tag: 'CONCLUSION', duration: '00:16 — 00:20', seconds: 4, title: 'Two ways to measure', description: 'Return to the opening question with a comment call to action.', image: 'SPLIT / FRAME', imageUrl: '', narration: 'Which side defines consistency for you: the emotion that stays, or the mechanism that holds?', tone: 'coral' },
];

const SOURCE_FILTERS = [
  { id: 'forums', label: 'Forums', types: ['Forum', 'Discussion'] },
  { id: 'comments', label: 'Commentaires', types: ['Commentaires'] },
  { id: 'blogs', label: 'Articles', types: ['Article', 'Blog'] },
  { id: 'videos', label: 'Vidéos', types: ['Vidéo'] },
];
const ANIME_SUGGESTIONS = ['One Piece', 'Naruto', 'Demon Slayer', 'Attack on Titan', 'My Hero Academia', 'Dragon Ball'];
const STORAGE_KEY = 'forumforge-project-v4';
const LEGACY_STORAGE_KEY = 'forumforge-project-v3';
const LOG_STORAGE_KEY = 'forumforge-debug-logs-v1';
const DEMO_ANIME = { title: 'Jujutsu Kaisen', japaneseTitle: '呪術廻戦', synopsis: 'A supernatural action anime where character choices and world rules fuel as many debates as battles.', source: 'Déduit de la requête et des discussions sélectionnées', confidence: 'ÉLEVÉE', coverUrl: 'https://cdn.myanimelist.net/images/anime/1171/109222l.jpg' };
const EMPTY_ANIME = { ...DEMO_ANIME, title: '', synopsis: '', source: '', confidence: '', coverUrl: '' };
const EMPTY_ANALYSIS = { angle: '', ideas: [], tensions: [], script: '', suggestedTitle: '' };
const THEME_ART = { ending: 'https://cdn.myanimelist.net/images/anime/1171/109222l.jpg', theory: 'https://cdn.myanimelist.net/images/anime/1286/99889l.jpg', character: 'https://cdn.myanimelist.net/images/anime/1244/138851l.jpg', powerscaling: 'https://cdn.myanimelist.net/images/anime/1079/138100l.jpg', adaptation: 'https://cdn.myanimelist.net/images/anime/1440/128879l.jpg', hidden: 'https://cdn.myanimelist.net/images/anime/1806/126216l.jpg' };
const NAV_ITEMS = [];

const THEMES = [
  { id: 'ending', index: '01', eyebrow: 'ENDING DEBATE', title: 'The ending that divides fans', description: 'Pourquoi une conclusion peut-elle rendre une communauté impossible à départager ?', query: 'anime fin controversée débat forum', tone: 'coral', meta: 'Debate · 5 scenes' },
  { id: 'theory', index: '02', eyebrow: 'THEORY / CLUE', title: 'The theory that holds up', description: 'Recouper les indices, les contre-arguments et le détail que tout le monde a oublié.', query: 'anime théorie indices explication forum', tone: 'ink', meta: 'Theory · 4 scenes' },
  { id: 'character', index: '03', eyebrow: 'CHARACTER / ARC', title: 'The underrated character', description: 'Faire émerger l’argument caché derrière un personnage que les discussions négligent.', query: 'anime personnage sous-estimé débat fans', tone: 'paper', meta: 'Analysis · 5 scenes' },
  { id: 'powerscaling', index: '04', eyebrow: 'POWER SCALING', title: 'Who would really win?', description: 'Comparer les arguments de puissance sans laisser le bruit du fandom décider à la place des faits.', query: 'anime power scaling débat arguments forum', tone: 'red', meta: 'Comparison · 6 scenes' },
  { id: 'adaptation', index: '05', eyebrow: 'MANGA / ANIME', title: 'Did the adaptation miss the point?', description: 'Mettre face à face la version papier, la mise en scène et les attentes de la communauté.', query: 'adaptation manga anime différence débat forum', tone: 'coral', meta: 'Adaptation · 5 scenes' },
  { id: 'hidden', index: '06', eyebrow: 'HIDDEN DETAIL', title: 'The detail nobody notices', description: 'Partir d’un commentaire, vérifier le raisonnement et construire un angle court et solide.', query: 'anime détail caché analyse commentaire forum', tone: 'ink', meta: 'Discovery · 4 scenes' },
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
    refresh: <><path d="M20 7v5h-5" /><path d="M4 17v-5h5" /><path d="M6.1 7a7 7 0 0 1 11.6-1L20 9M4 15l2.3 3A7 7 0 0 0 17.9 17" /></>,
    lock: <><rect x="5" y="10" width="14" height="10" rx="1.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /><path d="M12 14v2" /></>,
    unlock: <><rect x="5" y="10" width="14" height="10" rx="1.5" /><path d="M8 10V7a4 4 0 0 1 7.2-2.4" /><path d="M12 14v2" /></>,
  };
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name] || paths.plus}</svg>;
}

function ThemeLibrary({ onSelect }) {
  return <div className="theme-shell">
    <header className="theme-topbar"><div className="brand"><span className="brand-mark">FF/</span><span>ForumForge</span></div><span className="theme-version">ANIME DEBATE LAB · v0.1</span></header>
    <main className="theme-main">
      <div className="theme-kicker"><span className="red-line" /> THEME LIBRARY</div>
      <h1>Choose a theme.<br /><em>We make the film.</em></h1>
      <p className="theme-intro">Start with a question worth a video. ForumForge reads discussions, builds the reasoning and prepares a landscape edit.</p>
      <div className="theme-toolbar"><span>6 ready-to-run angles</span><span className="theme-toolbar-note">1 theme → 1 script → 1 video</span></div>
      <section className="theme-grid" aria-label="Thèmes à aborder">{THEMES.map((theme) => <button key={theme.id} className={`theme-card theme-tone-${theme.tone}`} onClick={() => onSelect(theme)}><div className="theme-card-top"><span>{theme.index}</span><span>{theme.eyebrow}</span></div><div className="theme-graphic"><img src={THEME_ART[theme.id]} alt={theme.title} /><span>{theme.id === 'ending' ? 'VS' : theme.id === 'theory' ? '?' : theme.id === 'character' ? '01' : theme.id === 'powerscaling' ? '∞' : theme.id === 'adaptation' ? '↔' : '◌'}</span></div><div className="theme-card-bottom"><h2>{theme.title}</h2><p>{theme.description}</p><div className="theme-meta"><span>{theme.meta}</span><Icon name="arrow" size={15} /></div></div></button>)}</section>
      <footer className="theme-footer"><span><span className="brand-mark small">FF/</span> Une idée de communauté, racontée proprement.</span><span>Les sources restent traçables · les opinions restent des opinions</span></footer>
    </main>
  </div>;
}

function App() {
  const [query, setQuery] = useState('');
  const [sources, setSources] = useState(DEMO_SOURCES);
  const [articleImages, setArticleImages] = useState([]);
  const [articleContext, setArticleContext] = useState('');
  const [sourcePage, setSourcePage] = useState(1);
  const [sourceRefreshing, setSourceRefreshing] = useState(false);
  const [sourceUpdatedAt, setSourceUpdatedAt] = useState('');
  const [sourceStatus, setSourceStatus] = useState('');
  const [sourceSearchStarted, setSourceSearchStarted] = useState(false);
  const sourceRefreshLock = useRef(null);
  const sourceSearchEpoch = useRef(0);
  const [selectedIds, setSelectedIds] = useState(new Set(DEMO_SOURCES.map((source) => source.id)));
  const [activeFilters, setActiveFilters] = useState(new Set(['blogs']));
  const [analysis, setAnalysis] = useState(EMPTY_ANALYSIS);
  const [script, setScript] = useState('');
  const [editorialTheme, setEditorialTheme] = useState('');
  const [contentMode, setContentMode] = useState('series');
  const [stage, setStage] = useState('collect');
  const [tab, setTab] = useState('sources');
  const [busy, setBusy] = useState(false);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [voicePaused, setVoicePaused] = useState(false);
  const [voiceReady, setVoiceReady] = useState(false);
  const [voiceArchiveSaved, setVoiceArchiveSaved] = useState(false);
  const [voiceAudioUrl, setVoiceAudioUrl] = useState('');
  const voiceAudioRef = useRef(null);
  const voiceCache = useRef(new Map());
  const [voiceTimeline, setVoiceTimeline] = useState([]);
  const [voiceProgress, setVoiceProgress] = useState('');
  const [voicedScript, setVoicedScript] = useState('');
  const [imageSearchBusy, setImageSearchBusy] = useState(false);
  const [imageSearchProgress, setImageSearchProgress] = useState('');
  const [imageSearchDone, setImageSearchDone] = useState(false);
  const [clipSearchBusy, setClipSearchBusy] = useState(false);
  const [youtubeClipJobs, setYoutubeClipJobs] = useState({});
  const [youtubeAutoProgress, setYoutubeAutoProgress] = useState('');
  const [autoRenderReady, setAutoRenderReady] = useState(false);
  const [replacingSceneIds, setReplacingSceneIds] = useState(new Set());
  const imageEpoch = useRef(0);
  const imageSearchRotation = useRef(0);
  const imageLocks = useRef(new Set());
  const imageVersions = useRef(new Map());
  const animeManuallySelected = useRef(false);
  const [toast, setToast] = useState('');
  const [activeScene, setActiveScene] = useState(2);
  const [scenes, setScenes] = useState(SCENES);
  const [endedClipPreviews, setEndedClipPreviews] = useState({});
  const [youtubeSourceUrl, setYoutubeSourceUrl] = useState('');
  const [youtubeRightsConfirmed, setYoutubeRightsConfirmed] = useState(false);
  const [youtubeBusySceneId, setYoutubeBusySceneId] = useState(null);
  const sceneVideoObjectUrls = useRef(new Set());
  const [view, setView] = useState('studio');
  const [section, setSection] = useState('subjects');
  const [anime, setAnime] = useState(EMPTY_ANIME);
  const [visuals, setVisuals] = useState([]);
  const [wizardStep, setWizardStep] = useState('script');
  const [scriptReady, setScriptReady] = useState(false);
  const [scriptValidated, setScriptValidated] = useState(false);
  const [voiceValidated, setVoiceValidated] = useState(false);
  const [imagesValidated, setImagesValidated] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [targetDurationSeconds, setTargetDurationSeconds] = useState(60);
  const [videoTitle, setVideoTitle] = useState('');
  const [thumbnailImages, setThumbnailImages] = useState([]);
  const [thumbnailFiles, setThumbnailFiles] = useState({ svgUrl: '', pngUrl: '' });
  const [thumbnailBusy, setThumbnailBusy] = useState(false);
  const [renderingVideo, setRenderingVideo] = useState(false);
  const [asyncRenderJob, setAsyncRenderJob] = useState(null);
  const [providers, setProviders] = useState({ tavily: false, gemini: false, voice: false });
  const [hydrated, setHydrated] = useState(false);
  const [generationHistory, setGenerationHistory] = useState([]);
  const [imageUseHistory, setImageUseHistory] = useState({});
  const activeGenerationId = useRef('');
  const [musicVolume, setMusicVolume] = useState(0.08);
  const [renderedMusicVolume, setRenderedMusicVolume] = useState(null);
  const [voiceProvider, setVoiceProvider] = useState('google-translate-free');
  const [voiceProviderManuallySelected, setVoiceProviderManuallySelected] = useState(false);
  const [generatedVoiceProfile, setGeneratedVoiceProfile] = useState('');
  const [debugLogs, setDebugLogs] = useState([]);
  const isGeneralMode = contentMode === 'general';
  const philosophyMode = isPhilosophyProject({ contentMode, editorialTheme });
  const requiredVoiceProfile = philosophyMode ? PHILOSOPHY_VOICE_PROFILE : 'standard';
  const selectedVoiceProvider = voiceProviderManuallySelected ? voiceProvider : effectiveVoiceProvider({ contentMode, editorialTheme }, voiceProvider);
  const renderMusicVolume = effectiveMusicVolume({ contentMode, editorialTheme }, musicVolume);
  const projectReady = isGeneralMode || Boolean(anime.title.trim());

  function addDebugLog(level, event, details = {}) {
    const entry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString(), level, event, details };
    setDebugLogs((current) => {
      const next = [...current, entry].slice(-300);
      try { window.localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(next)); } catch { /* logging must never block production */ }
      return next;
    });
  }

  function clearDebugLogs() {
    setDebugLogs([]);
    try { window.localStorage.removeItem(LOG_STORAGE_KEY); } catch { /* ignore storage failures */ }
  }

  function downloadDebugLogs() {
    const payload = { app: 'ForumForge', exportedAt: new Date().toISOString(), page: window.location.href, userAgent: navigator.userAgent, logs: debugLogs };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `forumforge-logs-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const selectedSources = useMemo(() => sources.filter((source) => selectedIds.has(source.id)), [sources, selectedIds]);
  const selectedArticle = selectedSources[0] || null;
  const orderedSources = useMemo(() => sortArticleResults(sources), [sources]);
  const articlePage = useMemo(() => paginateArticleResults(orderedSources, sourcePage, ARTICLE_PAGE_SIZE), [orderedSources, sourcePage]);
  const animeChoices = useMemo(() => [...new Set(sources.map((source) => source.anime).filter(Boolean))], [sources]);
  const visibleSources = useMemo(() => {
    const selectedTypes = new Set(SOURCE_FILTERS.filter((filter) => activeFilters.has(filter.id)).flatMap((filter) => filter.types));
    return sources.filter((source) => !selectedTypes.size || selectedTypes.has(source.type));
  }, [activeFilters, sources]);
  const wordCount = countScriptWords(script);
  const readingTime = Math.max(1, Math.round(wordCount / 140));
  const projectName = query.split(/[—–-]/)[0].trim() || 'Projet sans titre';

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!autoRenderReady || !voiceReady || !scenes.length || !scenes.every((scene) => Boolean(scene.videoUrl))) return;
    setAutoRenderReady(false);
    setImagesValidated(true);
    setWizardStep('done');
    notify('Tous les extraits sont prêts · lancement automatique du rendu final.');
    if (scenes.some((scene) => String(scene.videoUrl || '').startsWith('blob:'))) void generateVideo();
    else void startAsyncRender();
  }, [autoRenderReady, scenes, voiceReady]);

  useEffect(() => () => { window.speechSynthesis?.cancel(); if (voiceAudioUrl) URL.revokeObjectURL(voiceAudioUrl); }, [voiceAudioUrl]);

  useEffect(() => () => {
    for (const url of sceneVideoObjectUrls.current) URL.revokeObjectURL(url);
    sceneVideoObjectUrls.current.clear();
  }, []);

  useEffect(() => {
    if (!videoUrl || !thumbnailImages.length || !videoTitle.trim()) {
      setThumbnailFiles({ svgUrl: '', pngUrl: '' });
      setThumbnailBusy(false);
      return undefined;
    }
    let cancelled = false;
    const objectUrls = [];
    setThumbnailBusy(true);
    setThumbnailFiles({ svgUrl: '', pngUrl: '' });
    const createFiles = async () => {
      try {
        const svg = buildThumbnailSvg(thumbnailImages, { title: videoTitle, anime: anime.title });
        const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
        objectUrls.push(svgUrl);
        if (cancelled) return;
        setThumbnailFiles({ svgUrl, pngUrl: '' });
        const image = new Image();
        image.src = svgUrl;
        await new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = () => reject(new Error('Aperçu SVG impossible à charger.'));
        });
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas miniature indisponible.');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (!pngBlob) throw new Error('Export PNG de la miniature impossible.');
        const pngUrl = URL.createObjectURL(pngBlob);
        objectUrls.push(pngUrl);
        if (!cancelled) setThumbnailFiles({ svgUrl, pngUrl });
      } catch (error) {
        if (!cancelled) console.warn('[thumbnail]', error);
      } finally {
        if (!cancelled) setThumbnailBusy(false);
      }
    };
    void createFiles();
    return () => {
      cancelled = true;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [anime.title, thumbnailImages, videoTitle, videoUrl]);

  useEffect(() => {
    try {
      const savedLogs = JSON.parse(window.localStorage.getItem(LOG_STORAGE_KEY) || '[]');
      if (Array.isArray(savedLogs)) setDebugLogs(savedLogs.slice(-300));
    } catch { /* ignore corrupted diagnostic history */ }
  }, []);

  useEffect(() => {
    try {
      const currentSnapshot = window.localStorage.getItem(STORAGE_KEY);
      const legacySnapshot = currentSnapshot ? null : window.localStorage.getItem(LEGACY_STORAGE_KEY);
      const saved = JSON.parse(currentSnapshot || legacySnapshot || 'null');
      if (saved) {
        setGenerationHistory(Array.isArray(saved.generationHistory) ? saved.generationHistory.slice(0, 15) : []);
        setImageUseHistory(saved.imageUseHistory && typeof saved.imageUseHistory === 'object' ? saved.imageUseHistory : {});
        setMusicVolume(Math.min(0.2, Math.max(0, Number(saved.musicVolume ?? 0.08))));
        const savedDuration = Number(saved.targetDurationSeconds);
        setTargetDurationSeconds(VIDEO_DURATION_OPTIONS.includes(savedDuration) ? savedDuration : 60);
        setVoiceProvider(VOICE_PROVIDER_OPTIONS.some((option) => option.id === saved.voiceProvider) ? saved.voiceProvider : 'google-translate-free');
        setVoiceProviderManuallySelected(saved.voiceProviderManuallySelected === true);
        // A new visit always opens a clean studio. Completed generations,
        // archived video/audio, image-use history and preferences are retained
        // above; the old in-progress draft is intentionally not rehydrated.
        // Users can reopen any completed project from the History page.
      }
    } catch {
      // Une sauvegarde locale corrompue ne doit pas empêcher l’ouverture du studio.
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    addDebugLog('info', 'health.request');
    fetch('/api/health')
      .then(async (response) => {
        const data = response.ok ? await response.json() : null;
        addDebugLog(response.ok ? 'info' : 'error', 'health.response', { status: response.status, providers: data?.providers || null });
        return data;
      })
      .then((data) => data?.providers && setProviders(data.providers))
      .catch((error) => { addDebugLog('error', 'health.failed', { message: String(error?.message || error) }); });
  }, []);

  useEffect(() => {
    let saved;
    try { saved = JSON.parse(window.localStorage.getItem('forumforge-async-render-job') || 'null'); } catch { saved = null; }
    if (!saved?.id || !saved?.token) return undefined;
    setAsyncRenderJob(saved);
    let stopped = false;
    const poll = async () => {
      try {
        const response = await fetch(`/api/render/jobs/${encodeURIComponent(saved.id)}?token=${encodeURIComponent(saved.token)}`);
        const status = await response.json().catch(() => ({}));
        if (!response.ok || stopped) return;
        setAsyncRenderJob((current) => ({ ...(current || saved), ...status }));
        if (saved.generationId) setGenerationHistory((current) => current.map((entry) => entry.id === saved.generationId ? { ...entry, renderJob: { ...(entry.renderJob || {}), id: saved.id, status: status.status, progress: status.progress } } : entry));
        if (status.status === 'completed') {
          const result = await fetch(`/api/render/jobs/${encodeURIComponent(saved.id)}/result?token=${encodeURIComponent(saved.token)}`);
          if (result.ok && !stopped) { const blob = await result.blob(); setVideoUrl(URL.createObjectURL(blob)); setWizardStep('done'); setStage('montage'); if (saved.generationId) { try { await saveVideoArchive(saved.generationId, blob); } catch {} setGenerationHistory((current) => current.map((entry) => entry.id === saved.generationId ? { ...entry, hasVideo: true, renderedAt: new Date().toISOString(), videoSize: blob.size, renderJob: { ...entry.renderJob, status: 'completed', progress: 100 } } : entry)); } try { window.localStorage.removeItem('forumforge-async-render-job'); } catch {} notify('Vidéo serveur prête · FFmpeg a terminé le rendu.'); }
        } else if (status.status === 'failed') { try { window.localStorage.removeItem('forumforge-async-render-job'); } catch {} }
      } catch { /* la prochaine session réessaiera le suivi */ }
    };
    void poll();
    const timer = window.setInterval(poll, 5000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ query, sources, articleImages, articleContext, selectedIds: [...selectedIds], analysis, script, editorialTheme, contentMode, scenes: scenes.map(safeSceneVideo), stage, anime, animeManuallySelected: animeManuallySelected.current, scriptReady, targetDurationSeconds, voiceProvider, voiceProviderManuallySelected, generationHistory: generationHistory.slice(0, 15), imageUseHistory, musicVolume }));
    } catch {
      // Le studio reste utilisable même si le navigateur bloque le stockage local.
    }
  }, [analysis, anime, articleContext, articleImages, contentMode, editorialTheme, generationHistory, hydrated, imageUseHistory, musicVolume, query, scenes, script, scriptReady, selectedIds, sources, stage, targetDurationSeconds, voiceProvider, voiceProviderManuallySelected]);

  useEffect(() => {
    const id = activeGenerationId.current;
    if (!hydrated || !id || !scriptReady) return;
    const snapshot = createProjectSnapshot({
      query, sources, articleImages, articleContext, selectedIds: [...selectedIds], analysis, script, scriptReady, scriptValidated,
      anime, contentMode, editorialTheme, targetDurationSeconds, stage, wizardStep, voiceReady, voiceValidated, voiceTimeline,
      voicedScript, voiceArchiveSaved, voiceProvider, imagesValidated, imageSearchDone, scenes, videoTitle,
      renderedMusicVolume, musicVolume: renderMusicVolume, voiceProfile: generatedVoiceProfile,
    });
    setGenerationHistory((current) => {
      const index = current.findIndex((entry) => entry.id === id);
      if (index < 0 || JSON.stringify(current[index].snapshot) === JSON.stringify(snapshot)) return current;
      const updated = [...current];
      updated[index] = { ...updated[index], snapshot };
      return updated;
    });
  }, [generatedVoiceProfile, renderMusicVolume, analysis, anime, articleContext, articleImages, contentMode, editorialTheme, hydrated, imageSearchDone, imagesValidated, musicVolume, query, renderedMusicVolume, scenes, script, scriptReady, scriptValidated, selectedIds, sources, stage, targetDurationSeconds, videoTitle, voiceArchiveSaved, voiceProvider, voiceReady, voiceTimeline, voiceValidated, voicedScript, wizardStep]);

  function notify(message) {
    setToast(message);
  }

  async function copyYoutubeSuggestion(suggestion) {
    const text = [suggestion.youtubeUrl, suggestion.timecodeFormatted, suggestion.command].filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      notify('Lien, timecodes et commande copiés.');
    } catch {
      notify('Copie impossible. Sélectionnez les informations affichées manuellement.');
    }
  }

  async function startAsyncRender() {
    if (renderingVideo) return;
    if (!voiceReady || !voiceAudioUrl || !voiceTimeline.length) return notify('Régénérez la voix off avant le rendu serveur.');
    if (cleanNarration(script) !== voicedScript || scenes.length !== voiceTimeline.length || scenes.some((scene, index) => scene.narration !== voiceTimeline[index].text)) return notify('Le script a changé. Régénérez la voix off avant le rendu.');
    if (philosophyMode && generatedVoiceProfile !== PHILOSOPHY_VOICE_PROFILE) return notify('Régénérez la voix masculine grave avant le rendu philosophie.');
    const sceneUploads = [];
    // Server rendering follows the narrated timeline. Extra scenes are local
    // safety clips and must not add duration to a server render by default.
    const renderScenes = scenes.map((scene, index) => {
      const localVideo = scene.videoSource === 'upload' && scene.videoUrl?.startsWith('blob:');
      const uploadKind = localVideo ? 'video' : '';
      const extension = String(scene.videoFilename || '').split('.').pop().toLowerCase();
      const videoTypeByExtension = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/x-m4v', ogv: 'video/ogg' };
      const supportedVideoTypes = new Set(Object.values(videoTypeByExtension));
      const declaredVideoType = String(scene.videoMimeType || '').toLowerCase();
      const uploadContentType = localVideo ? (supportedVideoTypes.has(declaredVideoType) ? declaredVideoType : videoTypeByExtension[extension] || 'video/mp4') : '';
      if (uploadKind) sceneUploads[index] = { source: scene.videoUrl, contentType: uploadContentType };
      const imageUrl = '';
      const videoUrl = serverRenderVideoUrl(scene, window.location.origin);
      return { id: scene.id || index + 1, seconds: scene.seconds || voiceTimeline[index]?.duration || 4, motion: motionForShot(index), narration: scene.narration, videoUrl, uploadKind, uploadContentType };
    });
    if (renderScenes.some((scene) => !scene.videoUrl && !scene.uploadKind)) return notify('Chaque scène doit avoir un clip vidéo public HTTPS ou un média importé.');
    setRenderingVideo(true);
    try {
      const audioResponse = await fetch(voiceAudioUrl);
      const audioBytes = new Uint8Array(await audioResponse.arrayBuffer());
      let binary = '';
      for (let index = 0; index < audioBytes.length; index += 0x8000) binary += String.fromCharCode(...audioBytes.subarray(index, index + 0x8000));
      const title = videoTitle || analysis.suggestedTitle || fallbackVideoTitle(anime.title);
      const response = await fetch('/api/render/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, audioDataUrl: `data:audio/wav;base64,${btoa(binary)}`, scenes: renderScenes }) });
      const created = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error([created.error || 'Création du job de rendu impossible.', created.detail].filter(Boolean).join(' '));
      const job = { id: created.jobId, token: created.token, generationId: activeGenerationId.current, status: created.status, progress: 0 };
      if (created.status === 'uploading') {
        for (let uploadIndex = 0; uploadIndex < (created.uploads || []).length; uploadIndex += 1) {
          const upload = created.uploads[uploadIndex];
          const local = sceneUploads[upload.sceneIndex];
          if (!local) throw new Error(`Le média importé de la scène ${Number(upload.sceneIndex) + 1} n’est plus disponible dans cet onglet.`);
          notify(`Envoi sécurisé des médias vers R2 · ${uploadIndex + 1}/${created.uploads.length}…`);
          const blob = await fetch(local.source).then((result) => {
            if (!result.ok) throw new Error('Impossible de lire un média importé dans le navigateur.');
            return result.blob();
          });
          if (!blob.size || blob.size > upload.maxBytes) throw new Error(`Le média de la scène ${Number(upload.sceneIndex) + 1} dépasse la taille maximale autorisée.`);
          const uploadResponse = await fetch(`/api/render/jobs/${encodeURIComponent(job.id)}/media/${encodeURIComponent(upload.mediaId)}?token=${encodeURIComponent(job.token)}`, { method: 'PUT', headers: { 'Content-Type': upload.contentType }, body: blob });
          const uploaded = await uploadResponse.json().catch(() => ({}));
          if (!uploadResponse.ok) throw new Error(uploaded.error || `Échec de l’envoi du média de la scène ${Number(upload.sceneIndex) + 1}.`);
        }
        notify('Médias importés envoyés · lancement du rendu GitHub Actions…');
        const dispatchResponse = await fetch(`/api/render/jobs/${encodeURIComponent(job.id)}/dispatch?token=${encodeURIComponent(job.token)}`, { method: 'POST' });
        const dispatched = await dispatchResponse.json().catch(() => ({}));
        if (!dispatchResponse.ok) throw new Error([dispatched.error || 'Le rendu GitHub Actions n’a pas pu démarrer.', dispatched.detail].filter(Boolean).join(' '));
        created.status = dispatched.status || 'dispatched';
      }
      job.status = created.status || job.status;
      setAsyncRenderJob(job);
      if (job.generationId) setGenerationHistory((current) => current.map((entry) => entry.id === job.generationId ? { ...entry, renderJob: { id: job.id, status: job.status, progress: 0 } } : entry));
      try { window.localStorage.setItem('forumforge-async-render-job', JSON.stringify(job)); } catch {}
      notify('Rendu serveur lancé en arrière-plan · vous pouvez fermer cet onglet. Le résultat sera récupéré depuis l’historique.');
    } catch (error) {
      notify(`Rendu serveur impossible : ${error.message || 'réessayez.'}`);
    } finally { setRenderingVideo(false); }
  }

  function updateScene(id, field, value) {
    setScenes((current) => current.map((scene) => scene.id === id ? { ...scene, [field]: value } : scene));
  }

  function toggleSceneVideoLock(id) {
    setScenes((current) => current.map((scene) => scene.id === id ? { ...scene, videoLocked: !scene.videoLocked } : scene));
  }

  function releaseSceneVideoUrls(sceneList = scenes) {
    for (const scene of sceneList) {
      if (scene.videoUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(scene.videoUrl);
        sceneVideoObjectUrls.current.delete(scene.videoUrl);
      }
    }
  }

  function scenesForApi() {
    return scenes.map((scene) => ({ ...scene, imageUrl: String(scene.imageUrl || '').startsWith('data:') ? '' : scene.imageUrl }));
  }

  function selectContentMode(mode) {
    if (!['series', 'general'].includes(mode) || mode === contentMode || busy || renderingVideo) return;
    sourceSearchEpoch.current += 1;
    sourceRefreshLock.current = null;
    imageEpoch.current += 1;
    imageLocks.current.clear();
    releaseSceneVideoUrls();
    activeGenerationId.current = '';
    animeManuallySelected.current = mode === 'general';
    setContentMode(mode);
    setAnime(mode === 'general'
      ? { ...EMPTY_ANIME, title: 'Anime mixte', synopsis: 'Le propos pédagogique guide le film ; les extraits viennent de plusieurs univers et restent illustratifs.' }
      : EMPTY_ANIME);
    setQuery('');
    setSources([]);
    setSelectedIds(new Set());
    setArticleImages([]);
    setArticleContext('');
    setEditorialTheme('');
    setAnalysis(EMPTY_ANALYSIS);
    setScript('');
    setScriptReady(false);
    setScriptValidated(false);
    setVoiceValidated(false);
    setImagesValidated(false);
    setVoiceReady(false);
    setVoiceArchiveSaved(false);
    setVoiceTimeline([]);
    setVoicedScript('');
    setVoiceAudioUrl('');
    setVideoUrl('');
    setVideoTitle('');
    setThumbnailImages([]);
    setScenes(SCENES.map(resetSceneImage));
    setSourceSearchStarted(false);
    setSourcePage(1);
    setSourceStatus('');
    setStage('collect');
    setWizardStep('script');
    notify(mode === 'general' ? 'Mode général activé · enseignement d’abord, anime variés en illustration.' : 'Mode anime précis activé · choisissez la série à traiter.');
  }

  function selectTheme(theme) {
    sourceSearchEpoch.current += 1;
    sourceRefreshLock.current = null;
    setSourceRefreshing(false);
    imageEpoch.current += 1;
    imageLocks.current.clear();
    setReplacingSceneIds(new Set());
    setImageSearchBusy(false);
    const currentAnime = anime.title.trim() ? anime : { ...DEMO_ANIME, title: '', coverUrl: '' };
    setQuery(`${currentAnime.title} — ${theme.query}`);
    setAnime({ ...currentAnime, synopsis: theme.description });
    setEditorialTheme('');
    setSources([]);
    setArticleImages([]);
    setArticleContext('');
    setSelectedIds(new Set());
    setSourcePage(1);
    setSourceUpdatedAt('');
    setSourceStatus('');
    setSourceSearchStarted(false);
    releaseSceneVideoUrls();
    setScenes(preserveSceneImages(SCENES.map(resetSceneImage), currentAnime.title, { requireTagMatch: true }));
    setView('studio');
    setSection('production');
    setStage('collect');
    setWizardStep('script');
    setScriptReady(false);
    setScriptValidated(false);
    setVoiceValidated(false);
    setImagesValidated(false);
    setVoiceReady(false);
    setVoiceArchiveSaved(false);
    setVoicePaused(false);
    setVideoUrl('');
    setVideoTitle('');
    setThumbnailImages([]);
    setImageSearchDone(false);
    notify(`Theme “${theme.title}” selected`);
  }

  function changeAnime(title, manual = true) {
    if (manual) animeManuallySelected.current = true;
    if (animeIdentity(title) === animeIdentity(anime.title)) {
      setAnime((current) => ({ ...current, title }));
      return;
    }
    imageEpoch.current += 1;
    sourceSearchEpoch.current += 1;
    sourceRefreshLock.current = null;
    setSourceRefreshing(false);
    imageLocks.current.clear();
    setReplacingSceneIds(new Set());
    setImageSearchBusy(false);
    setImageSearchDone(false);
    releaseSceneVideoUrls();
    setScenes((current) => preserveSceneImages(current.map((scene) => resetSceneImage(clearSceneVideo(scene))), title, { requireTagMatch: true }));
    setAnime((current) => ({ ...current, title, coverUrl: animeIdentity(title) === animeIdentity(DEMO_ANIME.title) ? DEMO_ANIME.coverUrl : '' }));
    setEditorialTheme('');
    setQuery((current) => `${title} — ${current.split(' — ').slice(1).join(' — ') || 'anime forum discussion'}`);
    setSources([]);
    setArticleImages([]);
    setArticleContext('');
    setSelectedIds(new Set());
    setSourcePage(1);
    setSourceUpdatedAt('');
    setSourceStatus('');
    setSourceSearchStarted(false);
    setScriptReady(false);
    setScriptValidated(false);
    setVoiceValidated(false);
    setImagesValidated(false);
    setVoiceReady(false);
    setVoiceArchiveSaved(false);
    setVideoUrl('');
    setVideoTitle('');
    setThumbnailImages([]);
    setRenderedMusicVolume(null);
    if (manual) setWizardStep('script');
    setVoiceTimeline([]);
    setVoicedScript('');
    setVoiceAudioUrl('');
  }

  function toggleSource(id) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function chooseDetectedAnime(title) {
    changeAnime(title);
    notify(`${title} sélectionné · cliquez sur « Rechercher » pour charger les discussions`);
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
    notify('Collecte en cours · lecture des articles en ligne');
    try {
      const response = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, anime: anime.title.trim() }) });
      const data = await response.json();
      const nextSources = Array.isArray(data.sources) ? selectAnimeSources(data.sources, anime.title) : [];
      if (!nextSources.length) {
        setSources([]);
        setSelectedIds(new Set());
        return notify('Aucune conversation identifiable trouvée · les discussions génériques ont été exclues.');
      }
      setSources(nextSources);
      setSelectedIds(new Set(nextSources.map((source) => source.id)));
      updateProviderState(data);
      setStage('collect');
      notify(data.mode === 'tavily' ? 'Collecte Tavily terminée · sélectionnez les sources fortes' : 'Mode démo · sources prêtes pour l’analyse');
    } catch {
      setSources([]);
      setSelectedIds(new Set());
      notify('Serveur indisponible · aucune discussion de démonstration ne sera utilisée');
    } finally {
      setBusy(false);
    }
  }

  async function analyzeSources() {
    if (!selectedSources.length) return notify('Sélectionnez au moins une source pour raisonner');
    setBusy(true);
    notify('Analyse éditoriale · extraction des tensions et raisonnements');
    try {
      const response = await fetch('/api/analyze', { method: 'POST', signal: AbortSignal.timeout(200_000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sources: selectedSources, anime: anime.title.trim(), durationSeconds: targetDurationSeconds }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error([data.error, data.detail].filter(Boolean).join(' — ') || `Erreur d’analyse (${response.status}).`);
      setAnalysis(data.analysis || DEMO_ANALYSIS);
      editScript(cleanNarration(data.analysis?.script || DEMO_ANALYSIS.script));
      updateProviderState(data);
      setTab('analysis');
      setStage('analyze');
      const providerNames = { gemini: 'Gemini', groq: 'Groq', openai: 'OpenAI', 'cloudflare-workers-ai': 'Cloudflare Workers AI' };
      const providerName = providerNames[data.provider] || (data.mode === 'gemini' ? 'Gemini' : 'démo');
      notify(data.mode === 'demo'
        ? 'Analyse démo terminée · angle éditorial trouvé'
        : data.mode === 'gemini' && data.modelFallback
          ? `Gemini a répondu via le modèle alternatif ${data.model} · angle éditorial trouvé`
          : `Analyse ${providerName} terminée · angle éditorial trouvé`);
    } catch (error) {
      notify(`Analyse impossible : ${error.message || 'connexion au serveur échouée.'}`);
    } finally {
      setBusy(false);
    }
  }

  function saveScript() {
    setStage('script');
    notify('Script sauvegardé dans le dossier de production');
  }

  function editScript(value) {
    imageEpoch.current += 1; // Invalidate in-flight clip suggestions for the previous narration.
    setScript(value);
    setScriptValidated(false);
    setVoiceValidated(false);
    setImagesValidated(false);
    setWizardStep('script');
    setVoiceReady(false);
    setGeneratedVoiceProfile('');
    setVoiceArchiveSaved(false);
    setVoiceTimeline([]);
    setVoiceAudioUrl('');
    setRenderedMusicVolume(null);
    setVideoUrl('');
    setVideoTitle('');
    setThumbnailImages([]);
    setVoicePlaying(false);
    setVoicePaused(false);
  }

  async function generateVoice() {
    if (busy) return;
    let spokenText = cleanNarration(script);
    const requiredVoiceSeconds = minimumVoiceDurationSeconds(targetDurationSeconds);
    const minimumWords = minimumNarrationWords(targetDurationSeconds);
    if (countScriptWords(spokenText) < minimumWords) {
      return notify(`Le script contient ${countScriptWords(spokenText)} mots ; il en faut au moins ${minimumWords} pour cette durée. Il ne sera pas répété automatiquement : ajoutez des idées distinctes ou choisissez une durée plus courte.`);
    }
    let groups = narrationGroups(spokenText);
    if (!groups.length) return notify('Écrivez la narration avant de générer la voix off.');
    const epoch = imageEpoch.current;
    const controller = new AbortController();
    let audioContext;
    setBusy(true);
    setVoiceValidated(false);
    setImagesValidated(false);
    setVoiceReady(false);
    setVoiceArchiveSaved(false);
    setVoiceProgress(`0 / ${groups.length} phrases`);
    try {
      audioContext = new AudioContext({ sampleRate: 24000 });
      let tracks = new Array(groups.length);
      let generationProvider = null;
      let cursor = 1;
      let completed = 0;
      let primaryWorkerError = null;
      const requestTrack = async (text, provider = null) => {
        const cacheKey = `${requiredVoiceProfile}:${provider || selectedVoiceProvider}:${text}`;
        let track = voiceCache.current.get(cacheKey);
        if (track && provider && track.provider !== provider) track = null;
        if (track) return track;
        const response = await fetch('/api/voice', {
          method: 'POST', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60_000)]),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, language: 'en-US', contentMode, editorialTheme, voiceProfile: requiredVoiceProfile, ...(provider && provider !== 'auto' ? { provider } : {}) }),
        });
        if (!response.ok) {
          const failure = await response.json().catch(() => ({}));
          throw new Error([failure.error, failure.detail].filter(Boolean).join(' — ') || `Erreur vocale (${response.status}).`);
        }
        if (philosophyMode && response.headers.get('x-voice-profile') !== PHILOSOPHY_VOICE_PROFILE) {
          await response.body?.cancel();
          throw new Error('Le fournisseur n’a pas confirmé le profil masculin grave. Aucun remplacement par une voix générique n’a été accepté.');
        }
        const blob = await response.blob();
        if (!blob.type.startsWith('audio/') || !blob.size) throw new Error('Le serveur n’a pas renvoyé de piste audio valide.');
        const decoded = await audioContext.decodeAudioData(await blob.arrayBuffer());
        const samples = new Float32Array(decoded.length);
        for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
          const values = decoded.getChannelData(channel);
          for (let frame = 0; frame < samples.length; frame++) samples[frame] += values[frame] / decoded.numberOfChannels;
        }
        const selectedProvider = response.headers.get('x-voice-provider') || provider || 'gemini';
        track = { text, samples, sampleRate: decoded.sampleRate, provider: selectedProvider };
        voiceCache.current.set(cacheKey, track);
        return track;
      };
      // Resolve the compatible deep voice once, then keep that provider for every phrase.
      // Generic Google TTS is never used for philosophy, including cached phrases.
      tracks[0] = await requestTrack(groups[0], selectedVoiceProvider);
      generationProvider = tracks[0].provider;
      completed = 1;
      if (epoch === imageEpoch.current) setVoiceProgress(`${completed} / ${groups.length} phrases`);
      // Two bounded requests, never a request for every phrase at once.
      const worker = async () => {
        while (cursor < groups.length && !controller.signal.aborted) {
          const index = cursor++;
          const text = groups[index];
          const track = await requestTrack(text, generationProvider);
          tracks[index] = track;
          completed++;
          if (epoch === imageEpoch.current) setVoiceProgress(`${completed} / ${groups.length} phrases`);
        }
      };
      const workers = Array.from({ length: Math.min(2, Math.max(0, groups.length - 1)) }, () => worker().catch((error) => {
        // Preserve the provider failure (such as Gemini's 429 quota error),
        // rather than showing the sibling request's expected abort as the cause.
        if (!primaryWorkerError && !controller.signal.aborted) primaryWorkerError = error;
        controller.abort();
        throw primaryWorkerError || error;
      }));
      const results = await Promise.allSettled(workers);
      const failed = results.find((result) => result.status === 'rejected');
      if (failed) throw failed.reason;
      if (epoch !== imageEpoch.current) return;
      let assembled = assembleSentenceAudio(tracks);
      if (!meetsMinimumVoiceDuration(assembled.duration, targetDurationSeconds)) {
        throw new Error(`La voix couvre ${Math.floor(assembled.duration)} s au lieu des ${requiredVoiceSeconds} s minimum. Le texte n’a pas été répété ; développez-le avec des idées distinctes ou choisissez une durée plus courte.`);
      }
      const blob = new Blob([encodeMonoWav(assembled.samples, assembled.sampleRate)], { type: 'audio/wav' });
      let archivedAudio = false;
      if (activeGenerationId.current) {
        try {
          await saveVoiceArchive(activeGenerationId.current, blob);
          archivedAudio = true;
        } catch (archiveError) {
          console.warn('[voice archive]', archiveError);
        }
      }
      setVoiceAudioUrl(URL.createObjectURL(blob));
      setVoiceTimeline(assembled.timeline);
      setVoicedScript(spokenText);
      const animeKey = animeIdentity(anime.title);
      const previouslyUsedImages = imageUseHistory[animeKey] || [];
      const generationSeed = previouslyUsedImages.length + generationHistory.filter((item) => animeIdentity(item.anime) === animeKey).length;
      const nextScenes = buildNarrationScenes(assembled.timeline, scenes, anime.title, { excludeImageUrls: previouslyUsedImages, seed: generationSeed, strictNarrationMatch: philosophyMode });
      const retainedVideoUrls = new Set(nextScenes.map((scene) => scene.videoUrl).filter(Boolean));
      for (const url of sceneVideoObjectUrls.current) {
        if (!retainedVideoUrls.has(url)) {
          URL.revokeObjectURL(url);
          sceneVideoObjectUrls.current.delete(url);
        }
      }
      setScenes(nextScenes);
      setImageSearchDone(false);
      setVideoUrl('');
      setGeneratedVoiceProfile(requiredVoiceProfile);
      setVoiceReady(true);
      setVoiceArchiveSaved(archivedAudio);
      setVoicePlaying(false);
      setVoicePaused(false);
      const providerLabel = VOICE_PROVIDER_OPTIONS.find((option) => option.id === generationProvider)?.label || generationProvider;
      notify(`Voix off ${philosophyMode ? 'masculine grave ' : ''}prête avec ${providerLabel} · ${Math.round(assembled.duration)} s de narration pour ${requiredVoiceSeconds} s minimum · ${groups.length} plans calés sur les phrases.`);
    } catch (error) {
      setVoiceReady(false);
      const message = error.message || 'connexion au serveur échouée.';
      notify(message.includes('limite de requêtes Gemini')
        ? `Quota de voix Gemini atteint : ${message} Attendez le délai indiqué par Google avant de réessayer.`
        : `Génération vocale impossible : ${message}`);
    } finally {
      if (audioContext) await audioContext.close();
      setVoiceProgress('');
      setBusy(false);
    }
  }

  function toggleVoicePlayback() {
    if (!voiceReady) return notify('Generate the voice-over first');
    const audio = voiceAudioRef.current;
    if (!audio) return notify('Generate the voice-over first');
    if (!audio.paused) {
      audio.pause();
      setVoicePlaying(false);
      setVoicePaused(true);
      return;
    }
    if (audio.ended) audio.currentTime = 0;
    audio.play().catch(() => notify('Press Play again to start the English narration.'));
    setVoicePlaying(true);
    setVoicePaused(false);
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

  async function requestSceneImages(targetScenes, replace = false, diversify = false) {
    const epoch = imageEpoch.current;
    const title = anime.title.trim();
    if (!title) return notify('Indiquez d’abord l’anime traité.');
    addDebugLog('info', 'images.request.started', { anime: title, sceneIds: targetScenes.map((scene) => scene.id), replace, diversify, providerState: providers });
    try {
      // L’API classe d’abord la bibliothèque vérifiée avec les mots du titre et de la phrase ;
      // les images de catalogue générales ne doivent pas court-circuiter cette pertinence.
      const globallyExcluded = diversify ? imageUseHistory[animeIdentity(title)] || [] : [];
      const usedImageUrls = new Set([
        ...scenes.map((scene) => scene.imageUrl),
        ...targetScenes.flatMap((scene) => scene.imageHistory || []),
        ...globallyExcluded,
      ].filter((url) => typeof url === 'string' && /^https:\/\//i.test(url)));
      const searchVariantBase = imageSearchRotation.current++;
      const imagesByScene = [];
      const responseModes = [];
      let cloudflareUnavailable = false;
      let geminiRateLimited = false;
      // Une invocation Pages par scène évite d’accumuler les fetch Tavily,
      // téléchargements CDN et vérifications Gemini dans le quota Cloudflare.
      for (let offset = 0; offset < targetScenes.length; offset += 1) {
        if (epoch !== imageEpoch.current) return;
        const batch = targetScenes.slice(offset, offset + 1);
        setImageSearchProgress(`Scène ${offset + 1}/${targetScenes.length} · ${batch[0]?.title || 'recherche'}`);
        if (geminiRateLimited) {
          imagesByScene.push({ id: batch[0]?.id, anime: title, images: [], reason: 'gemini_rate_limited', rejections: { errors: { gemini_rate_limited: 1 } } });
          continue;
        }
        if (cloudflareUnavailable) {
          imagesByScene.push({ id: batch[0]?.id, anime: title, images: [], reason: 'cloudflare_unavailable', rejections: { error: 'Recherche interrompue après plusieurs erreurs Cloudflare 502/503/504.' } });
          continue;
        }
        // Espace les appels; n’essaie pas indéfiniment les timeouts réseau.
        if (offset > 0) await new Promise((resolve) => setTimeout(resolve, 1200));
        if (epoch !== imageEpoch.current) return;
        let response = null;
        let transportError = null;
        let attempts = 0;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          attempts = attempt + 1;
          try {
            response = await fetch('/api/images', {
              method: 'POST', signal: AbortSignal.timeout(45_000), headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ anime: title, articleImages: articleImages.slice(0, 3), articleContext, scenes: batch.map((scene) => ({
                id: scene.id, title: scene.title, narration: scene.narration, searchVariant: searchVariantBase + offset,
                currentImageUrl: scene.imageUrl || '',
                excludeUrls: [...new Set([...usedImageUrls, ...(replace ? [scene.imageUrl] : []), ...(scene.imageHistory || [])].filter((url) => typeof url === 'string' && /^https:\/\//i.test(url)))],
              })) }),
            });
            transportError = null;
          } catch (error) {
            transportError = error;
            response = null;
            break;
          }
          if (response && ![502, 503, 504].includes(response.status)) break;
          if (attempt < 1) {
            await response?.body?.cancel().catch(() => {});
            await new Promise((resolve) => setTimeout(resolve, 1200));
            if (epoch !== imageEpoch.current) return;
          }
        }
        if (!response || [502, 503, 504].includes(response.status)) {
          const detail = response ? await response.text().catch(() => '') : String(transportError?.message || 'Échec réseau');
          const message = response
            ? `Cloudflare HTTP ${response.status}: ${detail.slice(0, 120).replace(/\s+/g, ' ')}`
            : String(transportError?.message || 'Échec réseau').slice(0, 180);
          cloudflareUnavailable = true;
          addDebugLog('error', 'images.batch.failed', { sceneId: batch[0]?.id, status: response?.status || null, message, retryCount: Math.max(0, attempts - 1) });
          imagesByScene.push({ id: batch[0]?.id, anime: title, images: [], reason: 'cloudflare_unavailable', rejections: { error: message } });
          continue;
        }
        const responseText = await response.text();
        let result;
        try { result = JSON.parse(responseText); } catch {
          const contentType = response.headers.get('content-type') || 'inconnu';
          const message = `API images : réponse non JSON (HTTP ${response.status}, ${contentType}). ${responseText.slice(0, 120).replace(/\s+/g, ' ')}`;
          addDebugLog('error', 'images.batch.failed', { sceneId: batch[0]?.id, status: response.status, message });
          imagesByScene.push({ id: batch[0]?.id, anime: title, images: [], reason: 'request_failed', rejections: { error: message } });
          continue;
        }
        const hitGeminiRateLimit = containsGeminiRateLimit(result);
        if (hitGeminiRateLimit) {
          geminiRateLimited = true;
          addDebugLog('error', 'images.gemini.rate_limited', { sceneId: batch[0]?.id, status: 429, message: 'Gemini rate limit reached; remaining scene calls stopped.' });
        }
        addDebugLog(response.ok ? 'info' : 'error', 'images.response', { status: response.status, mode: result.mode, geminiRateLimited: hitGeminiRateLimit, diagnostics: result.diagnostics || null, imagesByScene: (result.imagesByScene || []).map((item) => ({ id: item.id, reason: item.reason, imageCount: item.images?.length || 0, rejections: item.rejections || {} })) });
        if (!response.ok) {
          const message = result.error || `Image search failed (${response.status})`;
          addDebugLog('error', 'images.batch.failed', { sceneId: batch[0]?.id, status: response.status, message });
          imagesByScene.push({ id: batch[0]?.id, anime: title, images: [], reason: 'request_failed', rejections: { error: message } });
          continue;
        }
        if (result.mode) responseModes.push(result.mode);
        const sceneResults = result.imagesByScene || [];
        for (const sceneResult of sceneResults) {
          if (Array.isArray(sceneResult.images)) for (const imageUrl of sceneResult.images) usedImageUrls.add(imageUrl);
        }
        imagesByScene.push(...sceneResults);
      }
      const data = { imagesByScene };
      if (epoch !== imageEpoch.current) return;
      const results = Array.isArray(data.imagesByScene) ? data.imagesByScene : [];
      setScenes((current) => {
        const base = diversify ? current.map((scene) => ({
          ...scene,
          imageHistory: [...new Set([...(scene.imageHistory || []), ...globallyExcluded])].slice(-100),
          suggestions: (scene.suggestions || []).filter((url) => !globallyExcluded.includes(url)),
        })) : current;
        return avoidAdjacentDuplicates(applySceneImageResults(base, results, title, targetScenes.map((scene) => scene.id), replace), title);
      });
      setImageSearchDone(true);
      const hasImages = results.some((result) => animeIdentity(result.anime) === animeIdentity(title) && result.images?.length);
      const hasGeminiRateLimit = containsGeminiRateLimit(results);
      const verifiedImageCount = results.filter((result) => animeIdentity(result.anime) === animeIdentity(title) && result.images?.length).length;
      const hasProviderConfigProblem = responseModes.includes('unavailable') || !providers.tavily || !providers.gemini;
      const hasDownloadProblem = results.some((result) => Object.keys(result?.rejections || {}).some((key) => ['verification_failed', 'image_unavailable', 'unsuitable_image_dimensions'].includes(key)) || Object.keys(result?.rejections?.errors || {}).some((key) => key.startsWith('unsuitable_image_dimensions')));
      const hasVisualRejection = results.some((result) => result?.rejections?.visual_verification_rejected);
      notify(hasGeminiRateLimit
        ? `Quota Gemini atteint (HTTP 429) : ${verifiedImageCount} image(s) validée(s). Les scènes restantes ont été arrêtées pour éviter d’autres appels inutiles. Vérifiez le quota du projet ou réessayez plus tard.`
        : hasImages ? `Images de ${title} prêtes · une image par plan` : hasProviderConfigProblem
        ? `Recherche d’images indisponible : Tavily et Gemini doivent être connectés dans Cloudflare Pages.`
        : hasDownloadProblem
          ? `Les résultats d’images de ${title} n’ont pas pu être téléchargés ou lus. Aucun visuel non vérifié n’a été utilisé.`
          : hasVisualRejection
            ? `Aucune image confirmée pour ${title}. Gemini a refusé les images qui ne reflètent pas précisément le texte.`
            : `Aucun candidat exploitable trouvé pour ${title}. Tavily n’a pas fourni d’image suffisamment pertinente.`);
    } catch (error) {
      addDebugLog('error', 'images.request.failed', { message: String(error?.message || error), anime: title });
      if (epoch === imageEpoch.current) notify('Recherche indisponible · aucune image d’un autre anime ne sera utilisée.');
    }
  }

  async function searchOnlineImages({ diversify = false } = {}) {
    if (imageSearchBusy || imageLocks.current.size) return;
    const targets = diversify ? scenes : scenes.filter((scene) => !scene.imageUrl);
    if (!targets.length) { setImageSearchDone(true); return; }
    setImagesValidated(false);
    const epoch = imageEpoch.current;
    setImageSearchBusy(true);
    setImageSearchProgress(`Scène 1/${targets.length} · préparation`);
    try {
      await requestSceneImages(targets, diversify, diversify);
    } finally {
      if (epoch === imageEpoch.current) {
        setImageSearchBusy(false);
        setImageSearchProgress('');
      }
    }
  }

  async function replaceSceneImage(id) {
    if (imageSearchBusy || imageLocks.current.has(id)) return;
    const scene = scenes.find((item) => item.id === id);
    if (!scene) return;
    setImagesValidated(false);
    imageVersions.current.set(id, (imageVersions.current.get(id) || 0) + 1);
    const nextUrl = nextSceneImage(scene, anime.title);
    if (nextUrl) {
      setScenes((current) => current.map((item) => item.id === id ? selectSceneImage(item, nextUrl, anime.title) : item));
      return;
    }
    const epoch = imageEpoch.current;
    imageLocks.current.add(id);
    setReplacingSceneIds(new Set(imageLocks.current));
    try {
      await requestSceneImages([scene], true, true);
    } finally {
      if (epoch === imageEpoch.current) {
        imageLocks.current.delete(id);
        setReplacingSceneIds(new Set(imageLocks.current));
      }
    }
  }

  function discardBrokenImage(id, failedUrl) {
    setImagesValidated(false);
    setScenes((current) => current.map((scene, index) => {
      if (scene.id !== id) return scene;
      const updated = discardSceneImage(scene, failedUrl, anime.title);
      const neighbours = new Set([current[index - 1]?.imageUrl, current[index + 1]?.imageUrl]);
      if (!updated.imageUrl || !neighbours.has(updated.imageUrl)) return updated;
      const alternate = sceneImageCandidates(updated).find((url) => !neighbours.has(url));
      return alternate ? selectSceneImage(updated, alternate, anime.title) : updated;
    }));
  }

  function uploadSceneVideo(id, event) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    const validation = validateSceneVideoFile(file);
    if (!validation.ok) {
      return notify(validation.reason === 'file_too_large'
        ? 'Clip trop volumineux. La limite est de 100 Mo par scène.'
        : 'Format vidéo non pris en charge. Choisissez un MP4, WebM, MOV, M4V ou OGV.');
    }
    const currentScene = scenes.find((scene) => scene.id === id);
    if (!currentScene) return;
    if (currentScene.videoUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(currentScene.videoUrl);
      sceneVideoObjectUrls.current.delete(currentScene.videoUrl);
    }
    const videoUrl = URL.createObjectURL(file);
    sceneVideoObjectUrls.current.add(videoUrl);
    setScenes((current) => current.map((scene) => scene.id === id ? attachSceneVideo(scene, videoUrl, file) : scene));
    setImagesValidated(false);
    setVideoUrl('');
    notify(`Extrait ajouté à la scène ${id} · il sera lu sans son et une seule fois.`);
  }

  async function autoBuildYoutubeClip(scene) {
    setYoutubeClipJobs((current) => ({ ...current, [scene.id]: 'recherche' }));
    const sentence = String(scene.narration || scene.description || scene.title || '').trim();
    const searchEpoch = imageEpoch.current;
    const searchPolicy = { contentMode, editorialTheme, strictNarrationMatch: philosophyMode };
    const ensureCurrentSearch = () => {
      if (searchEpoch !== imageEpoch.current) throw new Error('Le projet a changé pendant la recherche. Relancez le repérage pour la nouvelle narration.');
    };
    let candidates = [];
    const articleTitle = selectedArticle?.title || articleContext || '';
    const searchAnime = isGeneralMode ? 'anime' : anime.title;
    const searchVariants = (philosophyMode ? [
      { anime: searchAnime, articleTitle: '' },
      { anime: '', articleTitle: '' },
    ] : [
      { anime: searchAnime, articleTitle: '' },
      { anime: '', articleTitle: '' },
      { anime: searchAnime, articleTitle },
      { anime: '', articleTitle },
    ]).filter((variant, index, all) => variant.anime !== all[index - 1]?.anime || variant.articleTitle !== all[index - 1]?.articleTitle);
    for (const [searchIndex, variant] of searchVariants.entries()) {
      ensureCurrentSearch();
      setYoutubeClipJobs((current) => ({ ...current, [scene.id]: `recherche YouTube ${searchIndex + 1}/${searchVariants.length}` }));
      const searchResponse = await fetch('/api/video-clip-search', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sentence, ...searchPolicy, anime: variant.anime, articleTitle: variant.articleTitle, creativeCommonsOnly: true }),
      });
      const search = await searchResponse.json().catch(() => ({}));
      ensureCurrentSearch();
      if (!searchResponse.ok) throw new Error(search.error || 'Recherche YouTube impossible.');
      if (philosophyMode && search.sentence !== sentence) continue;
      if (search.status === 'unavailable') throw new Error(search.error || 'La recherche YouTube n’est pas configurée.');
      const licensed = (search.videos || []).filter((video) => video.license === 'creativeCommon');
      candidates = [...new Map([...candidates, ...licensed].map((video) => [video.id, video])).values()];
      if (candidates.length >= 6) break;
    }
    candidates = candidates.slice(0, 6);
    if (!candidates.length) throw new Error(philosophyMode
      ? 'Aucune source Creative Commons directement liée à cette phrase. Le plan reste vide, sans compilation ni ambiance de remplacement.'
      : 'Aucun résultat YouTube Creative Commons. La recherche a essayé la phrase seule, le titre de l’anime et le thème de l’article.');
    let best = null;
    const suggestions = [];
    for (let index = 0; index < candidates.length; index += 1) {
      ensureCurrentSearch();
      const candidate = candidates[index];
      setYoutubeClipJobs((current) => ({ ...current, [scene.id]: `analyse IA ${index + 1}/${candidates.length}` }));
      const analysisResponse = await fetch('/api/video-clips/analyze', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoUrl: candidate.url,
          sentence,
          ...searchPolicy,
          articleTitle: philosophyMode ? '' : selectedArticle?.title || videoTitle || '',
          articleContext: philosophyMode ? '' : articleContext,
          animeTitle: isGeneralMode ? '' : anime.title,
        }),
      });
      const analysis = await analysisResponse.json().catch(() => ({}));
      ensureCurrentSearch();
      if (!analysisResponse.ok || (philosophyMode && analysis.sentence !== sentence)) continue;
      const match = selectVideoMatches(analysis.matches, { sentence, ...searchPolicy })[0];
      if (match) {
        const suggestion = youtubeSuggestionData(candidate, match);
        suggestions.push(suggestion);
        if (!best || suggestion.score > best.score) best = suggestion;
      }
      if (best?.score >= (philosophyMode ? 0.9 : 0.8)) break;
    }
    if (!best) throw new Error(philosophyMode
      ? 'Aucun passage directement lié à la phrase n’a été confirmé par l’analyse vidéo. Une simple ambiance ou des miniatures ne suffisent pas ; le plan reste vide.'
      : 'L’IA n’a pas trouvé de passage dans les vidéos licenciées.');
    suggestions.sort((left, right) => right.score - left.score);
    setScenes((current) => current.map((item) => item.id === scene.id && !item.videoLocked && String(item.narration || item.description || item.title || '').trim() === sentence ? { ...item, youtubeSuggestions: suggestions.slice(0, 3), youtubeSearchStatus: 'ready' } : item));
    setYoutubeClipJobs((current) => ({ ...current, [scene.id]: 'passage repéré' }));
  }

  async function autoBuildMissingYoutubeClips() {
    const targets = scenes.filter((scene) => !scene.videoLocked && (!scene.videoUrl || scene.videoSource === 'sakugabooru'));
    if (!targets.length) return notify('Aucun plan déverrouillé ne nécessite un repérage YouTube.');
    const searchEpoch = imageEpoch.current;
    setClipSearchBusy(true);
    setAutoRenderReady(false);
    let completed = 0;
    const failures = [];
    for (let index = 0; index < targets.length; index += 1) {
      if (searchEpoch !== imageEpoch.current) break;
      const scene = targets[index];
      setYoutubeAutoProgress(`IA : plan ${index + 1}/${targets.length} · ${scene.narration || scene.title}`);
      try { await autoBuildYoutubeClip(scene); completed += 1; }
      catch (error) { failures.push(`plan ${scene.id}: ${error.message}`); }
      finally { setYoutubeClipJobs((current) => { const next = { ...current }; delete next[scene.id]; return next; }); }
    }
    setYoutubeAutoProgress('');
    setClipSearchBusy(false);
    if (searchEpoch !== imageEpoch.current) return notify('Repérage interrompu : la narration a changé. Aucun résultat de l’ancien texte ne sera réutilisé.');
    setImagesValidated(false);
    setVideoUrl('');
    setAutoRenderReady(false);
    notify(`Recherche terminée : ${completed}/${targets.length} plans avec un passage repéré. Ouvrez le lien précis puis importez le clip téléchargé dans chaque scène.${failures.length ? ` ${failures.slice(0, 2).join(' · ')}` : ''}`);
  }

  function useSakugabooruClip(id, clip) {
    const currentScene = scenes.find((scene) => scene.id === id);
    if (!currentScene) return;
    const alreadyAssignedScene = scenes.find((scene) => scene.id !== id && scene.videoSource === 'sakugabooru' && String(scene.videoClipId || '') === String(clip.id));
    if (alreadyAssignedScene) return notify(`Ce clip est déjà affecté au plan ${alreadyAssignedScene.id}. Retirez d’abord le doublon ou choisissez un autre extrait.`);
    if (currentScene.videoUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(currentScene.videoUrl);
      sceneVideoObjectUrls.current.delete(currentScene.videoUrl);
    }
    let videoUrl;
    try { videoUrl = sakugabooruMediaProxyUrl(clip.videoUrl); }
    catch { return notify('Adresse de clip Sakugabooru invalide.'); }
    setScenes((current) => current.map((scene) => scene.id === id ? attachSakugabooruClip(scene, clip, videoUrl) : scene));
    setImagesValidated(false);
    setVideoUrl('');
    notify(`Clip Sakugabooru #${clip.id} ajouté au plan ${id} · la licence n’a pas été vérifiée par ForumForge.`);
  }

  function autoSelectSakugabooruClips(assignments) {
    const eligible = assignments.filter(({ sceneId }) => scenes.some((scene) => String(scene.id) === String(sceneId) && !scene.videoLocked && !scene.videoUrl && !scene.videoSource && !scene.videoClipId && !scene.videoFilename));
    if (!eligible.length) return;
    const prepared = autoAttachSakugabooruClips(scenes, eligible, (clip) => sakugabooruMediaProxyUrl(clip.videoUrl));
    if (!prepared.assignedSceneIds.length) return;
    setScenes((current) => autoAttachSakugabooruClips(current, eligible, (clip) => sakugabooruMediaProxyUrl(clip.videoUrl)).scenes);
    setImagesValidated(false);
    setVideoUrl('');
    const count = prepared.assignedSceneIds.length;
    notify(`${count} clip${count > 1 ? 's' : ''} distinct${count > 1 ? 's' : ''} affecté${count > 1 ? 's' : ''} automatiquement aux plans vides. Droits Sakugabooru non vérifiés.`);
  }

  function clearRepeatedSakugabooruClips() {
    const duplicateSceneIds = duplicateSakugabooruSceneIds(scenes).filter((id) => !scenes.find((scene) => scene.id === id)?.videoLocked);
    if (!duplicateSceneIds.length) return;
    const sceneList = duplicateSceneIds.join(', ');
    if (!window.confirm(`Retirer les clips Sakugabooru répétés des plans ${sceneList} ? La première affectation de chaque clip sera conservée.`)) return;
    setScenes((current) => clearDuplicateSakugabooruClips(current, { respectLocks: true }).scenes);
    setImagesValidated(false);
    setVideoUrl('');
    notify(`Clips répétés retirés des plans ${sceneList}. Ils restent disponibles pour une nouvelle sélection manuelle.`);
  }

  function removeSceneVideo(id) {
    const currentScene = scenes.find((scene) => scene.id === id);
    if (currentScene?.videoUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(currentScene.videoUrl);
      sceneVideoObjectUrls.current.delete(currentScene.videoUrl);
    }
    setScenes((current) => current.map((scene) => scene.id === id ? clearSceneVideo(scene) : scene));
    setImagesValidated(false);
    setVideoUrl('');
  }

  async function generateVideo() {
    if (renderingVideo) return;
    if (!voiceReady || !voiceAudioUrl || !voiceTimeline.length) return notify('Régénérez la voix off pour synchroniser chaque phrase avec son image.');
    if (cleanNarration(script) !== voicedScript || scenes.length !== voiceTimeline.length || scenes.some((scene, index) => scene.narration !== voiceTimeline[index].text)) return notify('Le script a changé. Régénérez la voix off avant le rendu.');
    if (philosophyMode && generatedVoiceProfile !== PHILOSOPHY_VOICE_PROFILE) return notify('Régénérez la voix masculine grave avant le rendu philosophie.');
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return notify('Ce navigateur ne peut pas exporter la vidéo. Utilisez Chrome ou Edge.');
    let audioContext;
    let audioSource;
    let musicSource;
    let musicGain;
    let stream;
    let recorder;
    let animationFrame;
    let animationTimer;
    let stopTimer;
    let watchdogTimer;
    let visibilityHandler;
    let musicUnavailable = false;
    let loadedVisuals = [];
    setRenderingVideo(true);
    notify('Rendu vidéo lancé · vous pouvez changer d’onglet, le rendu continue en arrière-plan.');
    try {
      audioContext = new AudioContext();
      await audioContext.resume();
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const context = canvas.getContext('2d');
      if (!context || !scenes.length) throw new Error('Storyboard vide');
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      const loadVideo = (url) => new Promise((resolve) => {
        const candidate = document.createElement('video');
        configureOneShotSceneVideo(candidate);
        candidate.muted = true;
        candidate.defaultMuted = true;
        candidate.playsInline = true;
        candidate.preload = 'auto';
        const release = () => { candidate.pause(); candidate.removeAttribute('src'); candidate.load(); };
        const timer = setTimeout(() => { candidate.onloadeddata = null; candidate.onerror = null; release(); resolve(null); }, 15000);
        const finish = (result) => { clearTimeout(timer); if (!result) release(); resolve(result); };
        candidate.onloadeddata = () => finish(candidate);
        candidate.onerror = () => finish(null);
        candidate.src = url;
        candidate.load();
      });
      loadedVisuals = await preloadSceneVideos(scenes, loadVideo, 4);
      const audioBuffer = await audioContext.decodeAudioData(await (await fetch(voiceAudioUrl)).arrayBuffer());
      // The narration duration is measured from the generated voice, but the
      // exported film must also respect the duration selected in the wizard.
      // Pad with silence when the narration is shorter; never cut a sentence
      // when the narration is longer than the requested target.
      const renderDuration = Math.max(audioBuffer.duration, targetDurationSeconds);
      // When every storyboard scene has its own clip, preserve the exact
      // scene-to-clip mapping. The sequential playlist is only a fallback
      // for legacy projects that do not have a complete scene storyboard.
      const storyboardUsesSceneVideos = shouldUseStoryboardSceneVideos(loadedVisuals);
      for (const visual of loadedVisuals) if (visual?.kind === 'video') configureLoopingSceneVideo(visual.media);
      const videoPlaylist = storyboardUsesSceneVideos
        ? { clips: [], sourceDuration: 0, targetDuration: renderDuration, playbackRate: 1, requiredClipCount: 0, coveragePossible: true, maxShotDuration: MAX_SCENE_VIDEO_SHOT_SECONDS }
        : buildSequentialSceneVideoPlaylist(loadedVisuals, renderDuration);
      const renderAudioBuffer = renderDuration > audioBuffer.duration + 0.001
        ? audioContext.createBuffer(audioBuffer.numberOfChannels, Math.ceil(renderDuration * audioBuffer.sampleRate), audioBuffer.sampleRate)
        : audioBuffer;
      if (renderAudioBuffer !== audioBuffer) {
        for (let channel = 0; channel < audioBuffer.numberOfChannels; channel++) {
          renderAudioBuffer.getChannelData(channel).set(audioBuffer.getChannelData(channel));
        }
      }
      const canvasStream = canvas.captureStream(30);
      const audioDestination = audioContext.createMediaStreamDestination();
      audioSource = audioContext.createBufferSource();
      audioSource.buffer = renderAudioBuffer;
      audioSource.connect(audioDestination);
      const soundtrack = await prepareBackgroundMusic(audioContext, audioDestination, renderMusicVolume);
      musicSource = soundtrack.source;
      musicGain = soundtrack.gain;
      musicUnavailable = soundtrack.unavailable;
      stream = new MediaStream([...canvasStream.getVideoTracks(), ...audioDestination.stream.getAudioTracks()]);
      const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((type) => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error('Ce navigateur ne prend pas en charge l’export WebM.');
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5000000 });
      const chunks = [];
      let clipQueuePosition = -1;
      let activeClipIndex = -1;
      const failedClipIndexes = new Set();
      let renderFailure = null;
      let slowestPlaybackRate = 1;
      let lastFrameMediaTime = Number.NaN;
      let lastFrameProbeAt = 0;
      let activeClipStartedAt = 0;
      let activeClipEndAt = 0;
      let unchangedMediaTimeSamples = 0;
      const failRender = (error) => {
        if (renderFailure) return;
        renderFailure = error;
        if (recorder && recorder.state !== 'inactive') recorder.stop();
      };
      const activeVideoIsFrozen = (media, now) => {
        if (media.ended) return false;
        if (document.hidden) {
          lastFrameMediaTime = Number.isFinite(media.currentTime) ? media.currentTime : lastFrameMediaTime;
          unchangedMediaTimeSamples = 0;
          return false;
        }
        if (now - lastFrameProbeAt < 250) return false;
        lastFrameProbeAt = now;
        if (media.paused && now - activeClipStartedAt < 1000) {
          lastFrameMediaTime = Number.isFinite(media.currentTime) ? media.currentTime : lastFrameMediaTime;
          unchangedMediaTimeSamples = 0;
          return false;
        }
        const stallThreshold = Math.max(0.001, Math.min(0.01, Number(media.playbackRate || 1) * 0.05));
        if (!Number.isFinite(media.currentTime) || media.paused || isSceneVideoTimeStalled(lastFrameMediaTime, media.currentTime, stallThreshold)) unchangedMediaTimeSamples++;
        else unchangedMediaTimeSamples = 0;
        if (Number.isFinite(media.currentTime)) lastFrameMediaTime = media.currentTime;
        return unchangedMediaTimeSamples >= 4;
      };
      const startNextVideo = (seconds = 0) => {
        if (activeClipIndex >= 0) loadedVisuals[activeClipIndex].media.pause();
        activeClipIndex = -1;
        let attempts = 0;
        while (videoPlaylist.clips.length && attempts < videoPlaylist.clips.length) {
          clipQueuePosition = (clipQueuePosition + 1) % videoPlaylist.clips.length;
          const clip = videoPlaylist.clips[clipQueuePosition];
          attempts += 1;
          if (failedClipIndexes.has(clip.index)) continue;
          const nextMedia = clip.media;
          const remainingClips = videoPlaylist.clips.slice(clipQueuePosition)
            .filter((remaining) => !failedClipIndexes.has(remaining.index));
          const remainingTargetDuration = Math.max(0, renderDuration - seconds);
          const shotDuration = Math.min(MAX_SCENE_VIDEO_SHOT_SECONDS, clip.shotDuration > 0
            ? clip.shotDuration
            : remainingTargetDuration / Math.max(1, remainingClips.length));
          if (shotDuration <= 0) return false;
          const adjustedPlaybackRate = calculateSequentialVideoPlaybackRate(clip.duration, shotDuration);
          clip.shotDuration = shotDuration;
          clip.playbackRate = adjustedPlaybackRate;
          slowestPlaybackRate = Math.min(slowestPlaybackRate, adjustedPlaybackRate);
          configureLoopingSceneVideo(nextMedia);
          if (Number(nextMedia.currentTime) > 0.05 || nextMedia.ended) { try { nextMedia.currentTime = 0; } catch {} }
          nextMedia.muted = true;
          nextMedia.playbackRate = adjustedPlaybackRate;
          lastFrameMediaTime = Number.NaN;
          lastFrameProbeAt = 0;
          activeClipStartedAt = performance.now();
          unchangedMediaTimeSamples = 0;
          activeClipIndex = clip.index;
          activeClipEndAt = seconds + Math.max(0.05, shotDuration - (SCENE_CUT_LEAD_FRAMES / SCENE_VIDEO_FPS));
          nextMedia.play().catch(() => failedClipIndexes.add(clip.index));
          return true;
        }
        return false;
      };
      const draw = (seconds, playClips = true) => {
        const { index, progress } = shotAtTime(voiceTimeline, seconds);
        let visualIndex = index;
        let visual = loadedVisuals[index];
        if (videoPlaylist.clips.length) {
          if (playClips) {
            let activeMedia = activeClipIndex >= 0 ? loadedVisuals[activeClipIndex].media : null;
            if (!activeMedia || activeMedia.ended || failedClipIndexes.has(activeClipIndex) || seconds >= activeClipEndAt - 0.000001) startNextVideo(seconds);
            activeMedia = activeClipIndex >= 0 ? loadedVisuals[activeClipIndex].media : null;
            if (activeMedia && activeVideoIsFrozen(activeMedia, performance.now())) {
              failedClipIndexes.add(activeClipIndex);
              startNextVideo(seconds);
            }
          }
          const playlistVisualIndex = getSequentialPlaylistVisualIndex(videoPlaylist, activeClipIndex, playClips);
          if (playlistVisualIndex === null) {
            const imageIndexes = loadedVisuals
              .map((candidate, candidateIndex) => candidate?.kind === 'image' ? candidateIndex : -1)
              .filter((candidateIndex) => candidateIndex >= 0);
            const fallbackIndex = imageIndexes.sort((left, right) => Math.abs(left - index) - Math.abs(right - index))[0];
            if (fallbackIndex === undefined) return;
            visualIndex = fallbackIndex;
            visual = loadedVisuals[visualIndex];
          } else {
            visualIndex = playlistVisualIndex;
            visual = loadedVisuals[visualIndex];
          }
        }
        const media = visual.media;
        const sourceWidth = visual.kind === 'video' ? media.videoWidth : media.naturalWidth;
        const sourceHeight = visual.kind === 'video' ? media.videoHeight : media.naturalHeight;
        const { x, y, width, height } = imageMotionRect(sourceWidth, sourceHeight, canvas.width, canvas.height, progress, visualIndex);
        if (visual.kind === 'video') {
          if (videoPlaylist.clips.length) {
            const isActiveClip = !playClips || (activeClipIndex === visualIndex && !failedClipIndexes.has(visualIndex) && !media.ended);
            if (!playClips || (isActiveClip && shouldDrawSceneVideoFrame(media, true))) context.drawImage(media, x, y, width, height);
            // Keep the last valid canvas frame during a clip transition. A
            // black fill here made every slow decode look like a black shot.
          } else {
            if (playClips && activeClipIndex !== index) {
              if (activeClipIndex >= 0) loadedVisuals[activeClipIndex].media.pause();
              configureLoopingSceneVideo(media);
              if (Number(media.currentTime) > 0.05 || media.ended) { try { media.currentTime = 0; } catch {} }
              media.muted = true;
              failedClipIndexes.delete(index);
              media.play().catch(() => failedClipIndexes.add(index));
              activeClipIndex = index;
            }
            if (playClips && activeClipIndex === index && media.paused && !media.ended && !failedClipIndexes.has(index)) {
              media.play().catch(() => failedClipIndexes.add(index));
            }
            if (failedClipIndexes.has(index) || !shouldDrawSceneVideoFrame(media, playClips)) {
              // Keep the previous valid frame until the next video frame is
              // available instead of inserting a visible black gap.
            } else context.drawImage(media, x, y, width, height);
          }
        } else {
          if (!videoPlaylist.clips.length && activeClipIndex >= 0) {
            loadedVisuals[activeClipIndex].media.pause();
            activeClipIndex = -1;
          }
          context.drawImage(media, x, y, width, height);
        }
        drawSukiWatermark(context, canvas.width, canvas.height);
      };
      draw(0, false); // Capture a populated first frame, never a black canvas.
      const videoReady = new Promise((resolve, reject) => {
        recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
        recorder.onstop = () => {
          if (renderFailure) return reject(renderFailure);
          const blob = new Blob(chunks, { type: mimeType });
          if (blob.size) resolve(blob);
          else reject(new Error('Le navigateur a produit un fichier vidéo vide. Relancez le rendu.'));
        };
        recorder.onerror = () => reject(new Error('Le navigateur a interrompu le rendu vidéo.'));
      });
      visibilityHandler = () => {
        if (recorder.state === 'inactive') return;
        void audioContext.resume();
        const activeMedia = activeClipIndex >= 0 ? loadedVisuals[activeClipIndex]?.media : null;
        if (activeMedia?.paused) void activeMedia.play().catch(() => {});
      };
      document.addEventListener('visibilitychange', visibilityHandler);
      recorder.start();
      const started = audioContext.currentTime;
      if (musicSource && musicGain) {
        const targetGain = renderMusicVolume;
        const narrationEnd = started + renderAudioBuffer.duration;
        const fadeDuration = Math.min(2.5, Math.max(1.1, renderAudioBuffer.duration * 0.08));
        const fadeStart = Math.min(narrationEnd, Math.max(started + 0.25, narrationEnd - fadeDuration));
        const fadeInEnd = Math.min(started + 0.65, fadeStart);
        musicGain.gain.setValueAtTime(0.0001, started);
        if (fadeInEnd > started) musicGain.gain.linearRampToValueAtTime(targetGain, fadeInEnd);
        if (narrationEnd > fadeStart) {
          musicGain.gain.setValueAtTime(targetGain, fadeStart);
          musicGain.gain.linearRampToValueAtTime(0.0001, narrationEnd);
        } else musicGain.gain.setValueAtTime(0.0001, narrationEnd);
        musicSource.start(started);
      }
      audioSource.start(started);
      draw(0); // Start the first muted clip on the same audio-clock origin.
      audioSource.onended = () => {
        draw(renderAudioBuffer.duration);
        if (musicSource && musicGain) {
          try { musicSource.stop(audioContext.currentTime + 0.04); } catch {}
          stopTimer = window.setTimeout(() => { if (recorder.state !== 'inactive') recorder.stop(); }, 350);
        } else if (recorder.state !== 'inactive') recorder.stop();
      };
      const animate = () => {
        // The audio clock drives every cut. A timer keeps the canvas advancing
        // when requestAnimationFrame is throttled or a video loses a play event.
        draw(Math.max(0, audioContext.currentTime - started));
        if (recorder.state === 'inactive' && animationTimer) {
          window.clearInterval(animationTimer);
          animationTimer = null;
        }
      };
      animationTimer = window.setInterval(animate, 1000 / 30);
      animate();
      const renderWatchdog = new Promise((_, reject) => {
        watchdogTimer = window.setTimeout(() => reject(new Error('Le rendu vidéo a dépassé le délai de sécurité. Vérifiez que la voix se termine correctement puis réessayez.')), (renderAudioBuffer.duration + 15) * 1000);
      });
      const blob = await Promise.race([videoReady, renderWatchdog]);
      if (watchdogTimer) { window.clearTimeout(watchdogTimer); watchdogTimer = null; }
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      setVideoUrl(URL.createObjectURL(blob));
      const renderedTitle = String(analysis.suggestedTitle || '').trim() || fallbackVideoTitle(anime.title);
      setVideoTitle(renderedTitle);
      const archiveId = activeGenerationId.current;
      if (archiveId) {
        try {
          await saveVideoArchive(archiveId, blob);
          setGenerationHistory((current) => current.map((entry) => entry.id === archiveId ? { ...entry, hasVideo: true, renderedAt: new Date().toISOString(), videoTitle: renderedTitle, videoSize: blob.size } : entry));
          setHistoryVideoUrls((current) => ({ ...current, [archiveId]: URL.createObjectURL(blob) }));
        } catch (archiveError) {
          console.warn('[video archive]', archiveError);
          notify('Vidéo prête, mais sa conservation dans l’historique a échoué (stockage local indisponible). Téléchargez-la pour la garder.');
        }
      }
      setThumbnailImages([]);
      setRenderedMusicVolume(renderMusicVolume);
      const animeKey = animeIdentity(anime.title);
      setWizardStep('done');
      setStage('montage');
      const renderWarnings = [];
      if (failedClipIndexes.size) renderWarnings.push(`${failedClipIndexes.size} rush(s) figé(s) ou illisible(s) ont été ignorés.`);
      if (videoPlaylist.clips.length && slowestPlaybackRate < 0.25) renderWarnings.push(`La vitesse a été réajustée jusqu’à ${slowestPlaybackRate.toFixed(2)}× pour couvrir la fin sans boucler les clips.`);
      const readyMessage = renderMusicVolume === 0
        ? 'Vidéo prête · voix off seule, sans musique de fond.'
        : musicUnavailable
        ? 'Vidéo prête ; la piste musicale n’a pas pu être chargée, la voix est conservée.'
        : 'Vidéo prête · voix, visuels et ambiance sonore mixés.';
      notify([readyMessage, ...renderWarnings].join(' '));
    } catch (error) {
      console.error('[video]', error);
      notify(`Rendu impossible : ${error.message || 'vérifiez les images et réessayez.'}`);
    } finally {
      if (animationFrame) cancelAnimationFrame(animationFrame);
      if (animationTimer) window.clearInterval(animationTimer);
      if (stopTimer) window.clearTimeout(stopTimer);
      if (watchdogTimer) window.clearTimeout(watchdogTimer);
      if (visibilityHandler) document.removeEventListener('visibilitychange', visibilityHandler);
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      for (const visual of loadedVisuals) if (visual?.kind === 'video') visual.media.pause();
      stream?.getTracks().forEach((track) => track.stop());
      if (audioSource) { audioSource.onended = null; try { audioSource.stop(); } catch {} }
      if (musicSource) { musicSource.onended = null; try { musicSource.stop(); } catch {} }
      if (audioContext) await audioContext.close();
      setRenderingVideo(false);
    }
  }

  function exportProject() {
    const payload = { project: 'ForumForge', contentMode, contentIdentity: isGeneralMode ? 'Enseignement général · anime variés en illustration' : anime.title, query, createdAt: new Date().toISOString(), requestedDurationSeconds: targetDurationSeconds, suggestedTitle: analysis.suggestedTitle || fallbackVideoTitle(anime.title), sources: selectedSources, analysis, script, scenes, voice: { mode: providers.voice ? 'provider-ready' : 'browser-preview', durationEstimateSeconds: Math.round(wordCount / (DEFAULT_NARRATION_WPM / 60)), profile: requiredVoiceProfile }, musicVolume: renderMusicVolume, providers };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'forumforge-production-pack.json';
    anchor.click();
    URL.revokeObjectURL(url);
    notify('Dossier JSON exporté · prêt pour une étape de rendu vidéo');
  }

  const videosReady = voiceReady && scenes.length > 0 && scenes.every((scene) => Boolean(scene.videoUrl));
  const wizardSteps = [
    { id: 'script', label: 'Script', done: scriptValidated },
    ...(scriptValidated ? [{ id: 'voice', label: 'Voix off', done: voiceValidated }] : []),
    ...(voiceValidated ? [{ id: 'visuals', label: 'Visuels', done: imagesValidated }] : []),
    ...(imagesValidated ? [{ id: 'done', label: 'Vidéo', done: Boolean(videoUrl) }] : []),
  ];

  function goToStep(id) {
    setWizardStep(id);
    requestAnimationFrame(() => document.getElementById(`production-step-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  function jumpToStep(id) {
    const allowed = id === 'script' || (id === 'voice' && scriptValidated) || (id === 'visuals' && voiceValidated) || (id === 'done' && imagesValidated);
    if (!allowed) return;
    goToStep(id);
  }

  function validateScript() {
    if (!scriptReady || !cleanNarration(script).trim()) return notify('Générez et relisez le script avant de continuer.');
    setScriptValidated(true);
    goToStep('voice');
  }

  function validateVoice() {
    if (!voiceReady) return notify('Générez la voix off avant de continuer.');
    setVoiceValidated(true);
    setImagesValidated(false);
    goToStep('visuals');
  }

  function validateImages() {
    if (!videosReady || clipSearchBusy) return notify('Ajoutez un clip vidéo valide à chaque plan avant de continuer.');
    setImagesValidated(true);
    goToStep('done');
  }

  async function copyVideoTitle() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Presse-papiers indisponible');
      await navigator.clipboard.writeText(videoTitle);
      notify('Titre copié.');
    } catch {
      notify('Copie impossible dans ce navigateur.');
    }
  }

  async function restoreGeneration(entry) {
    const snapshot = readProjectSnapshot(entry);
    const refreshPhilosophyMedia = requiresPhilosophyMediaRefresh(snapshot);
    const restoreEpoch = imageEpoch.current + 1;
    imageEpoch.current = restoreEpoch;
    imageLocks.current.clear();
    imageVersions.current.clear();
    setImageSearchBusy(false);
    setReplacingSceneIds(new Set());
    let voiceBlob = null;
    let videoBlob = null;
    [voiceBlob, videoBlob] = await Promise.all([
      !refreshPhilosophyMedia && snapshot.voiceArchiveSaved ? loadVoiceArchive(entry.id).catch(() => null) : Promise.resolve(null),
      !refreshPhilosophyMedia && entry.hasVideo ? loadVideoArchive(entry.id).catch(() => null) : Promise.resolve(null),
    ]);
    if (restoreEpoch !== imageEpoch.current) return;
    activeGenerationId.current = entry.id;
    animeManuallySelected.current = true;
    const animeTitle = snapshot.anime?.title || entry.anime || '';
    setAnime({ ...EMPTY_ANIME, ...snapshot.anime, title: animeTitle });
    setQuery(snapshot.query || `${animeTitle} — archive`);
    setSources(snapshot.sources);
    setContentMode(snapshot.contentMode === 'general' ? 'general' : 'series');
    setEditorialTheme(findPersonalGrowthTheme(snapshot.editorialTheme)?.id || '');
    setArticleImages(snapshot.articleImages || []);
    setArticleContext(snapshot.articleContext || '');
    setSelectedIds(new Set(snapshot.selectedIds));
    setAnalysis(snapshot.analysis);
    setScript(snapshot.script);
    setScriptReady(snapshot.scriptReady);
    setScriptValidated(snapshot.scriptValidated);
    setVoiceValidated(!refreshPhilosophyMedia && snapshot.voiceValidated);
    setGeneratedVoiceProfile(refreshPhilosophyMedia ? '' : snapshot.voiceProfile || 'standard');
    setVoiceProvider(VOICE_PROVIDER_OPTIONS.some((option) => option.id === snapshot.voiceProvider) ? snapshot.voiceProvider : 'google-translate-free');
    releaseSceneVideoUrls();
    const scenesToRestore = snapshot.scenes.length ? snapshot.scenes : SCENES.map(resetSceneImage);
    const restoredScenes = preserveSceneImages(scenesToRestore.map((scene) => {
      const safe = restoreSceneImage(safeSceneVideo(scene), animeTitle);
      return refreshPhilosophyMedia ? { ...clearSceneVideo(safe), youtubeSuggestions: [], youtubeSearchStatus: '' } : safe;
    }), animeTitle, { requireTagMatch: true });
    setScenes(restoredScenes);
    setImagesValidated(Boolean(snapshot.imagesValidated && restoredScenes.length && restoredScenes.every((scene) => Boolean(scene.videoUrl))));
    setImageSearchDone(snapshot.imageSearchDone);
    setTargetDurationSeconds(VIDEO_DURATION_OPTIONS.includes(Number(snapshot.targetDurationSeconds)) ? Number(snapshot.targetDurationSeconds) : 60);
    setStage(snapshot.stage);
    setVoiceReady(Boolean(!refreshPhilosophyMedia && snapshot.voiceReady && voiceBlob?.size));
    setVoiceArchiveSaved(Boolean(voiceBlob?.size));
    setVoiceTimeline(snapshot.voiceTimeline);
    setVoicedScript(snapshot.voicedScript);
    if (voiceAudioUrl) URL.revokeObjectURL(voiceAudioUrl);
    setVoiceAudioUrl(voiceBlob?.size ? URL.createObjectURL(voiceBlob) : '');
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const restoredVideoUrl = videoBlob?.size ? URL.createObjectURL(videoBlob) : '';
    setVideoUrl(restoredVideoUrl);
    const restoredTitle = snapshot.videoTitle || entry.videoTitle || entry.suggestedTitle || fallbackVideoTitle(animeTitle);
    setVideoTitle(restoredTitle);
    setThumbnailImages([]);
    setRenderedMusicVolume(snapshot.renderedMusicVolume);
    setMusicVolume(snapshot.musicVolume);
    setSourceSearchStarted(true);
    const restoredStep = refreshPhilosophyMedia ? (snapshot.scriptValidated ? 'voice' : 'script') : snapshot.wizardStep || 'script';
    setWizardStep(restoredStep);
    setView('studio');
    requestAnimationFrame(() => document.getElementById(`production-step-${restoredStep}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    if (refreshPhilosophyMedia) notify('Ancien projet philosophie restauré. Régénérez la voix grave et les plans liés au texte ; les anciennes pistes restent dans l’archive mais ne sont pas réutilisées.');
    else if (!snapshot.version) notify('Ancien projet restauré · les étapes non archivées peuvent être reprises depuis la fiche.');
    else if (snapshot.voiceReady && !voiceBlob?.size) notify('Fiche restaurée. La piste audio n’est plus disponible localement; vous pouvez régénérer la voix.');
    else if (snapshot.scenes.some((scene) => scene.videoFilename || scene.videoUrl)) notify('Projet restauré. Les clips sources ne sont pas archivés : réimportez-les pour retrouver le montage animé.');
    else if (entry.hasVideo && !videoBlob?.size) notify('Fiche restaurée. Le rendu vidéo n’est plus disponible dans l’archive locale.');
    else notify('Projet restauré avec ses étapes, ses scènes et ses médias archivés.');
  }

  async function refreshArticleList({ silent = false, background = false } = {}) {
    const animeTitle = anime.title.trim();
    const requestEpoch = sourceSearchEpoch.current;
    if (!animeTitle || sourceRefreshLock.current === requestEpoch) return;
    sourceRefreshLock.current = requestEpoch;
    if (background) setSourceRefreshing(true);
    else setBusy(true);
    try {
      const response = await fetch('/api/search', {
        method: 'POST', signal: AbortSignal.timeout(45_000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query || `${animeTitle} anime article`, anime: animeTitle }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Recherche d’articles impossible.');
      if (requestEpoch !== sourceSearchEpoch.current) return;
      const fresh = sortArticleResults(selectAnimeSources(Array.isArray(data.sources) ? data.sources : [], animeTitle)).slice(0, ARTICLE_RESULT_LIMIT);
      const combined = background ? sortArticleResults([...fresh, ...sources]) : fresh;
      const seenUrls = new Set();
      const unique = combined.filter((source) => {
        let key = source.url || source.id;
        try { const url = new URL(source.url); url.hash = ''; url.search = ''; key = url.href.toLocaleLowerCase(); } catch {}
        if (seenUrls.has(key)) return false;
        seenUrls.add(key);
        return true;
      }).slice(0, ARTICLE_RESULT_LIMIT);
      if (unique.length || !background) {
        setSources(unique);
        setSelectedIds(new Set(unique.map((source) => source.id)));
      }
      if (!background) setSourcePage(1);
      const updatedAt = data.updatedAt || new Date().toISOString();
      setSourceUpdatedAt(updatedAt);
      setSourceStatus(data.warning ? `${unique.length} proposition${unique.length > 1 ? 's' : ''} · ${data.warning}` : `${unique.length} proposition${unique.length > 1 ? 's' : ''} · actualisé le ${new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(updatedAt))}`);
      if (!silent) notify(unique.length ? `Recherche terminée · ${unique.length} article${unique.length > 1 ? 's' : ''} affiché${unique.length > 1 ? 's' : ''} · les discussions correspondantes sont prêtes.` : 'Aucun article pertinent trouvé pour cet anime. Vous pouvez relancer la recherche.');
    } catch (error) {
      if (requestEpoch === sourceSearchEpoch.current) {
        setSourceStatus(background && sources.length ? 'Actualisation impossible · les derniers résultats restent affichés.' : 'Recherche indisponible · réessayez dans quelques instants.');
        if (!silent) notify(error.message || 'Recherche Tavily indisponible · réessayez dans quelques instants.');
      }
    } finally {
      if (sourceRefreshLock.current === requestEpoch) {
        sourceRefreshLock.current = null;
        if (background) setSourceRefreshing(false);
        else setBusy(false);
      }
    }
  }

  async function searchArticles() {
    if (!anime.title.trim()) return notify('Tapez d’abord le nom de l’anime, par exemple « One Piece ».');
    sourceSearchEpoch.current += 1;
    sourceRefreshLock.current = null;
    setSourceRefreshing(false);
    setScriptReady(false);
    setScriptValidated(false);
    setVoiceValidated(false);
    setImagesValidated(false);
    setVoiceReady(false);
    setVoiceArchiveSaved(false);
    setVoiceTimeline([]);
    setVoicedScript('');
    setVoiceAudioUrl('');
    setVideoUrl('');
    setVideoTitle('');
    setThumbnailImages([]);
    setImageSearchDone(false);
    setSources([]);
    setSelectedIds(new Set());
    setSourcePage(1);
    setSourceStatus('Recherche de nouveaux articles…');
    setSourceSearchStarted(true);
    await refreshArticleList();
  }

  async function makeScript(source) {
    const epoch = imageEpoch.current;
    if (!anime.title.trim()) return notify('Tapez d’abord le nom de l’anime, par exemple « One Piece ».');
    if (!source) return notify('Choisissez un article pour générer le script.');
    setEditorialTheme('');
    setBusy(true);
    try {
      const analysisResponse = await fetch('/api/analyze', { method: 'POST', signal: AbortSignal.timeout(200_000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sources: [source], anime: anime.title, durationSeconds: targetDurationSeconds }) });
      if (!analysisResponse.ok) {
        const failure = await analysisResponse.json().catch(() => ({}));
        throw new Error(failure.detail ? `${failure.error || 'Analyse de l’article impossible'} (${failure.detail})` : (failure.error || 'Analyse de l’article impossible'));
      }
      const result = await analysisResponse.json();
      if (epoch !== imageEpoch.current) return;
      setSelectedIds(new Set([source.id]));
      setAnalysis(result.analysis || DEMO_ANALYSIS);
      const generatedScript = cleanNarration(result.analysis?.script || DEMO_ANALYSIS.script);
      editScript(generatedScript);
      const generatedAnime = !animeManuallySelected.current && result.analysis?.anime ? result.analysis.anime : anime.title;
      if (generatedAnime !== anime.title) changeAnime(generatedAnime, false);
      setArticleImages([]);
      setArticleContext(`${source.title || ''}\n${source.excerpt || ''}`.trim());
      setScriptReady(true);
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: new Date().toISOString(),
        anime: generatedAnime,
        contentMode: 'series',
        editorialTheme: '',
        query,
        sourceTitle: source.title,
        sourceUrl: source.url,
        angle: result.analysis?.angle || '',
        script: generatedScript,
        suggestedTitle: result.analysis?.suggestedTitle || fallbackVideoTitle(generatedAnime),
        durationSeconds: targetDurationSeconds,
      };
      activeGenerationId.current = entry.id;
      setGenerationHistory((current) => [entry, ...current].slice(0, 15));
    } catch (error) {
      if (epoch === imageEpoch.current) {
        setScriptReady(false);
        notify(error.message || 'Génération du script impossible pour cet article.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function makeThematicScript(theme) {
    const selectedTheme = findPersonalGrowthTheme(theme?.id);
    const epoch = imageEpoch.current;
    if (!isGeneralMode && !anime.title.trim()) return notify('Choisissez d’abord un anime pour relier cette réflexion à son univers.');
    if (!selectedTheme) return notify('Ce sujet de développement personnel n’est pas reconnu.');
    setEditorialTheme(selectedTheme.id);
    setSelectedIds(new Set());
    setArticleImages([]);
    setArticleContext('');
    setBusy(true);
    notify('Génération d’une réflexion originale · constat, cause, principe, méthode, limites et défi final');
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST', signal: AbortSignal.timeout(200_000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sources: [], anime: isGeneralMode ? '' : anime.title.trim(), contentMode, editorialTheme: selectedTheme.id, durationSeconds: targetDurationSeconds }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error([result.error, result.detail].filter(Boolean).join(' — ') || `Erreur de génération (${response.status}).`);
      if (epoch !== imageEpoch.current) return;
      const generatedScript = cleanNarration(result.analysis?.script || '');
      if (!generatedScript) throw new Error('Le fournisseur IA n’a pas renvoyé de narration exploitable.');
      setSelectedIds(new Set());
      setAnalysis(result.analysis);
      editScript(generatedScript);
      setScriptReady(true);
      setSourceSearchStarted(true);
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: new Date().toISOString(),
        anime: isGeneralMode ? 'Anime mixte' : anime.title.trim(),
        contentMode,
        query: `${isGeneralMode ? 'Anime mixte' : anime.title.trim()} — ${selectedTheme.title}`,
        sourceTitle: '',
        sourceUrl: '',
        editorialTheme: selectedTheme.id,
        editorialThemeTitle: selectedTheme.title,
        angle: result.analysis?.angle || '',
        script: generatedScript,
        suggestedTitle: result.analysis?.suggestedTitle || fallbackVideoTitle(isGeneralMode ? 'anime' : anime.title),
        durationSeconds: targetDurationSeconds,
      };
      activeGenerationId.current = entry.id;
      setGenerationHistory((current) => [entry, ...current].slice(0, 15));
      notify('Réflexion générée · voix grave, sans musique et plans vérifiés phrase par phrase.');
    } catch (error) {
      if (epoch === imageEpoch.current) {
        setScriptReady(false);
        notify(error.message || 'Génération de la réflexion impossible.');
      }
    } finally {
      setBusy(false);
    }
  }
  if (view === 'logs') return <div className="wizard-shell">
    <header className="wizard-header"><div className="brand"><span className="brand-mark">FF/</span><strong>ForumForge</strong></div><div className="wizard-header-actions"><button type="button" className="back-link" onClick={() => setView('studio')}>← Retour au studio</button><button type="button" className="back-link" onClick={() => setView('history')}><Icon name="history" size={15}/> Historique</button></div></header>
    <main className="logs-page">
      <div className="logs-heading"><span className="kicker">DIAGNOSTIC LOCAL · {debugLogs.length} ÉVÉNEMENTS</span><h1>Logs de production</h1><p>Ces informations servent à identifier pourquoi une recherche d’images échoue. Les clés Tavily et Gemini ne sont jamais enregistrées. Lancez une recherche, puis téléchargez ce fichier et envoyez-le avec le message d’erreur.</p><div className="logs-actions"><button type="button" className="main-action" onClick={downloadDebugLogs} disabled={!debugLogs.length}>Télécharger les logs</button><button type="button" className="secondary-action" onClick={clearDebugLogs} disabled={!debugLogs.length}>Effacer</button></div></div>
      {!debugLogs.length ? <section className="logs-empty"><Icon name="settings" size={28}/><h2>Aucun événement pour le moment</h2><p>Retournez au studio, relancez la recherche d’images, puis revenez ici.</p></section> : <section className="logs-list" aria-label="Événements de diagnostic">{[...debugLogs].reverse().map((entry) => <article className={`log-entry log-${entry.level}`} key={entry.id}><div className="log-entry-top"><span className="log-level">{entry.level.toUpperCase()}</span><time dateTime={entry.at}>{new Date(entry.at).toLocaleString('fr-FR')}</time><b>{entry.event}</b></div><pre>{JSON.stringify(entry.details || {}, null, 2)}</pre></article>)}</section>}
    </main>
    {toast && <div className="toast">{toast}</div>}
  </div>;
  if (view === 'history') return <div className="wizard-shell">
    <header className="wizard-header"><div className="brand"><span className="brand-mark">FF/</span><strong>ForumForge</strong></div><button type="button" className="back-link" onClick={() => setView('studio')}>← Retour au studio</button></header>
    <main className="history-page">
      <div className="history-page-heading"><span className="kicker">ARCHIVE LOCALE · {generationHistory.length} / 15</span><h1>Historique des générations</h1><p>Sélectionnez un projet pour retrouver sa fiche de production, ses étapes validées, ses scènes et ses médias conservés sur cet appareil.</p></div>
      <div className="history-layout">
        <aside className="history-sidebar" aria-label="Projets archivés"><div className="history-sidebar-heading">PROJETS RÉCENTS</div>
          {!generationHistory.length && <p className="history-empty">Aucun projet archivé pour le moment. Les générations apparaîtront ici.</p>}
          {generationHistory.map((entry) => {
            const snapshot = readProjectSnapshot(entry);
            const date = entry.createdAt ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.createdAt)) : 'Date inconnue';
            const progress = [snapshot.scriptReady, snapshot.voiceValidated, snapshot.imagesValidated, Boolean(entry.hasVideo)].filter(Boolean).length;
            return <button type="button" className="history-project" key={entry.id} onClick={() => void restoreGeneration(entry)}>
              <span className="history-project-date">{date}</span><strong>{entry.contentMode === 'general' ? 'Anime variés' : entry.anime || 'Anime'} · {entry.editorialThemeTitle || entry.sourceTitle || 'Projet vidéo'}</strong>
              {entry.editorialTheme && <span className="history-project-theme">PHILOSOPHIE · DÉVELOPPEMENT PERSONNEL</span>}
              <span className="history-project-meta">{progress}/4 étapes · {entry.hasVideo ? 'vidéo complète' : entry.renderJob ? `rendu ${entry.renderJob.status === 'failed' ? 'échoué' : 'en cours'}` : 'rendu incomplet'}</span>
              <span className="history-project-open">Ouvrir la fiche complète <Icon name="arrow" size={14}/></span>
            </button>;
          })}
        </aside>
        <section className="history-welcome"><span className="history-welcome-mark">FF/</span><h2>Vos projets, étape par étape.</h2><p>Chaque projet s’ouvre dans l’atelier avec son script, ses sources, son storyboard, ses validations et, lorsqu’ils sont encore présents sur cet appareil, la voix off et le rendu vidéo.</p><div className="history-step-chips"><span>01 · Script</span><span>02 · Voix</span><span>03 · Clips vidéo</span><span>04 · Rendu final</span></div></section>
      </div>
    </main>
    {toast && <div className="toast">{toast}</div>}
  </div>;

  return <div className="wizard-shell">
    <header className="wizard-header"><div className="brand"><span className="brand-mark">FF/</span><strong>ForumForge</strong></div><div className="wizard-header-actions"><button type="button" className="back-link" onClick={() => setView('logs')}><Icon name="settings" size={15}/> Logs <span>{debugLogs.length}</span></button><button type="button" className="back-link" onClick={() => setView('history')}><Icon name="history" size={15}/> Historique <span>{generationHistory.length}</span></button><span className="wizard-format">ANIME VIDEO · 16:9</span></div></header>
    <main className="wizard-main">
      {projectReady && sourceSearchStarted && <div className="wizard-progress" aria-label="Étapes de production">{wizardSteps.map((step, index) => <button type="button" className={`wizard-progress-item ${wizardStep === step.id ? 'active' : ''} ${step.done ? 'done' : ''}`} disabled={busy || renderingVideo} onClick={() => jumpToStep(step.id)} key={step.id}><span>0{index + 1}</span><b>{step.label}</b></button>)}</div>}
      <section className={`wizard-anime ${!anime.coverUrl ? 'without-cover' : ''}`}>
        {anime.coverUrl && <img src={anime.coverUrl} alt={anime.title} onError={() => setAnime((current) => ({ ...current, coverUrl: '' }))} />}
        <div><span className="kicker">{isGeneralMode ? 'MODE GÉNÉRAL · SÉLECTION MULTI-ANIME' : 'ANIME TRAITÉ'}</span><h1>{isGeneralMode ? 'L’enseignement d’abord.' : anime.title || 'Choisissez un anime'}</h1><p>{isGeneralMode ? 'Choisissez une réflexion de philosophie ou de développement personnel. Le propos est autonome ; des extraits de plusieurs anime ne servent qu’à l’illustrer.' : anime.synopsis}</p>
          <div className="content-mode-picker" role="group" aria-label="Mode de création">
            <button type="button" className={`content-mode-card ${!isGeneralMode ? 'is-active' : ''}`} onClick={() => selectContentMode('series')} disabled={busy || renderingVideo} aria-pressed={!isGeneralMode}><b>Anime précis</b><small>Articles et réflexion liés à une seule série</small></button>
            <button type="button" className={`content-mode-card ${isGeneralMode ? 'is-active' : ''}`} onClick={() => selectContentMode('general')} disabled={busy || renderingVideo} aria-pressed={isGeneralMode}><b>Philosophie &amp; développement personnel</b><small>Sujet général · anime variés en illustration</small></button>
          </div>
          {!isGeneralMode && <>
          <label className="anime-title-field">Rechercher un anime dans les articles <span className="provider-status">{providers.tavily && providers.gemini ? 'TAVILY + GEMINI CONNECTÉS' : 'CONNEXIONS TAVILY + GEMINI…'}</span>
            <div className="anime-search-row"><input autoFocus aria-label="Rechercher un anime dans les articles" value={anime.title} onChange={(event) => changeAnime(event.target.value)} placeholder="Tapez un anime, ex. One Piece" disabled={busy || renderingVideo} /><button type="button" onClick={searchArticles} disabled={busy || renderingVideo}>{busy ? 'Recherche…' : 'Rechercher'} <Icon name="search" size={14}/></button></div>
          </label>
          <div className="anime-choices" aria-label="Suggestions d’anime"><span>{animeChoices.length ? 'Anime détectés et suggestions à rechercher' : 'Suggestions à rechercher'}</span><div>{[...new Set([...animeChoices, ...ANIME_SUGGESTIONS])].map((title) => <button type="button" key={title} onClick={() => chooseDetectedAnime(title)} disabled={busy || renderingVideo}>{title}</button>)}</div></div>
          </>}
        </div>
      </section>
      {selectedArticle && <section className="selected-article-card" aria-label="Article sélectionné">
        <div><span className="kicker">ARTICLE SOURCE</span><h2>{selectedArticle.title || 'Article sélectionné'}</h2><p>{selectedArticle.excerpt || articleContext || 'Article utilisé pour construire la narration de cette production.'}</p><small>{selectedArticle.domain || (() => { try { return new URL(selectedArticle.url).hostname; } catch { return ''; } })()} {selectedArticle.date ? `· ${selectedArticle.date}` : ''}</small></div>
        {selectedArticle.url && <a className="secondary-action" href={selectedArticle.url} target="_blank" rel="noreferrer">Consulter l’article original <Icon name="arrow" size={14}/></a>}
      </section>}
      {projectReady && <div className="production-sheet">
        <section id="production-step-script" className={`wizard-step ${wizardStep === 'script' ? 'step-current' : ''}`}>
          <span className="kicker">ÉTAPE 01 / SCRIPT</span><h2>Choisir un article ou un sujet de réflexion</h2>
          <p className="step-intro">{isGeneralMode ? 'Ici, aucune série ni aucun article ne dicte le propos : choisissez une question de développement personnel, puis construisez une leçon utile et nuancée. Les anime sont un choix d’illustration, pas l’argument.' : 'Le parcours article s’appuie sur une source sélectionnée. Pour une réflexion philosophique, choisissez plutôt un sujet ci-dessous : aucun article ni repérage exact de scène n’est nécessaire.'}</p>
          <div className="duration-picker"><label htmlFor="target-video-duration">Durée cible de la vidéo</label><select id="target-video-duration" value={targetDurationSeconds} disabled={busy} onChange={(event) => {
            const nextDuration = Number(event.target.value);
            setTargetDurationSeconds(nextDuration);
            if (scriptReady) {
              setScriptReady(false);
              editScript('');
              notify('Durée modifiée. Régénérez le script pour appliquer cette durée.');
            }
          }}>{VIDEO_DURATION_OPTIONS.map((seconds) => <option value={seconds} key={seconds}>{formatVideoDuration(seconds)}</option>)}</select><p>{scriptReady ? 'Changer la durée efface le script courant de l’éditeur afin de le régénérer à la nouvelle durée.' : `Choisissez-la avant de générer le script. La voix off devra couvrir au moins ${targetDurationSeconds - 10} secondes ; le texte sera complété et l’audio mesuré avant d’autoriser le rendu.`}</p></div>
          {!projectReady && <p className="step-note">Saisissez ou sélectionnez un anime ci-dessus, ou choisissez le mode général pour commencer.</p>}
          {!isGeneralMode && projectReady && !sources.length && !scriptReady && <div className="step-gate"><p>{busy ? 'Recherche des articles récents en cours…' : sourceStatus || `Aucun article n’est encore chargé pour ${anime.title}.`}</p><button type="button" className="secondary-action" onClick={searchArticles} disabled={busy || renderingVideo}>{busy ? 'Recherche en cours…' : 'Rechercher les articles'}</button></div>}
          {!isGeneralMode && projectReady && sources.length > 0 && !scriptReady && <div className="article-results" aria-label="Articles trouvés">
            <div className="article-results-toolbar"><div><span>PROPOSITIONS D’ARTICLES · PLUS RÉCENT AU PLUS ANCIEN</span><small>{sourceStatus || `${orderedSources.length} article${orderedSources.length > 1 ? 's' : ''}`} · jusqu’à 30 propositions</small></div><button type="button" className="article-refresh" onClick={() => void refreshArticleList({ background: true })} disabled={sourceRefreshing || busy}>{sourceRefreshing ? 'Actualisation…' : 'Actualiser'} <Icon name="refresh" size={14}/></button></div>
            {articlePage.items.map((source) => <article key={source.id}><a href={source.url} target="_blank" rel="noreferrer"><b>{source.title}</b><small>{source.domain} · {source.date || 'date inconnue'} · Anime : {source.anime || anime.title}</small></a><button type="button" onClick={() => makeScript(source)} disabled={busy}>Générer le script vidéo <Icon name="arrow" size={15}/></button></article>)}
            {articlePage.pageCount > 1 && <nav className="article-pagination" aria-label="Pages des propositions d’articles"><button type="button" onClick={() => setSourcePage((page) => Math.max(1, page - 1))} disabled={articlePage.page === 1}>Précédent</button>{Array.from({ length: articlePage.pageCount }, (_, index) => index + 1).map((page) => <button type="button" key={page} aria-current={page === articlePage.page ? 'page' : undefined} className={page === articlePage.page ? 'current' : ''} onClick={() => setSourcePage(page)}>{page}</button>)}<span>Page {articlePage.page} / {articlePage.pageCount}</span><button type="button" onClick={() => setSourcePage((page) => Math.min(articlePage.pageCount, page + 1))} disabled={articlePage.page === articlePage.pageCount}>Suivant</button></nav>}
          </div>}
          {!scriptReady && <>
            <div className="growth-themes-divider" role="separator" aria-label="Autre choix : philosophie et développement personnel"><span>OU · SANS ARTICLE</span></div>
            <section className="growth-themes" aria-labelledby="growth-themes-title">
              <div className="growth-themes-heading"><span className="growth-themes-eyebrow">{isGeneralMode ? 'MODE GÉNÉRAL · ENSEIGNEMENT AU CENTRE' : 'PARCOURS THÉMATIQUE · EXTRAITS ILLUSTRATIFS'}</span><h3 id="growth-themes-title">Philosophie &amp; développement personnel</h3><p>{isGeneralMode ? 'Des réflexions autonomes, écrites pour transmettre une idée utile et nuancée. Le montage pourra puiser dans plusieurs anime ; aucune série ne fixe les limites du propos.' : `Des réflexions inspirées par les grands thèmes de ${anime.title}. Les extraits accompagnent le propos sans dépendre d’une scène, citation ou d’un épisode précis.`}</p></div>
              <div className="growth-themes-grid">{PERSONAL_GROWTH_THEMES.map((theme, index) => <button type="button" key={theme.id} className={`growth-theme-card ${editorialTheme === theme.id ? 'is-selected' : ''}`} onClick={() => void makeThematicScript(theme)} disabled={busy || renderingVideo} aria-pressed={editorialTheme === theme.id}>
                <span className="growth-theme-number">RÉFLEXION 0{index + 1}</span><strong>{theme.title}</strong><span className="growth-theme-description">{theme.description}</span><span className="growth-theme-action">Générer cette réflexion <Icon name="arrow" size={14}/></span>
              </button>)}</div>
              <small className="growth-themes-note">{isGeneralMode ? 'La leçon doit rester complète sans connaître d’anime. Les extraits variés sont uniquement illustratifs ; aucune scène, citation ou épisode précis n’est inventé.' : 'Le script distingue les interprétations des faits canoniques et n’invente pas de références exactes.'}</small>
            </section>
          </>}
          {scriptReady && <><div className="script-meta"><span>{isGeneralMode ? 'ENSEIGNEMENT · ANIME VARIÉS EN ILLUSTRATION' : anime.title}</span><span>{wordCount} mots · environ {Math.round(wordCount / (DEFAULT_NARRATION_WPM / 60))} s / {targetDurationSeconds} s visées</span></div><textarea className="wizard-script" aria-label="Script vidéo" value={script} onChange={(event) => editScript(event.target.value)} disabled={busy || renderingVideo}/><button className="main-action" disabled={busy || renderingVideo} onClick={validateScript}>Valider le script et continuer <Icon name="arrow"/></button></>}
        </section>
        {scriptValidated && <section id="production-step-voice" className={`wizard-step ${wizardStep === 'voice' ? 'step-current' : ''}`}>
          <span className="kicker">ÉTAPE 02 / VOIX OFF</span><h2>Préparer et lisser la voix off</h2>
          <p className="step-intro">La durée audio réelle est mesurée. Si le débit vocal est rapide, le texte est complété et resynthétisé ; le rendu reste bloqué tant que la voix ne couvre pas au moins {targetDurationSeconds - 10} secondes. Les petits blancs sont raccourcis prudemment sans couper les mots.</p>
          {!scriptReady && <p className="step-note">Générez d’abord le script à l’étape 1.</p>}
          <div className="voice-card"><label className="voice-provider-picker" htmlFor="voice-provider"><span>Modèle vocal</span><select id="voice-provider" value={selectedVoiceProvider} disabled={busy || renderingVideo} onChange={(event) => { setVoiceProvider(event.target.value); setVoiceProviderManuallySelected(true); editScript(script); }} aria-label="Choisir le modèle vocal">{VOICE_PROVIDER_OPTIONS.map((option) => <option value={option.id} key={option.id}>{option.label}</option>)}</select></label><button className="voice-action" onClick={generateVoice} disabled={busy || !scriptReady}>{busy ? (voiceProgress || 'Génération…') : voiceReady ? 'Régénérer la voix off' : 'Générer la voix off'}</button>{voiceReady && <><button className="voice-control" onClick={toggleVoicePlayback}><Icon name={voicePlaying ? 'pause' : 'play'}/> {voicePlaying ? 'Pause' : voicePaused ? 'Reprendre' : 'Écouter'}</button><span>Anglais · {wordCount} mots</span></>}<audio ref={voiceAudioRef} src={voiceAudioUrl} onEnded={() => { setVoicePlaying(false); setVoicePaused(false); }} preload="auto" /></div>
          {philosophyMode && <p className="step-note">Voix masculine grave et posée, débit ferme et naturel. Automatique choisit Gemini puis Aura-2 et n’utilise pas Google sans votre choix. Google TTS est disponible explicitement, mais ne permet pas de choisir ni de garantir un timbre grave ou masculin. Le script reste original, sans imitation de la voix de référence.</p>}
          {voiceReady && <button className="main-action" onClick={validateVoice} disabled={busy}>Valider la voix et continuer <Icon name="arrow"/></button>}
        </section>}
        {voiceValidated && <section id="production-step-visuals" className={`wizard-step ${wizardStep === 'visuals' ? 'step-current' : ''}`}>
          <span className="kicker">ÉTAPE 03 / EXTRAITS VIDÉO</span><h2>Un clip muet par phrase</h2>
          <p className="step-intro">{philosophyMode ? 'Chaque passage proposé doit montrer une action, un objet ou une situation directement liés à la phrase prononcée. Une simple ambiance, un thème général ou une miniature ne suffisent pas. Sans preuve vidéo suffisante, le plan reste vide. Les imports manuels sont à vérifier par vos soins.' : 'ForumForge cherche des vidéos Creative Commons et repère les passages pertinents avec l’IA. Les résultats fondés seulement sur des miniatures ont des timecodes approximatifs, à contrôler.'} Téléchargez uniquement le passage voulu puis importez-le : aucun téléchargement YouTube n’est lancé sur GitHub.</p>
          <div className="image-search-bar video-only-status" role="status"><span>{scenes.filter((scene) => scene.videoUrl).length}/{scenes.length} clips vidéo prêts · aucun rendu image</span></div>
          <div className="youtube-auto-panel"><div><b>Repérage YouTube assisté par IA</b><small>{philosophyMode ? 'Recherche par phrase et analyse directe de la vidéo avec Gemini. Sans Gemini disponible ou sans lien visuel suffisamment fort, aucune proposition n’est retenue.' : 'Recherche de sources Creative Commons et analyse IA ; certains fournisseurs utilisent des images échantillonnées avec un minutage approximatif.'} Vous gardez le contrôle du téléchargement et des droits ; le rendu final utilise les clips importés.</small>{youtubeAutoProgress && <small role="status">{youtubeAutoProgress}</small>}</div><button type="button" className="main-action" onClick={() => void autoBuildMissingYoutubeClips()} disabled={busy || renderingVideo || clipSearchBusy}>{clipSearchBusy ? 'Recherche des passages…' : 'Repérer les passages YouTube'}</button></div>
          {!philosophyMode && <SakugabooruClipSearch key={`${contentMode}:${anime.title}`} anime={isGeneralMode ? '' : anime.title} mode={isGeneralMode ? 'mixed' : 'series'} scenes={scenes} onUseClip={useSakugabooruClip} onAutoSelectClips={autoSelectSakugabooruClips} onClearDuplicateClips={clearRepeatedSakugabooruClips} autoSearch={false} disabled={busy || renderingVideo} onBusyChange={setClipSearchBusy} />}
          <div className="visual-grid">{scenes.map((scene) => {
            const loading = false;
            return <article className="visual-card" key={scene.id} aria-busy={loading}><div className="visual-preview">{scene.videoUrl
              ? endedClipPreviews[scene.id] === scene.videoUrl
                ? <div className="visual-clip-ended"><span>Extrait terminé</span><button type="button" onClick={() => setEndedClipPreviews((current) => { const next = { ...current }; delete next[scene.id]; return next; })}>Rejouer l’aperçu</button></div>
                : <video key={scene.videoUrl} className="visual-clip-preview" src={scene.videoUrl} muted autoPlay playsInline onEnded={() => setEndedClipPreviews((current) => ({ ...current, [scene.id]: scene.videoUrl }))} aria-label={`Extrait muet du plan ${scene.id}`} />
              : <div className="visual-empty">{philosophyMode ? 'Repérez un passage directement lié à la phrase ou importez votre propre extrait.' : `Importez un clip vidéo ou choisissez-en un dans la recherche Sakugabooru pour le plan ${scene.id}.`}</div>}
              <span className="scene-number">{String(scene.id).padStart(2, '0')}</span>
              {scene.videoUrl && <div className="scene-text-overlay"><span>PHRASE NARRÉE</span><p>{scene.narration || scene.description}</p></div>}</div>
              <div className="scene-card-heading"><b>{scene.title}</b><button type="button" className={`scene-lock ${scene.videoLocked ? 'is-locked' : ''}`} aria-pressed={Boolean(scene.videoLocked)} aria-label={`${scene.videoLocked ? 'Déverrouiller' : 'Verrouiller'} le plan ${scene.id}`} title={scene.videoLocked ? 'Ce plan est protégé contre les actions globales. Cliquer pour déverrouiller.' : 'Protéger ce plan contre les actions globales.'} onClick={() => toggleSceneVideoLock(scene.id)}><Icon name={scene.videoLocked ? 'lock' : 'unlock'} size={14}/><span>{scene.videoLocked ? 'Verrouillé' : 'Verrouiller'}</span></button></div><small>{scene.videoUrl ? `${scene.videoSource === 'sakugabooru' ? `Clip Sakugabooru${scene.videoRightsConfirmed ? '' : ' · présélection automatique'} · droits non vérifiés` : scene.videoSource?.startsWith('youtube') ? `Clip YouTube extrait · ${scene.videoLicense === 'creativeCommon' ? 'Creative Commons' : 'source choisie'}` : 'Clip vidéo · importé'} · ${scene.videoFilename || ''}` : youtubeClipJobs[scene.id] ? `Recherche YouTube · ${youtubeClipJobs[scene.id]}` : 'Clip vidéo manquant'} · {Number(scene.seconds || 0).toFixed(2)} s {scene.videoLocked ? '· protégé des actions globales' : ''}</small>
              {scene.youtubeSuggestions?.length > 0 && <div className="youtube-suggestion-list" aria-label={`Passages YouTube repérés pour le plan ${scene.id}`}><strong>Passage{scene.youtubeSuggestions.length > 1 ? 's' : ''} repéré{scene.youtubeSuggestions.length > 1 ? 's' : ''} par l’IA</strong>{scene.youtubeSuggestions.map((suggestion, suggestionIndex) => <article className="youtube-suggestion-card" key={`${suggestion.videoId}-${suggestion.startSec}-${suggestionIndex}`}><img src={suggestion.thumbnail} alt="" /><div><b>{suggestion.title || 'Vidéo YouTube'}</b><small>{suggestion.channelTitle || 'Chaîne inconnue'} · score {Math.round(suggestion.score * 100)} % · {suggestion.timecodeFormatted}</small><small>{suggestion.verification === 'model-verified' ? 'Lien direct évalué par modèle sur la vidéo · à contrôler avant import' : 'Passage non vérifié · minutage à contrôler'}</small>{suggestion.description && <small>À l’image : {suggestion.description}</small>}{suggestion.reason && <small>Lien avec la phrase : {suggestion.reason}</small>}<div className="youtube-suggestion-actions"><a href={suggestion.youtubeUrl} target="_blank" rel="noreferrer">Ouvrir à ce moment</a><a href={suggestion.previewUrl} target="_blank" rel="noreferrer">Voir uniquement l’extrait</a><button type="button" onClick={() => void copyYoutubeSuggestion(suggestion)}>Copier les timecodes / la commande</button></div><code>{suggestion.command}</code></div></article>)}</div>}
              {scene.videoSource?.startsWith('youtube') && scene.videoSourceUrl && <a className="secondary-action youtube-source-link" href={scene.videoSourceUrl} target="_blank" rel="noreferrer">Voir la vidéo YouTube source · {Number(scene.videoStartSeconds || 0).toFixed(1)}–{Number(scene.videoEndSeconds || 0).toFixed(1)} s</a>}
              {scene.videoSource === 'sakugabooru' && scene.videoPageUrl && <a className="secondary-action" href={scene.videoPageUrl} target="_blank" rel="noreferrer">Voir la source Sakugabooru · droits non vérifiés</a>}
              <label className="upload-label">Importer un extrait vidéo (MP4, WebM, MOV, OGV · 100 Mo max)<input type="file" accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/ogg" disabled={busy || renderingVideo} onChange={(event) => uploadSceneVideo(scene.id, event)} /></label>
              {scene.videoUrl && <button type="button" className="remove-clip" onClick={() => removeSceneVideo(scene.id)} disabled={busy || renderingVideo}>Retirer le clip</button>}
              <label className="caption-label">Phrase de voix off<textarea value={scene.narration || ''} readOnly title="Modifiez le script puis régénérez la voix off pour changer cette phrase." /></label>
            </article>;
          })}</div>
          <button className="main-action" onClick={validateImages} disabled={!videosReady || renderingVideo || clipSearchBusy}>Valider les visuels et continuer <Icon name="arrow"/></button>
        </section>}
        {imagesValidated && <section id="production-step-done" className={`wizard-step ${wizardStep === 'done' ? 'step-current' : ''}`}>
          <span className="kicker">ÉTAPE 04 / RENDU FINAL</span><h2>{videoUrl ? 'Votre vidéo est prête' : philosophyMode ? 'Rendu · voix off seule' : 'Rendu et ambiance sonore'}</h2>
          <p className="step-intro">{isGeneralMode ? 'MODE GÉNÉRAL · le montage réunit des extraits variés à titre d’illustration ; le fil conducteur reste la qualité de l’enseignement, sans série unique.' : 'Le rendu reprend le clip attaché à chaque scène dans l’ordre du storyboard, sans remplacer une scène par une autre et sans recycler un extrait.'} La liste ci-dessous garde la correspondance entre chaque phrase et sa source vidéo.</p>
          <div className="render-source-list" aria-label="Correspondance entre la narration et les clips source">{scenes.map((scene) => <div className="render-source-row" key={scene.id}><b>{String(scene.id).padStart(2, '0')} · {scene.narration || scene.title}</b>{scene.videoSourceUrl && scene.videoSource?.startsWith('youtube') ? <a href={scene.videoSourceUrl} target="_blank" rel="noreferrer">YouTube{scene.videoLicense === 'creativeCommon' ? ' · Creative Commons' : ''} · {Number(scene.videoStartSeconds || 0).toFixed(1)}–{Number(scene.videoEndSeconds || 0).toFixed(1)} s</a> : <small>{scene.videoSource === 'sakugabooru' ? 'Sakugabooru · droits non vérifiés' : scene.videoUrl ? 'Clip importé' : 'Aucun clip associé'}</small>}</div>)}</div>
          {philosophyMode ? <p className="step-note">Sans musique de fond : seule la voix off est exportée. Les extraits restent muets ; aucune piste d’ambiance n’est chargée ni ajoutée au mixage.</p> : <>
          <p className="step-intro">La musique entre doucement puis fond avant la fin de la narration. Son niveau démarre à 8 % ; ajustez-le ici avant le rendu local. Le rendu GitHub Actions exporte uniquement la voix off.</p>
          <label className="music-control">Niveau de la musique de fond <span>{Math.round(renderMusicVolume * 100)} %</span><input type="range" min="0" max="20" step="1" value={Math.round(renderMusicVolume * 100)} onChange={(event) => setMusicVolume(Number(event.target.value) / 100)} aria-label="Volume de la musique de fond" /></label></>}
          {!videoUrl && <><button className="main-action" onClick={startAsyncRender} disabled={!voiceReady || renderingVideo || clipSearchBusy || !videosReady}>{renderingVideo ? `Rendu serveur${asyncRenderJob?.progress ? ` · ${asyncRenderJob.progress}%` : '…'}` : 'Rendre sur GitHub Actions'} <Icon name="play"/></button><button className="secondary-action" onClick={generateVideo} disabled={!voiceReady || renderingVideo || clipSearchBusy || !videosReady}>Rendu local dans cet onglet</button></>}
          {videoUrl ? <>{renderedMusicVolume !== null && Math.round(renderedMusicVolume * 100) !== Math.round(renderMusicVolume * 100) && <p className="step-note">Le volume a changé depuis ce rendu. Relancez le rendu ci-dessous pour l’appliquer.</p>}<video className="final-video" controls src={videoUrl}/><a className="main-action" href={videoUrl} download="forumforge-video.webm"><Icon name="download"/> Télécharger la vidéo</a>
          </> : <p className="step-note">La vidéo finale s’affichera ici après le rendu.</p>}
        </section>}
      </div>}
    </main>
    {toast && <div className="toast">{toast}</div>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
