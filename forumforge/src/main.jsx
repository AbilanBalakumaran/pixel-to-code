import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import './app-shell.css';
import './ui-tweaks.css';
import { animeIdentity, applySceneImageResults, discardSceneImage, nextSceneImage, resetSceneImage, restoreSceneImage, sceneImageCandidates, selectSceneImage, preserveSceneImages } from './scene-images.js';
import { saveVideoArchive, loadVideoArchive, saveVoiceArchive, loadVoiceArchive } from './video-archive.js';
import { createProjectSnapshot, readProjectSnapshot } from './project-snapshot.js';
import { restoreActiveProjectHistory, selectArchivedProjectHistory } from './project-history.js';
import { attachSceneVideo, attachSakugabooruClip, attachYoutubeClip, autoAttachSakugabooruClips, buildSequentialSceneVideoPlaylist, calculateSequentialVideoPlaybackRate, clearDuplicateSakugabooruClips, clearSceneVideo, configureOneShotSceneVideo, duplicateSakugabooruSceneIds, getSequentialPlaylistVisualIndex, hasSceneVisual, isSceneVideoTimeStalled, MAX_SCENE_VIDEO_SHOT_SECONDS, preloadSceneVideos, safeSceneVideo, serverRenderVideoUrl, shouldDrawSceneVideoFrame, shouldUseStoryboardSceneVideos, validateSceneVideoFile } from './scene-videos.js';
import { sakugabooruMediaProxyUrl, uniqueSakugabooruClipOptions } from './sakugabooru-clips.js';
import { clearSakugabooruSearchCache } from './sakugabooru-search-storage.js';
import SakugabooruClipSearch from './sakugabooru-clip-search.jsx';
import { selectAnimeSources } from '../lib/source-selection.js';
import { applyOpeningVariant, isOpeningVariantSelected } from '../lib/opening-variants.js';
import { containsGeminiRateLimit } from '../lib/gemini-rate-limit.js';
import { MAX_NARRATION_REQUEST_CHARACTERS, MAX_NARRATION_SEGMENT_SECONDS, narrationGroups, splitNarrationByCharacterLimit } from '../lib/narration.js';
import { synthesizeBoundedNarration } from '../lib/bounded-narration-audio.js';
import { spokenNarration as cleanNarration } from '../lib/narration-text.js';
import { countScriptWords, DEFAULT_NARRATION_WPM } from '../lib/script-duration.js';
import { assembleSentenceAudio, downmixAndResampleAudioBuffer, encodeMonoWav, estimateNarrationTimeline, prepareImportedVoiceAudio, shotAtTime } from './audio-timeline.js';
import { decodeImportedVoiceFile } from './voice-file-import.js';
import { buildNarrationScenes, avoidAdjacentDuplicates } from './narration-scenes.js';
import { imageMotionRect, motionForShot } from './image-motion.js';
import { fallbackVideoTitle } from './thumbnail.js';
import { drawYoutubeThumbnailCanvas, fetchSakugabooruPreviewImage, fetchYoutubeThumbnailHook, sakugabooruPreviewImageUrl, THUMBNAIL_COLOR_GRADE_VERSION, thumbnailColorGradeStorageKey } from './video-thumbnail.js';
import { drawSukiWatermark } from './suki-watermark.js';
import { rankSakugabooruThumbnailScenes } from './sakugabooru-thumbnail.js';
import { filenameForMime, shareOrDownloadFile } from './file-sharing.js';
import { sortArticleResults } from './article-results.js';
import { findPersonalGrowthTheme, PERSONAL_GROWTH_THEMES } from '../lib/personal-growth-themes.js';
import { effectiveMusicVolume, effectiveVoiceProvider, isPhilosophyProject, PHILOSOPHY_VOICE_PROFILE, requiresPhilosophyMediaRefresh } from '../lib/production-policy.js';
import { isKnownVoiceProvider, migrateDefaultVoiceProvider, normalizeVoiceProviderPreference, resolveVoiceProviderForProject } from '../lib/voice-preferences.js';
import { prepareBackgroundMusic } from './background-music.js';
import { createLocalRenderClock } from './local-render-visibility.js';
import { disableProjectPush, enableProjectPush, readPushSettings, updateProjectPushPreferences } from './push-notifications.js';
import { dispatchBackgroundJob, pollBackgroundJob, readBackgroundJobs, removeBackgroundJob, runBackgroundScriptWithQuotaFallback } from './background-jobs.js';
import { isRenderJobActive, isRenderJobStale } from './render-job-state.js';

const VIDEO_DURATION_OPTIONS = [20, 30, 45, 60, 90, 120, 180, 240, 300];
const VOICE_PROVIDER_OPTIONS = [
  { id: 'auto', label: 'Automatique (Gemini, Aura-2, Orpheus, ElevenLabs ; Google en secours)' },
  { id: 'imported-file', label: 'Voix importée · nouveau fichier par projet' },
  { id: 'google-translate-free', label: 'Google TTS (gratuit · timbre non réglable)' },
  { id: 'gemini', label: 'Gemini TTS · Puck (chaleureux, enjoué)' },
  { id: 'cloudflare-aura-2', label: 'Cloudflare Aura-2 · Orion (masculin, calme et accessible)' },
  { id: 'groq-orpheus-troy', label: 'Groq Orpheus · Troy (masculine)' },
];
const ARTICLE_RESULT_LIMIT = 60;
const GROWTH_THEME_SOURCE = { label: 'Dry Creek Wrangler School · YouTube', url: 'https://www.youtube.com/@DryCreekWranglerSchool/videos', publicationDate: null };
const formatTimeCode = (value) => {
  const totalSeconds = Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const padded = (part) => String(part).padStart(2, '0');
  return hours ? `${padded(hours)}:${padded(minutes)}:${padded(seconds)}` : `${padded(minutes)}:${padded(seconds)}`;
};
const formatVideoDuration = (seconds) => seconds < 60 ? `${seconds} secondes`
  : seconds % 60 === 0 ? `${seconds / 60} ${seconds === 60 ? 'minute' : 'minutes'}`
    : `${Math.floor(seconds / 60)} min ${seconds % 60}`;
const DEFAULT_ARTICLE_SOURCES = PERSONAL_GROWTH_THEMES.map((theme, index) => ({
  id: `default-${theme.id}`,
  type: 'Article',
  title: theme.title,
  domain: 'FormPage',
  date: 'Suggestion par défaut',
  excerpt: theme.description,
  url: 'https://forumforge.pages.dev/',
  publishedAt: `2026-01-${String(index + 1).padStart(2, '0')}`,
}));
const DEMO_SOURCES = DEFAULT_ARTICLE_SOURCES;

function isDefaultArticleSource(source) {
  return String(source?.id || '').startsWith('default-');
}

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
const CRM_STORAGE_KEY = 'forumforge-crm-v1';
const LOG_STORAGE_KEY = 'forumforge-debug-logs-v1';
const TASK_LOG_STORAGE_KEY = 'forumforge-task-logs-v1';
const ACTIVE_ACTION_STORAGE_KEY = 'forumforge-active-action-v1';
const SCRIPT_DURATION_STORAGE_KEY = 'forumforge-script-duration-minutes-v1';
const DEMO_ANIME = { title: 'Jujutsu Kaisen', japaneseTitle: '呪術廻戦', synopsis: 'A supernatural action anime where character choices and world rules fuel as many debates as battles.', source: 'Déduit de la requête et des discussions sélectionnées', confidence: 'ÉLEVÉE', coverUrl: 'https://cdn.myanimelist.net/images/anime/1171/109222l.jpg' };
const EMPTY_ANIME = { ...DEMO_ANIME, title: '', synopsis: '', source: '', confidence: '', coverUrl: '' };
const EMPTY_ANALYSIS = { angle: '', ideas: [], tensions: [], script: '', suggestedTitle: '', openingVariants: [] };
const THEME_ART = { ending: 'https://cdn.myanimelist.net/images/anime/1171/109222l.jpg', theory: 'https://cdn.myanimelist.net/images/anime/1286/99889l.jpg', character: 'https://cdn.myanimelist.net/images/anime/1244/138851l.jpg', powerscaling: 'https://cdn.myanimelist.net/images/anime/1079/138100l.jpg', adaptation: 'https://cdn.myanimelist.net/images/anime/1440/128879l.jpg', hidden: 'https://cdn.myanimelist.net/images/anime/1806/126216l.jpg' };
const NAV_ITEMS = [
  { view: 'studio', label: 'Accueil', icon: 'home' },
  { view: 'crm', label: 'Suggestions', icon: 'compass' },
  { view: 'history', label: 'Historique', icon: 'clock' },
  { view: 'settings', label: 'Paramètres', icon: 'gear' },
];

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
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9" /><path d="M9 20v-6h6v6" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" /></>,
    arrow: <><path d="M4 12h15" /><path d="m13 6 6 6-6 6" /></>,
    chevron: <path d="m8 10 4 4 4-4" />,
    link: <><path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1" /><path d="M14 11a5 5 0 0 0-7.1-.1l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1" /></>,
    play: <path d="m9 6 9 6-9 6V6Z" />,
    pause: <><path d="M8 6v12" /><path d="M16 6v12" /></>,
    stop: <rect x="6" y="6" width="12" height="12" rx="1" /> ,
    download: <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 20h16" /></>,
    compass: <><circle cx="12" cy="12" r="10" /><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" /></>,
    clock: <><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></>,
    list: <><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" /></>,
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
    database: <><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5" /><path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    gear: <><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
    refresh: <><path d="M20 7v5h-5" /><path d="M4 17v-5h5" /><path d="M6.1 7a7 7 0 0 1 11.6-1L20 9M4 15l2.3 3A7 7 0 0 0 17.9 17" /></>,
    lock: <><rect x="5" y="10" width="14" height="10" rx="1.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /><path d="M12 14v2" /></>,
    unlock: <><rect x="5" y="10" width="14" height="10" rx="1.5" /><path d="M8 10V7a4 4 0 0 1 7.2-2.4" /><path d="M12 14v2" /></>,
  };
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name] || paths.plus}</svg>;
}

function AppNavigation({ view, onNavigate }) {
  return <>
    <aside className="app-sidebar" aria-label="Navigation principale">
      <button type="button" className="app-brand" onClick={() => onNavigate('studio')} aria-label="FormPage, aller au studio">
        <img className="brand-icon autopod-brand-icon" src="/branding/autopod-icon.svg" alt="" aria-hidden="true" /><span className="app-brand-name">FormPage</span>
      </button>
      <span className="app-sidebar-label">ESPACE DE TRAVAIL</span>
      <nav className="app-sidebar-links">
        {NAV_ITEMS.map((item) => <button type="button" key={item.view} className={`app-nav-link ${view === item.view ? 'is-active' : ''}`} aria-current={view === item.view ? 'page' : undefined} onClick={() => onNavigate(item.view)} onDoubleClick={() => onNavigate(item.view)}>
          <Icon name={item.icon} size={18}/><span>{item.label}</span>{item.view === 'history' && <small>{item.view === view ? 'ACTIF' : ''}</small>}
        </button>)}
      </nav>
      <div className="app-sidebar-bottom"><span className="app-sidebar-status-dot"/><span>Vos projets restent sur cet appareil</span></div>
    </aside>
    <nav className="app-bottom-nav" aria-label="Navigation principale">
      {NAV_ITEMS.map((item) => <button type="button" key={item.view} className={`app-bottom-link ${view === item.view ? 'is-active' : ''}`} aria-current={view === item.view ? 'page' : undefined} onClick={() => onNavigate(item.view)} onDoubleClick={() => onNavigate(item.view)}>
        <Icon name={item.icon} size={20}/><span>{item.label}</span>
      </button>)}
    </nav>
  </>;
}

function SplashScreen({ visible }) {
  return <div className={`app-splash ${visible ? 'is-visible' : ''}`} aria-hidden={!visible}>
    <img className="app-splash-art" src="/branding/autopod-icon.svg" alt="Briquet FormPage" />
  </div>;
}

function CRMWorkspace({ contacts, onAddContact, onStageChange, onRemove }) {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState({ name: '', company: '', email: '', stage: 'Nouveau' });
  const filteredContacts = contacts.filter((contact) => `${contact.name} ${contact.company} ${contact.email}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const activeCount = contacts.filter((contact) => contact.stage !== 'Client').length;

  function submitContact(event) {
    event.preventDefault();
    if (!draft.name.trim()) return;
    onAddContact({ ...draft, name: draft.name.trim(), company: draft.company.trim(), email: draft.email.trim() });
    setDraft({ name: '', company: '', email: '', stage: 'Nouveau' });
    setShowForm(false);
  }

  return <main className="crm-page">
    <div className="crm-heading-row"><div className="crm-page-heading"><span className="kicker">CARNET D’ÉQUIPAGE · CRM</span><h1>Les bonnes rencontres font avancer les idées.</h1><p>Gardez vos contacts, partenaires et prochaines collaborations au même endroit.</p></div>
      <button type="button" className="main-action crm-add-button" onClick={() => setShowForm((open) => !open)}><Icon name="plus" size={17}/>{showForm ? 'Fermer le formulaire' : 'Ajouter un contact'}</button>
    </div>
    <section className="crm-stats" aria-label="Aperçu du CRM">
      <article className="crm-stat"><span>CONTACTS</span><strong>{contacts.length.toString().padStart(2, '0')}</strong><small>dans votre carnet</small></article>
      <article className="crm-stat"><span>À SUIVRE</span><strong>{activeCount.toString().padStart(2, '0')}</strong><small>nouveaux contacts et pistes</small></article>
      <article className="crm-stat"><span>CLIENTS</span><strong>{contacts.filter((contact) => contact.stage === 'Client').length.toString().padStart(2, '0')}</strong><small>collaborations confirmées</small></article>
    </section>
    {showForm && <form className="crm-form" onSubmit={submitContact}>
      <div className="crm-form-heading"><div><span className="kicker">NOUVELLE FICHE</span><h2>Ajouter à l’équipage</h2></div><span className="crm-form-note">Enregistré localement sur cet appareil</span></div>
      <div className="crm-form-fields"><label>Nom complet<input autoFocus required value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} placeholder="Ex. Nami" /></label><label>Organisation<input value={draft.company} onChange={(event) => setDraft((current) => ({ ...current, company: event.target.value }))} placeholder="Ex. Équipage du Chapeau de paille" /></label><label>Adresse e-mail<input type="email" value={draft.email} onChange={(event) => setDraft((current) => ({ ...current, email: event.target.value }))} placeholder="nom@exemple.fr" /></label><label>Étape<select value={draft.stage} onChange={(event) => setDraft((current) => ({ ...current, stage: event.target.value }))}><option>Nouveau</option><option>À relancer</option><option>Client</option></select></label></div>
      <div className="crm-form-actions"><button type="submit" className="main-action">Enregistrer le contact <Icon name="arrow" size={15}/></button><button type="button" className="secondary-action" onClick={() => setShowForm(false)}>Annuler</button></div>
    </form>}
    <section className="crm-contacts-section"><div className="crm-list-heading"><div><span className="kicker">VOTRE RÉSEAU</span><h2>Contacts</h2></div><label className="crm-search"><Icon name="search" size={16}/><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher un contact" aria-label="Rechercher un contact" /></label></div>
      {filteredContacts.length ? <div className="crm-contact-list">{filteredContacts.map((contact) => <article className="crm-contact-card" key={contact.id}><span className="crm-avatar">{contact.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span><div className="crm-contact-copy"><strong>{contact.name}</strong><span>{contact.company || 'Organisation non renseignée'}</span>{contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}</div><label className={`crm-stage crm-stage-${contact.stage === 'Client' ? 'client' : contact.stage === 'À relancer' ? 'followup' : 'new'}`}><span>{contact.stage}</span><select value={contact.stage} onChange={(event) => onStageChange(contact.id, event.target.value)} aria-label={`Étape CRM pour ${contact.name}`}><option>Nouveau</option><option>À relancer</option><option>Client</option></select></label><button type="button" className="crm-remove" onClick={() => onRemove(contact.id)} aria-label={`Supprimer ${contact.name}`} title="Supprimer ce contact">×</button></article>)}</div> : <div className="crm-empty"><span className="crm-empty-mark"><Icon name="users" size={22}/></span><h3>{contacts.length ? 'Aucun résultat pour cette recherche.' : 'Votre carnet commence ici.'}</h3><p>{contacts.length ? 'Essayez un autre nom, une organisation ou une adresse e-mail.' : 'Ajoutez votre premier contact pour suivre simplement les personnes et partenaires qui accompagnent vos projets.'}</p>{!contacts.length && <button type="button" className="secondary-action" onClick={() => setShowForm(true)}>Créer ma première fiche <Icon name="arrow" size={14}/></button>}</div>}
    </section>
    <p className="crm-privacy-note">Les fiches CRM sont stockées localement dans le navigateur et ne sont pas synchronisées avec un serveur.</p>
  </main>;
}

function ArticleSuggestions({ sources, sourceStatus, sourceRefreshing, sourceProviderMode, busy, onRefresh, onSelectPrompt }) {
  const tavilySources = sourceProviderMode === 'tavily' ? sources.filter((source) => !isDefaultArticleSource(source)) : [];
  return <main className="article-suggestions-page">
    <div className="article-suggestions-heading">
      <div><p>Dernières discussions anime/manga : ouvre un sujet, puis transforme ses idées en vidéo en un clic.</p></div>
      <button type="button" className="main-action" onClick={onRefresh} disabled={sourceRefreshing || busy}>{sourceRefreshing ? 'Actualisation…' : 'Actualiser les suggestions'} <Icon name="refresh" size={15}/></button>
    </div>
    <section className="article-suggestions-list" aria-label="Suggestions d’articles">
      <div className="article-suggestions-toolbar"><span>{sourceRefreshing && !tavilySources.length ? 'Chargement des propositions Tavily…' : sourceStatus || `${tavilySources.length} proposition${tavilySources.length > 1 ? 's' : ''} Tavily`}</span><small>Les articles sont triés du plus récent au plus ancien.</small></div>
      {!tavilySources.length && <p className="article-empty-state" role="status">{sourceRefreshing ? 'Recherche des propositions Tavily en cours…' : sourceStatus || 'Aucune proposition Tavily disponible. Les propositions fixes apparaissent juste en dessous.'}</p>}
      {tavilySources.map((source) => <article className="article-suggestion-card" key={source.id || source.url}>
        <div><h2>{source.title}</h2><span className="article-suggestion-meta">{source.domain || 'Article'} · {source.date || 'date inconnue'}</span><p>{source.excerpt || 'Ouvrez cet article pour construire une réflexion originale.'}</p></div>
        <button type="button" className="secondary-action" onClick={() => onSelectPrompt({ type: 'article', source })} disabled={busy}>Choisir ce prompt <Icon name="arrow" size={15}/></button>
      </article>)}
    </section>
    <section className="fixed-suggestions-block" aria-labelledby="fixed-suggestions-title">
      <div className="fixed-suggestions-grid">{PERSONAL_GROWTH_THEMES.map((theme) => <article className="fixed-suggestion-card" key={theme.id}>
        <span className="fixed-suggestion-label">PROPOSITION FIXE</span><h3>{theme.title}</h3><p>{theme.description}</p>
        <button type="button" className="secondary-action" onClick={() => onSelectPrompt({ type: 'theme', theme })} disabled={busy}>Choisir ce prompt <Icon name="arrow" size={15}/></button>
      </article>)}</div>
    </section>
  </main>;
}

function ThemeLibrary({ onSelect }) {
  return <div className="theme-shell">
    <header className="theme-topbar"><div className="brand"><img className="brand-icon autopod-brand-icon" src="/branding/autopod-icon.svg" alt="" aria-hidden="true" /><span>FormPage</span></div><span className="theme-version">ANIME DEBATE LAB · v0.1</span></header>
    <main className="theme-main">
      <div className="theme-kicker"><span className="red-line" /> THEME LIBRARY</div>
      <h1>Choose a theme.<br /><em>We make the film.</em></h1>
      <p className="theme-intro">Start with a question worth a video. FormPage reads discussions, builds the reasoning and prepares a landscape edit.</p>
      <div className="theme-toolbar"><span>6 ready-to-run angles</span><span className="theme-toolbar-note">1 theme → 1 script → 1 video</span></div>
      <section className="theme-grid" aria-label="Thèmes à aborder">{THEMES.map((theme) => <button key={theme.id} className={`theme-card theme-tone-${theme.tone}`} onClick={() => onSelect(theme)}><div className="theme-card-top"><span>{theme.index}</span><span>{theme.eyebrow}</span></div><div className="theme-graphic"><img src={THEME_ART[theme.id]} alt={theme.title} /><span>{theme.id === 'ending' ? 'VS' : theme.id === 'theory' ? '?' : theme.id === 'character' ? '01' : theme.id === 'powerscaling' ? '∞' : theme.id === 'adaptation' ? '↔' : '◌'}</span></div><div className="theme-card-bottom"><h2>{theme.title}</h2><p>{theme.description}</p><div className="theme-meta"><span>{theme.meta}</span><Icon name="arrow" size={15} /></div></div></button>)}</section>
      <footer className="theme-footer"><span><img className="brand-icon autopod-brand-icon-small" src="/branding/autopod-icon.svg" alt="" aria-hidden="true" /> Une idée de communauté, racontée proprement.</span><span>Les sources restent traçables · les opinions restent des opinions</span></footer>
    </main>
  </div>;
}

function YoutubePublishKit({ kit, videoTitle, onChooseTitle, onCopy, onRetry, thumbnailImages, thumbnailSources, thumbnailFrameIndex, onChooseFrame, thumbnailCandidates = [], onChoosePhaseImage, onSearchThumbnailImages, thumbnailSearchBusy = false, thumbnailSearchHasResults = false, thumbnailSearchMessage = '', thumbnailSearchError = '', onGenerateThumbnail, onDownloadFile, thumbnailUrl, thumbnailBusy, readOnly = false, hideThumbnail = false }) {
  const titles = kit.titles.length ? kit.titles : videoTitle ? [videoTitle] : [];
  const [copiedItem, setCopiedItem] = useState('');
  const copiedBadgeTimeout = useRef(null);
  useEffect(() => () => window.clearTimeout(copiedBadgeTimeout.current), []);
  async function copyAndShowBadge(itemKey, copyAction) {
    try {
      if (!(await copyAction())) return;
      setCopiedItem(itemKey);
      window.clearTimeout(copiedBadgeTimeout.current);
      copiedBadgeTimeout.current = window.setTimeout(() => setCopiedItem(''), 1800);
    } catch {}
  }
  return <section className="youtube-publish-kit" aria-label="Éléments de publication YouTube">
    <div className="youtube-publish-heading"><div><span className="kicker">APRÈS LE RENDU · YOUTUBE</span><h3>Votre kit de publication</h3><p>Titres, description SEO, tags et miniature prêts à copier ou télécharger.</p></div>{kit.status === 'loading' && <span className="publish-status">Préparation…</span>}</div>
    {kit.status === 'error' && <div className="publish-error" role="status"><span>{kit.error}</span>{!readOnly && <button type="button" onClick={onRetry}>Réessayer la fiche</button>}</div>}
    <div className="publish-block"><div className="publish-block-heading"><b>Plusieurs titres vidéo</b><small>Clique sur un titre pour le copier et l’utiliser sur la miniature.</small></div><div className="publish-title-list">{titles.map((title, index) => <button type="button" className={`publish-title-option ${title === videoTitle ? 'is-selected' : ''}`} key={`${title}-${index}`} onClick={() => void copyAndShowBadge(`title-${index}`, () => onChooseTitle(title))}><span><small>TITRE {String(index + 1).padStart(2, '0')}</small><strong>{title}</strong></span>{copiedItem === `title-${index}` && <span className="publish-copied-badge" role="status">Copié</span>}</button>)}</div></div>
    <div className="publish-block"><div className="publish-block-heading"><b>Description orientée SEO</b><small>Cliquez dans le champ pour copier la description.</small></div>{kit.description ? <div className="publish-description-copy-area"><textarea className="publish-description" aria-label="Description SEO à copier" readOnly value={kit.description} onClick={() => void copyAndShowBadge('description', () => onCopy(kit.description, 'Description'))} />{copiedItem === 'description' && <span className="publish-copied-badge" role="status">Copié</span>}</div> : <p className="publish-placeholder">La description apparaîtra ici après la génération de la fiche.</p>}</div>
    <div className="publish-block"><div className="publish-block-heading"><b>Tags YouTube <small>· {kit.tags.length} tags · {kit.tags.join(', ').length}/500 caractères</small></b><button type="button" className="publish-copy-button" onClick={() => void copyAndShowBadge('all-tags', () => onCopy(kit.tags.join(', '), 'Tags'))} disabled={!kit.tags.length}>{copiedItem === 'all-tags' ? 'Copié' : 'Tout copier'}</button></div>{kit.tags.length ? <div className="publish-tag-list">{kit.tags.map((tag, index) => <button type="button" className="publish-tag" key={`${tag}-${index}`} onClick={() => void copyAndShowBadge(`tag-${index}`, () => onCopy(tag, 'Tag'))} title="Cliquer pour copier ce tag">{tag}{copiedItem === `tag-${index}` && <span className="publish-copied-badge" role="status">Copié</span>}</button>)}</div> : <p className="publish-placeholder">Les tags apparaîtront ici après la génération de la fiche.</p>}</div>
    {!hideThumbnail && <div className={`publish-block publish-thumbnail-block ${readOnly ? 'history-thumbnail-stable' : ''}`}>
      {!readOnly && <div className="publish-block-heading"><b>Miniature YouTube · style cinématique</b><small>Choisissez une image de phase ou lancez une recherche globale Sakugabooru.</small></div>}
      {thumbnailUrl ? <img className="publish-thumbnail-preview" loading={readOnly ? 'lazy' : undefined} decoding="async" src={thumbnailUrl} alt={`Miniature YouTube : ${videoTitle}`} /> : !readOnly && thumbnailImages[thumbnailFrameIndex] ? <img className="publish-thumbnail-preview" decoding="async" src={thumbnailImages[thumbnailFrameIndex]} alt={`Image choisie pour la miniature YouTube : ${thumbnailSources?.[thumbnailFrameIndex]?.sceneTitle || videoTitle}`} /> : <div className="publish-thumbnail-placeholder">{readOnly ? 'Miniature non disponible dans cette archive.' : thumbnailBusy ? 'Création de la miniature…' : 'Choisissez une image parmi les propositions ci-dessous.'}</div>}
      {!readOnly && <div className="publish-thumbnail-search"><button type="button" className="publish-copy-button" onClick={onSearchThumbnailImages} disabled={thumbnailSearchBusy}>{thumbnailSearchBusy ? 'Vérification visuelle en cours…' : thumbnailSearchHasResults ? 'Rechercher à nouveau' : (thumbnailSearchMessage || thumbnailSearchError) ? 'Relancer la recherche' : 'Rechercher dans le catalogue Sakugabooru'}</button><small>{thumbnailSearchMessage || (thumbnailSearchError ? 'La recherche a échoué. Vous pouvez la relancer.' : 'Les aperçus sont vérifiés avant d’être proposés.')}</small>{thumbnailSearchError && <span className="publish-thumbnail-search-error" role="alert">{thumbnailSearchError}</span>}</div>}
      {!readOnly && <p className="publish-thumbnail-ranking-note">Seuls un visage en gros plan ou au moins deux personnages visiblement en interaction dans un plan éloigné sont proposés. Gemini vérifie les pixels avant l’affichage ; aucun décor n’est ajouté en remplacement.</p>}
      {!readOnly && (thumbnailCandidates.length ? <div className="publish-frame-choices" aria-label="Images des phases et du catalogue Sakugabooru pour la miniature">{thumbnailCandidates.map((candidate, index) => {
        const selected = thumbnailSources?.[0]?.sceneId === candidate.source.sceneId;
        return <button type="button" key={candidate.source.sceneId || index} className={selected ? 'is-selected' : ''} onClick={() => onChoosePhaseImage(candidate)} disabled={thumbnailBusy} aria-label={`${candidate.source.recommended ? 'Meilleure correspondance titre/personnage. ' : ''}${candidate.source.visualCue ? `${candidate.source.visualCue}. ` : ''}${candidate.source.globalSearchResult ? 'Recherche globale. ' : ''}Choisir l’image de ${candidate.source.sceneTitle}`} aria-pressed={selected}><img src={candidate.imageUrl} alt="" loading="lazy" decoding="async" /><span>{candidate.source.recommended && <small className="thumbnail-match-badge">Recommandée</small>}{candidate.source.visualCue && <small className="thumbnail-match-badge">{candidate.source.visualCue}</small>}{candidate.source.globalSearchResult && <small className="thumbnail-source-badge">Catalogue global</small>}{candidate.source.sceneTitle}</span></button>;
      })}</div> : <p className="publish-placeholder">Aucune vignette n’a encore été validée visuellement. Lancez ou relancez la recherche ; aucun décor ne sera affiché à la place.</p>)}
      {!readOnly && !thumbnailUrl && thumbnailImages.length > 0 && <button type="button" className="publish-thumbnail-confirm" onClick={onGenerateThumbnail} disabled={thumbnailBusy}>{thumbnailBusy ? 'Composition en cours…' : 'Créer la miniature PNG'}</button>}
      {!readOnly && thumbnailSources?.[0] && <div className="publish-thumbnail-source"><span>{thumbnailSources[0].sourceLabel || 'Sakugabooru'} · {thumbnailSources[0].tags?.slice(0, 6).join(', ') || 'tags non disponibles'}</span>{thumbnailSources[0].pageUrl && <a href={thumbnailSources[0].pageUrl} target="_blank" rel="noreferrer">Voir le clip Sakugabooru · droits à vérifier</a>}</div>}
      {!readOnly && <p className="publish-thumbnail-rights">Les images viennent des clips Sakugabooru des phases ou de la recherche globale. Sur iPhone, « Enregistrer la miniature PNG » ouvre le partage natif : choisissez « Enregistrer l’image ».</p>}
      {thumbnailUrl && <button type="button" className="publish-download-button secondary-action" onClick={() => void onDownloadFile(thumbnailUrl, 'forumforge-miniature-youtube.png')}>Enregistrer la miniature PNG</button>}
    </div>}
  </section>;
}

function HistoryRenderView({ entry, videoUrl, videoTitle, youtubeKit, thumbnailImages, thumbnailSources, thumbnailFrameIndex, thumbnailUrl, thumbnailBusy, onCopy, onBack, onNavigate, onDownloadFile, toast }) {
  const date = entry?.createdAt ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.createdAt)) : 'Date inconnue';
  const archivedRender = entry?.renderVersions?.find((version) => version.status === 'completed');
  const archivedMimeType = archivedRender?.mimeType || (archivedRender?.kind === 'local' ? 'video/webm' : 'video/mp4');
  return <div className="wizard-shell workspace-shell history-readonly-workspace">
    <AppNavigation view="history" onNavigate={onNavigate}/><SplashScreen visible={false}/>
    <header className="wizard-header"><div className="brand"><img className="brand-icon autopod-brand-icon" src="/branding/autopod-icon.svg" alt="" aria-hidden="true" /><strong>FormPage</strong></div><button type="button" className="back-link" onClick={() => onNavigate('studio')}>← Accueil</button></header>
    <main className="history-render-page">
      <button type="button" className="settings-submenu-back" onClick={onBack}>&lt; Retour</button>
      <div className="history-render-heading"><span className="kicker">RENDU ARCHIVÉ · {date}</span><h1>{entry?.editorialThemeTitle || entry?.sourceTitle || videoTitle || 'Projet vidéo'}</h1><p>{videoTitle || entry?.suggestedTitle || 'Rendu vidéo'} · fiche en lecture seule</p></div>
      {!videoUrl ? <section className="history-render-empty"><h2>Rendu vidéo indisponible</h2><p>Ce projet historique ne contient pas de fichier vidéo récupérable dans ce navigateur.</p></section> : <>
        <section className="history-render-video-block" aria-label="Vidéo archivée"><video className="final-video" controls playsInline src={videoUrl}/><button type="button" className="main-action" title="Sur iPhone, choisissez Enregistrer la vidéo dans le partage natif." onClick={() => void onDownloadFile(videoUrl, filenameForMime(`forumforge-${entry?.id || 'rendu'}.mp4`, archivedMimeType), archivedMimeType)}><Icon name="download"/> Enregistrer la vidéo</button></section>
        <YoutubePublishKit kit={youtubeKit} videoTitle={videoTitle} onChooseTitle={(title) => onCopy(title, 'Titre')} onCopy={onCopy} onRetry={() => {}} thumbnailImages={thumbnailImages} thumbnailFrameIndex={thumbnailFrameIndex} thumbnailSources={thumbnailSources} onChooseFrame={() => {}} thumbnailUrl={thumbnailUrl} thumbnailBusy={thumbnailBusy} onDownloadFile={onDownloadFile} readOnly />
      </>}
    </main>
    {toast && <div className="toast toast-error" role="alert">{toast}</div>}
  </div>;
}

function clipFromScene(scene) {
  if (scene?.videoSource !== 'sakugabooru' || !scene.videoClipId || !scene.videoSourceUrl) return null;
  return {
    id: String(scene.videoClipId),
    name: String(scene.videoFilename || `Sakugabooru-${scene.videoClipId}`),
    videoUrl: String(scene.videoSourceUrl),
    previewUrl: String(scene.videoPreviewUrl || ''),
    pageUrl: String(scene.videoPageUrl || ''),
    tags: Array.isArray(scene.videoTags) ? scene.videoTags : [],
    durationSeconds: Number(scene.videoSourceDurationSeconds) || 0,
  };
}

function App() {
  const [query, setQuery] = useState('');
  const [sources, setSources] = useState(DEMO_SOURCES);
  const [articleImages, setArticleImages] = useState([]);
  const [articleContext, setArticleContext] = useState('');
  const [sourceRefreshing, setSourceRefreshing] = useState(false);
  const [sourceUpdatedAt, setSourceUpdatedAt] = useState('');
  const [sourceStatus, setSourceStatus] = useState('');
  const [sourceSearchStarted, setSourceSearchStarted] = useState(false);
  const [suggestionsLoaded, setSuggestionsLoaded] = useState(false);
  const [sourceProviderMode, setSourceProviderMode] = useState('');
  const sourceRefreshLock = useRef(null);
  const sourceSearchEpoch = useRef(0);
  const [selectedIds, setSelectedIds] = useState(new Set(DEMO_SOURCES.map((source) => source.id)));
  const [activeFilters, setActiveFilters] = useState(new Set(['blogs']));
  const [analysis, setAnalysis] = useState(EMPTY_ANALYSIS);
  const [script, setScript] = useState('');
  const [pendingPrompt, setPendingPrompt] = useState(() => {
    try { const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null'); return saved?.pendingPrompt && typeof saved.pendingPrompt === 'object' ? saved.pendingPrompt : null; }
    catch { return null; }
  });
  const [promptDraft, setPromptDraft] = useState(() => {
    try { const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null'); return typeof saved?.promptDraft === 'string' ? saved.promptDraft : ''; }
    catch { return ''; }
  });
  const [promptDurationMinutes, setPromptDurationMinutes] = useState(() => {
    try {
      const saved = Number(window.localStorage.getItem(SCRIPT_DURATION_STORAGE_KEY));
      return Number.isFinite(saved) && saved >= 0.5 && saved <= 5 ? String(saved) : '3';
    } catch { return '3'; }
  });
  const [editorialTheme, setEditorialTheme] = useState('');
  const [contentMode, setContentMode] = useState('general');
  const [stage, setStage] = useState('collect');
  const [tab, setTab] = useState('sources');
  const [busy, setBusyState] = useState(false);
  const [busyAction, setBusyAction] = useState(null);
  const [interruptedAction, setInterruptedAction] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(ACTIVE_ACTION_STORAGE_KEY) || 'null');
      return saved?.id && saved?.status === 'running' ? { ...saved, status: 'unconfirmed' } : saved?.status === 'unconfirmed' ? saved : null;
    } catch { return null; }
  });
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [voicePaused, setVoicePaused] = useState(false);
  const [voicePosition, setVoicePosition] = useState(0);
  const [voiceDuration, setVoiceDuration] = useState(0);
  const [voiceReady, setVoiceReady] = useState(false);
  const [voiceArchiveSaved, setVoiceArchiveSaved] = useState(false);
  const [voiceAudioUrl, setVoiceAudioUrl] = useState('');
  const voiceAudioRef = useRef(null);
  const voiceImportInputRef = useRef(null);
  const voiceCache = useRef(new Map());
  const [voiceTimeline, setVoiceTimeline] = useState([]);
  const [voiceProgress, setVoiceProgress] = useState('');
  const [voicedScript, setVoicedScript] = useState('');
  const [imageSearchBusy, setImageSearchBusy] = useState(false);
  const [imageSearchProgress, setImageSearchProgress] = useState('');
  const [imageSearchDone, setImageSearchDone] = useState(false);
  const [clipSearchBusy, setClipSearchBusy] = useState(false);
  const [sakugabooruSuggestions, setSakugabooruSuggestions] = useState({});
  const [sakugabooruAlternates, setSakugabooruAlternates] = useState({});
  const [expandedSakugabooruScenes, setExpandedSakugabooruScenes] = useState({});
  const sakugabooruRefreshRef = useRef(null);
  const [thumbnailGenerationRequest, setThumbnailGenerationRequest] = useState(0);
  const thumbnailTitleCacheRef = useRef(new Map());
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
  const [activeClipPreviewSceneId, setActiveClipPreviewSceneId] = useState('');
  const [failedClipPreviewUrl, setFailedClipPreviewUrl] = useState('');
  const [youtubeSourceUrl, setYoutubeSourceUrl] = useState('');
  const [youtubeRightsConfirmed, setYoutubeRightsConfirmed] = useState(false);
  const [youtubeBusySceneId, setYoutubeBusySceneId] = useState(null);
  const sceneVideoObjectUrls = useRef(new Set());
  const [view, setView] = useState('studio');
  const [settingsSection, setSettingsSection] = useState('');
  const [searchCacheMessage, setSearchCacheMessage] = useState('');
  const [pushSettings, setPushSettings] = useState(readPushSettings);
  const [pushSettingsBusy, setPushSettingsBusy] = useState(false);
  const [pushSettingsMessage, setPushSettingsMessage] = useState('');
  const [historyProjectOpen, setHistoryProjectOpen] = useState(false);
  const [historyReadOnly, setHistoryReadOnly] = useState(false);
  const [crmContacts, setCrmContacts] = useState([]);
  const [crmLoaded, setCrmLoaded] = useState(false);
  const [showSplash, setShowSplash] = useState(() => {
    if (!window.matchMedia('(max-width: 860px)').matches) return false;
    try { return window.sessionStorage.getItem('forumforge-splash-seen') !== '1'; }
    catch { return false; }
  });
  const [section, setSection] = useState('subjects');
  const [anime, setAnime] = useState(EMPTY_ANIME);
  const [visuals, setVisuals] = useState([]);
  const [wizardStep, setWizardStep] = useState('script');
  const [scriptReady, setScriptReady] = useState(false);
  const [scriptValidated, setScriptValidated] = useState(false);
  const [voiceValidated, setVoiceValidated] = useState(false);
  const [imagesValidated, setImagesValidated] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [compatiblePreviewUrl, setCompatiblePreviewUrl] = useState('');
  const [videoMimeType, setVideoMimeType] = useState('');
  const [videoRenderKind, setVideoRenderKind] = useState('');
  const [videoRenderVersionId, setVideoRenderVersionId] = useState('');
  const [targetDurationSeconds, setTargetDurationSeconds] = useState(60);
  const [videoTitle, setVideoTitle] = useState('');
  const [thumbnailImages, setThumbnailImages] = useState([]);
  const [thumbnailSources, setThumbnailSources] = useState([]);
  const [thumbnailSearchClips, setThumbnailSearchClips] = useState([]);
  const [thumbnailSearchBusy, setThumbnailSearchBusy] = useState(false);
  const [thumbnailSearchMessage, setThumbnailSearchMessage] = useState('');
  const [thumbnailSearchError, setThumbnailSearchError] = useState('');
  const [thumbnailFrameIndex, setThumbnailFrameIndex] = useState(0);
  const [thumbnailFiles, setThumbnailFiles] = useState({ svgUrl: '', pngUrl: '' });
  const [thumbnailBusy, setThumbnailBusy] = useState(false);
  const [youtubeKit, setYoutubeKit] = useState({ status: 'idle', titles: [], description: '', tags: [], error: '' });
  const [publicationRetry, setPublicationRetry] = useState(0);
  const thumbnailRequestId = useRef(0);
  const thumbnailSearchRequestId = useRef(0);
  const thumbnailSearchAttemptedRef = useRef(false);
  const [renderingVideo, setRenderingVideo] = useState(false);
  const [renderingKind, setRenderingKind] = useState('');
  const [asyncRenderJob, setAsyncRenderJob] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('forumforge-async-render-job') || 'null');
      return saved?.id && saved?.token ? { ...saved, restoredOnOpen: true } : null;
    } catch { return null; }
  });
  const [compatibilityDownloading, setCompatibilityDownloading] = useState(false);
  const asyncRenderActive = Boolean(asyncRenderJob?.id && isRenderJobActive(asyncRenderJob));
  const compatibleMp4Ready = videoRenderKind === 'github'
    && asyncRenderJob?.status === 'completed'
    && asyncRenderJob.generationId === activeGenerationId.current
    && asyncRenderJob.versionId === videoRenderVersionId;
  const [providers, setProviders] = useState({ tavily: false, gemini: false, groq: false, openai: false, voice: false, elevenlabs: false });
  const [elevenLabsVoices, setElevenLabsVoices] = useState([]);
  const [elevenLabsVoicesLoading, setElevenLabsVoicesLoading] = useState(false);
  const [elevenLabsVoicesError, setElevenLabsVoicesError] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const [generationHistory, setGenerationHistory] = useState([]);
  const [imageUseHistory, setImageUseHistory] = useState({});
  const activeGenerationId = useRef('');
  const historyRestoreRequest = useRef(0);
  const [historyRestoreId, setHistoryRestoreId] = useState('');
  const previousPhilosophyMode = useRef(false);
  const [musicVolume, setMusicVolume] = useState(0.08);
  const [renderedMusicVolume, setRenderedMusicVolume] = useState(null);
  const [voiceProvider, setVoiceProvider] = useState('imported-file');
  const [defaultVoiceProvider, setDefaultVoiceProvider] = useState('imported-file');
  const [generatedVoiceProfile, setGeneratedVoiceProfile] = useState('');
  const [debugLogs, setDebugLogs] = useState([]);
  const [debugLogsCopied, setDebugLogsCopied] = useState(false);
  const [taskLogs, setTaskLogs] = useState([]);
  const [taskLogsCopied, setTaskLogsCopied] = useState(false);
  const [copiedTaskActivityId, setCopiedTaskActivityId] = useState('');
  const [historyVideoUrls, setHistoryVideoUrls] = useState({});
  const isGeneralMode = true;
  const archivedHistory = selectArchivedProjectHistory(generationHistory, activeGenerationId.current);
  const philosophyMode = isPhilosophyProject({ contentMode, editorialTheme });
  const requiredVoiceProfile = philosophyMode ? PHILOSOPHY_VOICE_PROFILE : 'standard';
  const selectedVoiceProvider = effectiveVoiceProvider({ contentMode, editorialTheme }, voiceProvider);
  const voiceProviderOptions = useMemo(() => [
    ...VOICE_PROVIDER_OPTIONS,
    ...elevenLabsVoices.map((voice) => ({
      id: `elevenlabs:${voice.voice_id}`,
      label: `ElevenLabs · ${voice.name} (profil chaleureux et conversationnel)`,
      elevenLabsGender: voice.gender,
    })),
  ], [elevenLabsVoices]);
  const defaultVoiceProviderLabel = defaultVoiceProvider === 'auto' ? 'Automatique'
    : defaultVoiceProvider === 'imported-file' ? 'Voix importée'
    : defaultVoiceProvider === 'google-translate-free' ? 'Google TTS'
        : defaultVoiceProvider === 'gemini' ? 'Gemini'
          : defaultVoiceProvider === 'cloudflare-aura-2' ? 'Aura-2'
            : defaultVoiceProvider.startsWith('groq-orpheus-') ? 'Orpheus'
              : defaultVoiceProvider.startsWith('elevenlabs:') ? 'ElevenLabs' : 'Automatique';
  const renderMusicVolume = effectiveMusicVolume({ contentMode, editorialTheme }, musicVolume);
  const projectReady = true;
  useEffect(() => {
    if (!scriptReady) return;
    requestAnimationFrame(() => {
      const scriptField = document.querySelector('.wizard-script');
      scriptField?.scrollIntoView({ behavior: 'auto', block: 'center' });
      scriptField?.focus({ preventScroll: true });
    });
  }, [scriptReady]);

  useEffect(() => {
    if (!showSplash) return undefined;
    const mobileQuery = window.matchMedia('(max-width: 860px)');
    const hideOnDesktop = (event) => {
      if (!event.matches) setShowSplash(false);
    };
    mobileQuery.addEventListener?.('change', hideOnDesktop);
    if (!mobileQuery.matches) setShowSplash(false);
    const timer = window.setTimeout(() => {
      try { window.sessionStorage.setItem('forumforge-splash-seen', '1'); } catch {}
      setShowSplash(false);
    }, 2100);
    return () => {
      window.clearTimeout(timer);
      mobileQuery.removeEventListener?.('change', hideOnDesktop);
    };
  }, [showSplash]);

  useEffect(() => {
    try {
      const savedContacts = JSON.parse(window.localStorage.getItem(CRM_STORAGE_KEY) || '[]');
      setCrmContacts(Array.isArray(savedContacts) ? savedContacts : []);
    } catch {
      setCrmContacts([]);
    } finally {
      setCrmLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!crmLoaded) return;
    try { window.localStorage.setItem(CRM_STORAGE_KEY, JSON.stringify(crmContacts)); } catch {}
  }, [crmContacts, crmLoaded]);

  useEffect(() => {
    const minutes = Number(promptDurationMinutes);
    if (!Number.isFinite(minutes) || minutes < 0.5 || minutes > 5) return;
    try { window.localStorage.setItem(SCRIPT_DURATION_STORAGE_KEY, String(minutes)); } catch {}
  }, [promptDurationMinutes]);

  function addCRMContact(contact) {
    const id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setCrmContacts((current) => [{ ...contact, id, createdAt: new Date().toISOString() }, ...current]);
    notify(`${contact.name} a rejoint votre carnet d’équipage.`);
  }

  function addDebugLog(level, event, details = {}) {
    const entry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString(), level, event, details };
    setDebugLogs((current) => {
      const next = [...current, entry].slice(-300);
      try { window.localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(next)); } catch { /* logging must never block production */ }
      return next;
    });
  }

  function addTaskLog(label, status = 'running', details = {}, id = '') {
    const taskId = id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const entry = { id: taskId, label, status, details, at: new Date().toISOString() };
    setTaskLogs((current) => {
      const next = status === 'running'
        ? [{ ...entry }, ...current.filter((item) => item.id !== taskId)].slice(0, 30)
        : current.map((item) => item.id === taskId ? { ...item, ...entry } : item);
      try { window.localStorage.setItem(TASK_LOG_STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
    return taskId;
  }

  function setBusy(next, label = 'Traitement de la demande') {
    if (next) {
      const action = { id: `action-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, label, status: 'running', startedAt: new Date().toISOString() };
      setBusyAction(action);
      setInterruptedAction(null);
      setBusyState(true);
      try { window.localStorage.setItem(ACTIVE_ACTION_STORAGE_KEY, JSON.stringify(action)); } catch {}
      return;
    }
    setBusyAction(null);
    setBusyState(false);
    try { window.localStorage.removeItem(ACTIVE_ACTION_STORAGE_KEY); } catch {}
  }

  function updateGenerationRender(generationId, versionId, patch) {
    if (!generationId || !versionId) return;
    setGenerationHistory((current) => current.map((entry) => entry.id !== generationId ? entry : {
      ...entry,
      renderVersions: (entry.renderVersions || []).map((version) => version.id === versionId ? { ...version, ...patch } : version),
      hasVideo: (patch.status === 'completed' && patch.archiveSaved !== false) || entry.hasVideo,
      renderedAt: patch.status === 'completed' ? (patch.renderedAt || new Date().toISOString()) : entry.renderedAt,
      videoSize: patch.videoSize || entry.videoSize,
    }));
  }

  function clearDebugLogs() {
    setDebugLogs([]);
    setDebugLogsCopied(false);
    try { window.localStorage.removeItem(LOG_STORAGE_KEY); } catch { /* ignore storage failures */ }
  }

  async function copyDebugLogs() {
    const payload = { app: 'FormPage', exportedAt: new Date().toISOString(), page: window.location.href, userAgent: navigator.userAgent, logs: debugLogs };
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Presse-papiers indisponible');
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setDebugLogsCopied(true);
      notify('Logs copiés dans le presse-papiers.');
      window.setTimeout(() => setDebugLogsCopied(false), 1800);
    } catch {
      notify('Copie impossible dans ce navigateur.');
    }
  }

  async function copyTaskLogs() {
    const payload = { app: 'ForumForge', exportedAt: new Date().toISOString(), tasks: taskLogs };
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Presse-papiers indisponible');
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setTaskLogsCopied(true);
      notify('Activités copiées dans le presse-papiers.');
      window.setTimeout(() => setTaskLogsCopied(false), 1800);
    } catch {
      notify('Copie impossible dans ce navigateur.');
    }
  }

  async function copyTaskActivity(task) {
    const payload = { app: 'ForumForge', exportedAt: new Date().toISOString(), task };
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Presse-papiers indisponible');
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopiedTaskActivityId(task.id);
      notify('Activité copiée dans le presse-papiers.');
      window.setTimeout(() => setCopiedTaskActivityId((current) => current === task.id ? '' : current), 1800);
    } catch {
      notify('Copie impossible dans ce navigateur.');
    }
  }

  const selectedSources = useMemo(() => sources.filter((source) => selectedIds.has(source.id)), [sources, selectedIds]);
  const updateSakugabooruSuggestions = useCallback((suggestions) => {
    const next = suggestions && typeof suggestions === 'object' ? suggestions : {};
    setSakugabooruSuggestions(next);
    if (Object.keys(next).length) setSakugabooruAlternates(next);
  }, []);
  const orderedSources = useMemo(() => sortArticleResults(sources), [sources]);
  const animeChoices = useMemo(() => [...new Set(sources.map((source) => source.anime).filter(Boolean))], [sources]);
  const visibleSources = useMemo(() => {
    const selectedTypes = new Set(SOURCE_FILTERS.filter((filter) => activeFilters.has(filter.id)).flatMap((filter) => filter.types));
    return sources.filter((source) => !selectedTypes.size || selectedTypes.has(source.type));
  }, [activeFilters, sources]);
  const wordCount = countScriptWords(script);
  const readingTime = Math.max(1, Math.round(wordCount / 140));
  const projectName = query.split(/[—–-]/)[0].trim() || 'Projet sans titre';
  const thumbnailCandidates = useMemo(() => {
    const seen = new Set();
    const availableScenes = [...scenes, ...thumbnailSearchClips].filter((scene) => scene.videoSource === 'sakugabooru' && scene.videoUrl && scene.videoPreviewUrl && scene.videoClipId);
    const topic = [videoTitle, analysis.suggestedTitle, analysis.angle].filter(Boolean).join(' ');
    return rankSakugabooruThumbnailScenes(availableScenes, topic, 10, { requireVisualValidation: true }).flatMap(({ scene, score, characterFocusScore, actionScore, expressionScore, visualCue }, index) => {
      let imageUrl;
      try { imageUrl = sakugabooruPreviewImageUrl(scene.videoPreviewUrl); }
      catch { return []; }
      if (!imageUrl || seen.has(imageUrl)) return [];
      seen.add(imageUrl);
      return [{
        imageUrl,
        source: {
          sceneId: scene.thumbnailSearchResult ? `sakugabooru-${scene.videoClipId}` : String(scene.id),
          sceneTitle: String(scene.title || scene.narration || scene.name || `Phase ${scene.id}`).slice(0, 70),
          pageUrl: String(scene.videoPageUrl || ''),
          previewUrl: String(scene.videoPreviewUrl),
          sourceLabel: scene.thumbnailSearchResult ? 'Sakugabooru · recherche globale' : 'Sakugabooru',
          tags: Array.isArray(scene.videoTags) ? scene.videoTags.slice(0, 6) : [],
          globalSearchResult: Boolean(scene.thumbnailSearchResult),
          relevanceScore: score,
          characterFocusScore,
          actionScore,
          expressionScore,
          visualCue,
          recommended: index === 0,
        },
      }];
    });
  }, [analysis.angle, analysis.suggestedTitle, scenes, thumbnailSearchClips, videoTitle]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const genericTaskId = useRef('');
  const genericTaskLabel = useRef('');

  useEffect(() => {
    if (busy && !genericTaskId.current) {
      genericTaskId.current = busyAction?.id || `action-${Date.now()}`;
      genericTaskLabel.current = busyAction?.label || 'Traitement de la demande';
      addTaskLog('Traitement de la demande', 'running', { actionLabel: genericTaskLabel.current }, genericTaskId.current);
    }
    if (!busy && genericTaskId.current) {
      addTaskLog('Traitement de la demande', 'completed', { actionLabel: genericTaskLabel.current }, genericTaskId.current);
      genericTaskId.current = '';
      genericTaskLabel.current = '';
    }
  }, [busy]);
  useEffect(() => () => { window.speechSynthesis?.cancel(); if (voiceAudioUrl) URL.revokeObjectURL(voiceAudioUrl); }, [voiceAudioUrl]);
  useEffect(() => {
    if (videoUrl) return;
    thumbnailRequestId.current += 1;
    setThumbnailBusy(false);
  }, [videoUrl]);
  useEffect(() => {
    let savedSearch = null;
    if (videoUrl) {
      try { savedSearch = JSON.parse(window.localStorage.getItem(currentThumbnailSearchStorageKey()) || 'null'); } catch {}
    }
    const savedClips = Array.isArray(savedSearch?.clips) ? savedSearch.clips.filter((clip) => clip?.thumbnailVisionValidated === true) : [];
    const attempted = Boolean(savedSearch?.attempted && savedClips.length);
    thumbnailSearchAttemptedRef.current = attempted;
    setThumbnailSearchClips(savedClips);
    setThumbnailSearchMessage(typeof savedSearch?.message === 'string' && savedSearch.message
      ? savedSearch.message
      : !savedClips.length && savedSearch?.attempted && !savedSearch?.error ? 'Aucune vignette validée. Vous pouvez relancer la recherche.' : '');
    setThumbnailSearchError(typeof savedSearch?.error === 'string' ? savedSearch.error : '');
  }, [videoUrl]);

  useEffect(() => () => {
    for (const url of sceneVideoObjectUrls.current) URL.revokeObjectURL(url);
    sceneVideoObjectUrls.current.clear();
  }, []);

  useEffect(() => {
    if (historyReadOnly && thumbnailFiles.pngUrl) {
      setThumbnailBusy(false);
      return undefined;
    }
    if (!videoUrl) {
      setThumbnailFiles({ svgUrl: '', pngUrl: '' });
      setThumbnailBusy(false);
      return undefined;
    }
    if (!thumbnailImages.length) {
      if (thumbnailFiles.pngUrl) return undefined;
      setThumbnailFiles({ svgUrl: '', pngUrl: '' });
      return undefined;
    }
    if (!thumbnailGenerationRequest) {
      setThumbnailBusy(false);
      return undefined;
    }
    let cancelled = false;
    const objectUrls = [];
    const hookAbortController = new AbortController();
    setThumbnailBusy(true);
    setThumbnailFiles({ svgUrl: '', pngUrl: '' });
    const createFiles = async () => {
      try {
        const selectedIndex = Math.min(thumbnailFrameIndex, thumbnailImages.length - 1);
        const selectedFrame = thumbnailImages[selectedIndex] || thumbnailImages[0];
        const selectedPreviewUrl = thumbnailSources[selectedIndex]?.previewUrl;
        const sourceTitle = videoTitle.trim() || fallbackVideoTitle(anime.title);
        const angle = String(analysis.angle || '').trim();
        const scriptContext = String(script || '').slice(0, 4000);
        const hookCacheKey = JSON.stringify([sourceTitle, angle, scriptContext]);
        let thumbnailTitle = thumbnailTitleCacheRef.current.get(hookCacheKey);
        const thumbnailTitlePromise = thumbnailTitle
          ? Promise.resolve(thumbnailTitle)
          : fetchYoutubeThumbnailHook({ title: sourceTitle, angle, script: scriptContext, signal: hookAbortController.signal });
        const frameDataUrlPromise = selectedPreviewUrl ? fetchSakugabooruPreviewImage(selectedPreviewUrl) : Promise.resolve(selectedFrame);
        const [frameDataUrl, generatedThumbnailTitle] = await Promise.all([frameDataUrlPromise, thumbnailTitlePromise]);
        thumbnailTitle = generatedThumbnailTitle;
        if (!thumbnailTitleCacheRef.current.has(hookCacheKey)) {
          if (thumbnailTitleCacheRef.current.size >= 20) thumbnailTitleCacheRef.current.clear();
          thumbnailTitleCacheRef.current.set(hookCacheKey, thumbnailTitle);
        }
        const image = new Image();
        image.decoding = 'async';
        const imageLoaded = new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = () => reject(new Error('L’image source ne peut pas être chargée pour la composition.'));
        });
        image.src = frameDataUrl;
        if (image.complete && image.naturalWidth > 0) await Promise.resolve();
        else await imageLoaded;
        if (cancelled) return;
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas miniature indisponible.');
        drawYoutubeThumbnailCanvas(context, image, { title: thumbnailTitle });
        const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (!pngBlob) throw new Error('Export PNG de la miniature impossible.');
        const pngUrl = URL.createObjectURL(pngBlob);
        objectUrls.push(pngUrl);
        if (activeGenerationId.current) {
          const projectId = String(activeGenerationId.current);
          void saveVideoArchive(`thumbnail:${projectId}`, pngBlob).then(() => {
            try { window.localStorage.setItem(thumbnailColorGradeStorageKey(projectId), THUMBNAIL_COLOR_GRADE_VERSION); } catch {}
          }).catch(() => {});
        }
        if (!cancelled) setThumbnailFiles({ svgUrl: '', pngUrl });
      } catch (error) {
        if (!cancelled) {
          console.warn('[thumbnail]', error);
          notify(`Impossible de composer la miniature : ${error.message || 'vérifiez l’image sélectionnée et réessayez.'}`);
        }
      } finally {
        if (!cancelled) setThumbnailBusy(false);
      }
    };
    void createFiles();
    return () => {
      cancelled = true;
      hookAbortController.abort();
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [analysis.angle, anime.title, historyReadOnly, script, thumbnailFrameIndex, thumbnailGenerationRequest, thumbnailImages, thumbnailSources, videoTitle, videoUrl]);

  useEffect(() => {
    if (!videoUrl || historyReadOnly || !thumbnailFiles.pngUrl || thumbnailImages.length || !thumbnailSources?.[0]?.previewUrl) return undefined;
    const projectId = String(activeGenerationId.current || '');
    if (!projectId) return undefined;
    let savedGradeVersion = '';
    try { savedGradeVersion = window.localStorage.getItem(thumbnailColorGradeStorageKey(projectId)) || ''; } catch {}
    if (savedGradeVersion === THUMBNAIL_COLOR_GRADE_VERSION) return undefined;
    let cancelled = false;
    const refreshArchivedThumbnail = async () => {
      try {
        const frameDataUrl = await fetchSakugabooruPreviewImage(thumbnailSources[0].previewUrl);
        if (cancelled || String(activeGenerationId.current || '') !== projectId) return;
        setThumbnailImages([frameDataUrl]);
        setThumbnailFrameIndex(0);
        setThumbnailGenerationRequest((request) => request + 1);
      } catch (error) {
        if (!cancelled) console.warn('[thumbnail-color-grade-migration]', error);
      }
    };
    void refreshArchivedThumbnail();
    return () => { cancelled = true; };
  }, [historyReadOnly, thumbnailFiles.pngUrl, thumbnailImages.length, thumbnailSources, videoUrl]);

  useEffect(() => {
    if (!videoUrl) {
      setYoutubeKit({ status: 'idle', titles: [], description: '', tags: [], error: '' });
      return undefined;
    }
    if (historyReadOnly && youtubeKit.titles.length > 1 && youtubeKit.description && youtubeKit.tags.length) return undefined;
    const controller = new AbortController();
    let cancelled = false;
    setYoutubeKit({ status: 'loading', titles: [], description: '', tags: [], error: '' });
    fetch('/api/youtube-metadata', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        script,
        subject: isGeneralMode ? editorialTheme || 'personal development' : anime.title,
        contentMode: isGeneralMode ? 'general' : 'series',
        suggestedTitle: analysis.suggestedTitle || videoTitle,
      }),
    }).then(async (response) => {
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = [data.error || 'La fiche YouTube n’a pas pu être générée.', data.detail].filter(Boolean).join(' — ');
        throw new Error(message);
      }
      if (!cancelled) setYoutubeKit({ status: 'ready', titles: data.titles || [], description: data.description || '', tags: data.tags || [], error: '' });
    }).catch((error) => {
      if (cancelled || error?.name === 'AbortError') return;
      setYoutubeKit({ status: 'error', titles: [videoTitle || analysis.suggestedTitle || fallbackVideoTitle(anime.title)], description: '', tags: [], error: error.message || 'La fiche YouTube n’a pas pu être générée.' });
    });
    return () => { cancelled = true; controller.abort(); };
  }, [historyReadOnly, videoUrl, publicationRetry]);

  useEffect(() => {
    try {
      const savedLogs = JSON.parse(window.localStorage.getItem(LOG_STORAGE_KEY) || '[]');
      if (Array.isArray(savedLogs)) setDebugLogs(savedLogs.slice(-300));
      const savedTasks = JSON.parse(window.localStorage.getItem(TASK_LOG_STORAGE_KEY) || '[]');
      const tasks = Array.isArray(savedTasks) ? savedTasks : [];
      if (interruptedAction) {
        const recovered = { ...interruptedAction, status: 'unconfirmed' };
        const message = 'La PWA s’est fermée avant que l’application confirme le résultat. Vérifiez l’étape; relancez le bouton si le résultat n’est pas présent.';
        setInterruptedAction(recovered);
        try { window.localStorage.setItem(ACTIVE_ACTION_STORAGE_KEY, JSON.stringify(recovered)); } catch {}
        const recoveredTask = { id: recovered.id, label: 'Traitement de la demande', status: 'error', details: { actionLabel: recovered.label, message }, at: new Date().toISOString() };
        const nextTasks = [recoveredTask, ...tasks.filter((task) => task.id !== recovered.id)].slice(0, 30);
        setTaskLogs(nextTasks);
        try { window.localStorage.setItem(TASK_LOG_STORAGE_KEY, JSON.stringify(nextTasks)); } catch {}
      } else if (Array.isArray(savedTasks)) setTaskLogs(savedTasks.slice(0, 30));
    } catch { /* ignore corrupted diagnostic history */ }
  }, []);

  useEffect(() => {
    try {
      const currentSnapshot = window.localStorage.getItem(STORAGE_KEY);
      const legacySnapshot = currentSnapshot ? null : window.localStorage.getItem(LEGACY_STORAGE_KEY);
      const saved = JSON.parse(currentSnapshot || legacySnapshot || 'null');
      const voiceDefaultMigrationComplete = saved?.voiceDefaultMigrationVersion === 1;
      if (saved) {
        const savedHistory = Array.isArray(saved.generationHistory) ? saved.generationHistory.slice(0, 15) : [];
        const activeDraft = saved.activeGeneration?.id && saved.activeGeneration?.snapshot ? saved.activeGeneration : null;
        const restoredHistory = restoreActiveProjectHistory(savedHistory, activeDraft);
        setGenerationHistory(restoredHistory);
        // Keep completed work in the history, but never reopen the previous studio draft.
        setImageUseHistory(saved.imageUseHistory && typeof saved.imageUseHistory === 'object' ? saved.imageUseHistory : {});
        setSakugabooruAlternates(saved.sakugabooruAlternates && typeof saved.sakugabooruAlternates === 'object' ? saved.sakugabooruAlternates : {});
        setPromptDraft('');
        setPendingPrompt(null);
        setView('studio');
        setSection('subjects');
        setTab('sources');
        setWizardStep('script');
        setMusicVolume(Math.min(0.2, Math.max(0, Number(saved.musicVolume ?? 0.08))));
        const savedDuration = Number(saved.targetDurationSeconds);
        setTargetDurationSeconds(VIDEO_DURATION_OPTIONS.includes(savedDuration) ? savedDuration : 60);
        const normalizedDefaultVoiceProvider = migrateDefaultVoiceProvider(saved.defaultVoiceProvider, saved.voiceProvider, voiceDefaultMigrationComplete);
        setDefaultVoiceProvider(normalizedDefaultVoiceProvider);
        setVoiceProvider(resolveVoiceProviderForProject(normalizedDefaultVoiceProvider, { contentMode: 'general', editorialTheme: '' }));
      }
    } catch {
      // Une sauvegarde locale corrompue ne doit pas empêcher l’ouverture du studio.
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || view !== 'crm' || suggestionsLoaded || sourceRefreshLock.current) return;
    setSuggestionsLoaded(true);
    setSourceSearchStarted(true);
    void refreshArticleList({ silent: true, background: true });
  }, [hydrated, suggestionsLoaded, view]);

  useEffect(() => {
    if (philosophyMode && !previousPhilosophyMode.current && voiceProvider === 'google-translate-free') setVoiceProvider('auto');
    previousPhilosophyMode.current = philosophyMode;
  }, [philosophyMode, voiceProvider]);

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
    if (!providers.elevenlabs) {
      setElevenLabsVoices([]);
      setElevenLabsVoicesError('');
      return undefined;
    }
    const controller = new AbortController();
    setElevenLabsVoicesLoading(true);
    setElevenLabsVoicesError('');
    fetch('/api/elevenlabs-voices', { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.detail || data.error || `Erreur ElevenLabs (${response.status}).`);
        return data;
      })
      .then((data) => {
        const voices = Array.isArray(data.voices) ? data.voices : [];
        setElevenLabsVoices(voices);
        if (data.truncated) setElevenLabsVoicesError('La liste est très longue ; seules les 1 000 premières voix sont affichées.');
      })
      .catch((error) => {
        if (error?.name === 'AbortError') return;
        setElevenLabsVoicesError(error?.message || 'Impossible de charger les voix ElevenLabs.');
      })
      .finally(() => { if (!controller.signal.aborted) setElevenLabsVoicesLoading(false); });
    return () => controller.abort();
  }, [providers.elevenlabs]);

  useEffect(() => {
    if (!elevenLabsVoices.length || !String(voiceProvider).startsWith('elevenlabs:')) return;
    if (!elevenLabsVoices.some((voice) => `elevenlabs:${voice.voice_id}` === voiceProvider)) {
      setVoiceProvider(`elevenlabs:${elevenLabsVoices[0].voice_id}`);
    }
  }, [elevenLabsVoices, voiceProvider]);

  useEffect(() => {
    if (!hydrated || scriptReady || activeGenerationId.current || !defaultVoiceProvider.startsWith('elevenlabs:')) return;
    const selectedVoiceExists = elevenLabsVoices.some((voice) => `elevenlabs:${voice.voice_id}` === defaultVoiceProvider);
    if (selectedVoiceExists && (voiceProvider === 'auto' || voiceProvider === defaultVoiceProvider)) {
      setVoiceProvider(resolveVoiceProviderForProject(defaultVoiceProvider, { contentMode, editorialTheme }, elevenLabsVoices));
    }
  }, [contentMode, defaultVoiceProvider, editorialTheme, elevenLabsVoices, hydrated, scriptReady, voiceProvider]);

  useEffect(() => {
    if (!hydrated) return undefined;
    const pending = readBackgroundJobs().filter((job) => job.kind === 'script');
    if (!pending.length) return undefined;
    let cancelled = false;
    setBusy(true, 'Reprise de la génération');
    const recover = async () => {
      let currentJobId = '';
      try {
        for (const saved of pending) {
          currentJobId = saved.id;
          let job = saved;
          if (['queued', 'dispatching'].includes(job.status)) job = await dispatchBackgroundJob(job);
          const result = await pollBackgroundJob(job);
          if (cancelled) return;
          const generatedScript = cleanNarration(result?.analysis?.script || '');
          if (!generatedScript) {
            removeBackgroundJob(saved.id);
            throw new Error('Le runner a terminé sans renvoyer de narration exploitable.');
          }
          const expectedParent = String(saved.metadata?.parentGenerationId || '');
          const projectIsCurrent = (expectedParent && activeGenerationId.current === expectedParent) || (!expectedParent && !activeGenerationId.current);
          if (saved.metadata?.flow === 'source-analysis') {
            if (projectIsCurrent) {
              setAnalysis(result.analysis || DEMO_ANALYSIS);
              editScript(generatedScript);
              updateProviderState(result);
              setTab('analysis');
              setStage('analyze');
              notify('Analyse éditoriale terminée en arrière-plan · résultat récupéré.');
            }
          } else {
            const entry = { ...(saved.metadata?.entry || {}), angle: result.analysis?.angle || '', script: generatedScript, suggestedTitle: result.analysis?.suggestedTitle || saved.metadata?.entry?.suggestedTitle || 'ForumForge' };
            setGenerationHistory((current) => [entry, ...current.filter((item) => item.id !== entry.id)].slice(0, 15));
            if (projectIsCurrent) {
              activeGenerationId.current = entry.id;
              setAnalysis(result.analysis || DEMO_ANALYSIS);
              editScript(generatedScript);
              setScriptReady(true);
              setSelectedIds(new Set(saved.metadata?.selectedIds || []));
              setArticleContext(saved.metadata?.articleContext || '');
              setArticleImages([]);
              setEditorialTheme(saved.metadata?.editorialTheme || '');
              setContentMode(saved.metadata?.contentMode || 'general');
              setTargetDurationSeconds(Number(entry.durationSeconds) || 60);
              setSourceSearchStarted(true);
            }
            notify('Script terminé en arrière-plan · résultat récupéré dans le projet.');
          }
          removeBackgroundJob(saved.id);
        }
      } catch (error) {
        if (!cancelled) {
          if (error?.taskFailed && currentJobId) removeBackgroundJob(currentJobId);
          notify(`Reprise de la génération impossible : ${error.message || 'réessayez.'}`);
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    };
    void recover();
    return () => { cancelled = true; };
  }, [hydrated]);

  useEffect(() => {
    const saved = asyncRenderJob;
    if (!hydrated || !saved?.id || !saved?.token) return undefined;
    let stopped = false;
    let finished = false;
    let polling = false;
    let timer;
    const markRenderJobFailed = async (error) => {
      await fetch(`/api/render/jobs/${encodeURIComponent(saved.id)}?token=${encodeURIComponent(saved.token)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'failed', error }) }).catch(() => null);
      if (stopped) return;
      setAsyncRenderJob({ ...saved, status: 'failed', error, restoredOnOpen: false });
      if (saved.generationId) updateGenerationRender(saved.generationId, saved.versionId, { status: 'failed', error });
      try { window.localStorage.removeItem('forumforge-async-render-job'); } catch {}
      addTaskLog('Rendu serveur · échec', 'error', { jobId: saved.id, message: error }, saved.versionId);
      notify(error);
      finished = true;
      window.clearInterval(timer);
    };
    const poll = async () => {
      if (stopped || finished || polling || document.hidden) return;
      polling = true;
      try {
        const response = await fetch(`/api/render/jobs/${encodeURIComponent(saved.id)}?token=${encodeURIComponent(saved.token)}`);
        const status = await response.json().catch(() => ({}));
        if (stopped) return;
        if (!response.ok) {
          if (response.status === 404) await markRenderJobFailed('Cet ancien rendu GitHub est indisponible. Vous pouvez en lancer un nouveau.');
          return;
        }
        if (status.status === 'uploading' && saved.restoredOnOpen) {
          const error = 'Le transfert d’un média a été interrompu à la fermeture de la PWA. Relancez le rendu en gardant l’application ouverte jusqu’au démarrage serveur.';
          await fetch(`/api/render/jobs/${encodeURIComponent(saved.id)}?token=${encodeURIComponent(saved.token)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'failed', error }) }).catch(() => null);
          if (stopped) return;
          setAsyncRenderJob({ ...saved, status: 'failed', error, restoredOnOpen: false });
          if (saved.generationId) updateGenerationRender(saved.generationId, saved.versionId, { status: 'failed', error });
          try { window.localStorage.removeItem('forumforge-async-render-job'); } catch {}
          addTaskLog('Rendu serveur · échec', 'error', { jobId: saved.id, message: error }, saved.versionId);
          notify(error);
          finished = true;
          window.clearInterval(timer);
          return;
        }
        if (isRenderJobStale(status)) {
          await markRenderJobFailed('Échec du rendu GitHub : aucune activité depuis 45 minutes. L’ancien job a été libéré; vous pouvez relancer le rendu.');
          return;
        }
        setAsyncRenderJob((current) => ({ ...(current || saved), ...status, restoredOnOpen: false }));
        if (saved.generationId) setGenerationHistory((current) => current.map((entry) => entry.id === saved.generationId ? { ...entry, renderJob: { ...(entry.renderJob || {}), id: saved.id, status: status.status, progress: status.progress } } : entry));
        if (status.status === 'completed') {
          const result = await fetch(`/api/render/jobs/${encodeURIComponent(saved.id)}/result?token=${encodeURIComponent(saved.token)}`);
          if (result.ok && !stopped) {
            const blob = await result.blob();
            if (stopped) return;
            finished = true;
            window.clearInterval(timer);
            const renderedVideoUrl = setRenderedVideo(blob, '', 'github', saved.versionId || '');
            setCompatiblePreviewUrl(`/api/render/jobs/${encodeURIComponent(saved.id)}/compat?token=${encodeURIComponent(saved.token)}&preview=1`);
            if (activeGenerationId.current === saved.generationId) {
              setWizardStep('done');
              setStage('montage');
            }
            let archiveSaved = false;
            if (saved.generationId) {
              try { await saveVideoArchive(saved.versionId || `${saved.generationId}:github:legacy`, blob); archiveSaved = true; }
              catch (archiveError) {
                addTaskLog('Rendu serveur · archive locale à réessayer', 'error', { jobId: saved.id, message: archiveError?.message || 'Archive indisponible' }, saved.versionId);
                notify('La vidéo est prête, mais sa copie d’historique n’a pas pu être enregistrée localement. Gardez cette page ouverte et réessayez depuis Historique après avoir libéré de l’espace.');
              }
              updateGenerationRender(saved.generationId, saved.versionId, { status: 'completed', renderedAt: new Date().toISOString(), videoSize: blob.size, archiveSaved });
              setHistoryVideoUrls((current) => ({ ...current, [saved.versionId || saved.generationId]: renderedVideoUrl }));
            }
            addTaskLog('Rendu serveur · terminé', 'completed', { jobId: saved.id }, saved.versionId);
            if (archiveSaved) notify('Vidéo serveur prête · FFmpeg a terminé le rendu.');
          }
        } else if (status.status === 'failed') { addTaskLog('Rendu serveur · échec', 'error', { jobId: saved.id }, saved.versionId); if (saved.generationId) updateGenerationRender(saved.generationId, saved.versionId, { status: 'failed', error: status.error || 'Le rendu a échoué.' }); try { window.localStorage.removeItem('forumforge-async-render-job'); } catch {} finished = true; window.clearInterval(timer); notify('Le rendu serveur a échoué. Relancez-le depuis l’étape de rendu.'); }
      } catch { /* la prochaine session réessaiera le suivi */ }
      finally { polling = false; }
    };
    const onVisibilityChange = () => { if (!document.hidden) void poll(); };
    document.addEventListener('visibilitychange', onVisibilityChange);
    void poll();
    timer = window.setInterval(poll, 5000);
    return () => { stopped = true; document.removeEventListener('visibilitychange', onVisibilityChange); window.clearInterval(timer); };
  }, [asyncRenderJob?.id, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const activeGeneration = generationHistory.find((entry) => entry.id === activeGenerationId.current && entry.snapshot) || null;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ voiceDefaultMigrationVersion: 1, query, sources, articleImages, articleContext, selectedIds: [...selectedIds], analysis, script, promptDraft, pendingPrompt, view, section, tab, wizardStep, editorialTheme, contentMode, scenes: scenes.map(safeSceneVideo), stage, anime, animeManuallySelected: animeManuallySelected.current, scriptReady, targetDurationSeconds, voiceProvider, defaultVoiceProvider, generationHistory: archivedHistory.slice(0, 15), activeGeneration, sakugabooruAlternates, imageUseHistory, musicVolume }));
    } catch {
      // Le studio reste utilisable même si le navigateur bloque le stockage local.
    }
  }, [analysis, anime, articleContext, articleImages, contentMode, defaultVoiceProvider, editorialTheme, generationHistory, hydrated, imageUseHistory, musicVolume, pendingPrompt, promptDraft, query, sakugabooruAlternates, scenes, script, scriptReady, section, selectedIds, sources, stage, tab, targetDurationSeconds, view, voiceProvider, wizardStep]);

  useEffect(() => {
    const job = asyncRenderJob;
    if (!hydrated || job?.status !== 'completed' || !job.generationId || !job.versionId) return undefined;
    const entry = generationHistory.find((item) => item.id === job.generationId);
    const version = entry?.renderVersions?.find((item) => item.id === job.versionId);
    if (!entry?.hasVideo || version?.status !== 'completed') return undefined;
    let cancelled = false;
    void loadVideoArchive(job.versionId).then((blob) => {
      if (cancelled || !blob?.size) return;
      try {
        const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
        const persisted = saved?.generationHistory?.find((item) => item.id === job.generationId);
        const persistedVersion = persisted?.renderVersions?.find((item) => item.id === job.versionId);
        if (!persisted?.hasVideo || persistedVersion?.status !== 'completed') return;
        const currentJob = JSON.parse(window.localStorage.getItem('forumforge-async-render-job') || 'null');
        if (currentJob?.id !== job.id) return;
        window.localStorage.removeItem('forumforge-async-render-job');
        setAsyncRenderJob((current) => current?.id === job.id ? null : current);
      } catch { /* Keep the server recovery pointer if local persistence cannot be verified. */ }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [asyncRenderJob, generationHistory, hydrated]);

  useEffect(() => {
    const id = activeGenerationId.current;
    if (!hydrated || !id || !scriptReady) return;
    const snapshot = createProjectSnapshot({
      query, sources, articleImages, articleContext, selectedIds: [...selectedIds], analysis, script, scriptReady, scriptValidated,
      anime, contentMode, editorialTheme, targetDurationSeconds, stage, wizardStep, voiceReady, voiceValidated, voiceTimeline,
      voicedScript, voiceArchiveSaved, voiceProvider, imagesValidated, imageSearchDone, scenes, videoTitle,
      youtubeKit,
      renderedMusicVolume, musicVolume: renderMusicVolume, voiceProfile: generatedVoiceProfile,
    });
    setGenerationHistory((current) => {
      const index = current.findIndex((entry) => entry.id === id);
      if (index < 0 || JSON.stringify(current[index].snapshot) === JSON.stringify(snapshot)) return current;
      const updated = [...current];
      updated[index] = { ...updated[index], snapshot };
      return updated;
    });
  }, [generatedVoiceProfile, renderMusicVolume, analysis, anime, articleContext, articleImages, contentMode, editorialTheme, hydrated, imageSearchDone, imagesValidated, musicVolume, query, renderedMusicVolume, scenes, script, scriptReady, scriptValidated, selectedIds, sources, stage, targetDurationSeconds, videoTitle, voiceArchiveSaved, voiceProvider, voiceReady, voiceTimeline, voiceValidated, voicedScript, wizardStep, youtubeKit]);

  function notify(message, { failure = false } = {}) {
    const text = String(message || '');
    const isFailure = failure || /(impossible|indisponible|échec|erreur|échoué|bloqué|invalide|invalid|manquant|aucun|aucune)/i.test(text);
    setToast(isFailure ? text : '');
  }

  async function downloadFile(source, filename, mimeType = '') {
    try {
      let resolvedMimeType = mimeType;
      let resolvedSource = source;
      const versionId = Object.entries(historyVideoUrls).find(([, url]) => url === source)?.[0];
      const version = versionId
        ? generationHistory.flatMap((entry) => entry.renderVersions || []).find((item) => item.id === versionId)
        : null;
      if (versionId && typeof source === 'string' && source.startsWith('blob:')) {
        const archivedBlob = await loadVideoArchive(versionId).catch(() => null);
        if (archivedBlob?.size) resolvedSource = archivedBlob;
      }
      if (!resolvedMimeType && source === videoUrl) resolvedMimeType = videoMimeType;
      if (!resolvedMimeType) {
        if (version?.kind === 'local') resolvedMimeType = version.mimeType || 'video/webm';
        else if (version?.kind === 'github') resolvedMimeType = version.mimeType || 'video/mp4';
      }
      const resolvedFilename = filenameForMime(filename, resolvedMimeType);
      const result = await shareOrDownloadFile(resolvedSource, resolvedFilename, { mimeType: resolvedMimeType });
      if (result === 'unsupported') notify('Le partage de fichiers n’est pas disponible dans ce navigateur iPhone. Ouvrez l’application dans Safari pour enregistrer l’image ou la vidéo dans Photos.');
    } catch (error) {
      notify(`Téléchargement impossible : ${error?.message || 'le fichier ne peut pas être préparé.'}`);
    }
  }

  async function downloadCompatibleMp4() {
    if (!asyncRenderJob?.id || !asyncRenderJob?.token || asyncRenderJob.status !== 'completed') {
      notify('Le MP4 compatible n’est disponible que pour un rendu GitHub terminé.');
      return;
    }
    setCompatibilityDownloading(true);
    try {
      const response = await fetch(`/api/render/jobs/${encodeURIComponent(asyncRenderJob.id)}/compat?token=${encodeURIComponent(asyncRenderJob.token)}`);
      if (!response.ok) throw new Error(response.status === 404 ? 'Le MP4 compatible n’est pas disponible pour ce rendu.' : 'Le MP4 compatible n’a pas pu être récupéré.');
      const blob = await response.blob();
      if (!blob.size) throw new Error('Le MP4 compatible est vide.');
      await downloadFile(blob, 'forumforge-video-compatible.mp4', 'video/mp4');
    } catch (error) {
      notify(`Téléchargement MP4 impossible : ${error?.message || 'réessayez.'}`);
    } finally {
      setCompatibilityDownloading(false);
    }
  }

  function currentThumbnailSearchStorageKey() {
    const projectId = String(activeGenerationId.current || `draft:${query}:${videoTitle}`).slice(0, 200);
    return `forumforge-thumbnail-search:${encodeURIComponent(projectId || 'draft')}`;
  }

  async function searchThumbnailSakugabooru() {
    if (thumbnailSearchBusy) return;
    thumbnailSearchAttemptedRef.current = true;
    const requestId = ++thumbnailSearchRequestId.current;
    const storageKey = currentThumbnailSearchStorageKey();
    try { window.localStorage.setItem(storageKey, JSON.stringify({ attempted: true, clips: [], message: '', error: '' })); } catch {}
    setThumbnailSearchBusy(true);
    setThumbnailSearchMessage('');
    setThumbnailSearchError('');
    try {
      const response = await fetch(`/api/anime-clips?mode=thumbnail&refresh=${Date.now()}`);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.error || 'La recherche globale Sakugabooru a échoué.');
      if (!Array.isArray(body?.clips)) throw new Error('La réponse du catalogue Sakugabooru est invalide.');
      const globalCandidates = body.clips.filter((clip) => clip?.id && clip.videoUrl && clip.previewUrl).map((clip) => ({
        id: `thumbnail-search-${clip.id}`,
        title: String(clip.name || clip.source || `Clip Sakugabooru ${clip.id}`),
        videoSource: 'sakugabooru',
        videoUrl: String(clip.videoUrl),
        videoClipId: String(clip.id),
        videoPreviewUrl: String(clip.previewUrl),
        videoPageUrl: String(clip.pageUrl || ''),
        videoTags: Array.isArray(clip.tags) ? clip.tags : [],
        thumbnailSearchResult: true,
      }));
      if (requestId !== thumbnailSearchRequestId.current) return;
      const topic = [videoTitle, analysis.suggestedTitle, analysis.angle].filter(Boolean).join(' ');
      const candidatePool = [...scenes, ...globalCandidates].filter((scene) => scene.videoPreviewUrl);
      const preselected = rankSakugabooruThumbnailScenes(candidatePool, topic, 12, { allowVisualAnalysis: true })
        .filter(({ scene }) => scene.videoClipId)
        .map(({ scene }) => scene);
      let verifiedClips = [];
      if (preselected.length) {
        const visualResponse = await fetch('/api/thumbnail-visuals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ candidates: preselected.map((scene) => ({ id: String(scene.videoClipId), previewUrl: String(scene.videoPreviewUrl) })) }),
        });
        const visualBody = await visualResponse.json().catch(() => ({}));
        if (!visualResponse.ok) throw new Error(visualBody?.error || 'La validation visuelle des miniatures a échoué.');
        const approvedCues = new Map((Array.isArray(visualBody?.eligible) ? visualBody.eligible : []).map((item) => [String(item.id), item.visualCue]));
        verifiedClips = preselected.filter((scene) => approvedCues.has(String(scene.videoClipId))).map((scene) => ({
          ...scene,
          thumbnailVisionValidated: true,
          thumbnailVisionCue: approvedCues.get(String(scene.videoClipId)),
        }));
      }
      if (requestId !== thumbnailSearchRequestId.current) return;
      const rankedClips = rankSakugabooruThumbnailScenes(verifiedClips, topic, 12, { requireVisualValidation: true }).map((item) => item.scene);
      const message = rankedClips.length
        ? `${rankedClips.length} images vérifiées : gros plan visage ou interaction entre personnages.`
        : 'Aucun cadrage admissible confirmé. Relancez pour analyser un autre lot ; aucun décor ne sera affiché.';
      setThumbnailSearchClips(rankedClips);
      setThumbnailSearchMessage(message);
      thumbnailSearchAttemptedRef.current = Boolean(rankedClips.length);
      try { window.localStorage.setItem(storageKey, JSON.stringify({ attempted: Boolean(rankedClips.length), clips: rankedClips, message, error: '' })); } catch {}
    } catch (error) {
      if (requestId === thumbnailSearchRequestId.current) {
        const message = error.message || 'La recherche globale Sakugabooru a échoué.';
        thumbnailSearchAttemptedRef.current = false;
        setThumbnailSearchError(message);
        try { window.localStorage.setItem(storageKey, JSON.stringify({ attempted: false, clips: [], message: '', error: message })); } catch {}
      }
    } finally {
      if (requestId === thumbnailSearchRequestId.current) setThumbnailSearchBusy(false);
    }
  }

  function choosePhaseThumbnail(candidate) {
    if (!candidate?.imageUrl || !candidate?.source?.previewUrl) return;
    thumbnailRequestId.current += 1;
    setThumbnailImages([candidate.imageUrl]);
    setThumbnailSources([candidate.source]);
    setThumbnailFrameIndex(0);
    setThumbnailGenerationRequest((value) => value + 1);
    setThumbnailFiles({ svgUrl: '', pngUrl: '' });
    setThumbnailBusy(false);
  }

  function setRenderedVideo(blob, existingUrl = '', renderKind = 'local', renderVersionId = '') {
    thumbnailRequestId.current += 1;
    const objectUrl = existingUrl || URL.createObjectURL(blob);
    if (videoUrl?.startsWith('blob:') && videoUrl !== objectUrl && !Object.values(historyVideoUrls).includes(videoUrl)) URL.revokeObjectURL(videoUrl);
    setCompatiblePreviewUrl('');
    setVideoUrl(objectUrl);
    setVideoMimeType(String(blob?.type || ''));
    setVideoRenderKind(renderKind);
    setVideoRenderVersionId(renderVersionId);
    setThumbnailImages([]);
    setThumbnailSources([]);
    setThumbnailFrameIndex(0);
    setThumbnailGenerationRequest(0);
    setThumbnailBusy(false);
    return objectUrl;
  }

  async function copyPublicationText(text, label) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Presse-papiers indisponible');
      await navigator.clipboard.writeText(String(text || ''));
      notify(`${label} copié dans le presse-papiers.`);
      return true;
    } catch {
      notify('Copie impossible dans ce navigateur.');
      return false;
    }
  }

  function chooseVideoTitle(title) {
    setVideoTitle(title);
    return copyPublicationText(title, 'Titre');
  }

  const isIOSDevice = /iPad|iPhone|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isHomeScreenApp = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const supportsPushNotifications = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const pushNotificationsReady = supportsPushNotifications && pushSettings.enabled && Boolean(pushSettings.subscriptionId) && Notification.permission === 'granted';

  function clearSearchCache() {
    const result = clearSakugabooruSearchCache(window.localStorage);
    setScenes((current) => current.map((scene) => {
      if (scene.videoSource !== 'sakugabooru' || !scene.videoSourceUrl) return scene;
      try { return { ...scene, videoUrl: sakugabooruMediaProxyUrl(scene.videoSourceUrl) }; }
      catch { return scene; }
    }));
    setSearchCacheMessage(`Cache de recherche vidé (${result.snapshotsRemoved} recherche(s), ${result.countersRemoved} compteur(s)). Les projets et les rushes sélectionnés sont conservés. Le cache HTTP du navigateur ou de Cloudflare n’est pas effaçable ici; les URLs des rushes sélectionnés ont été renouvelées.`);
  }

  async function activatePushNotifications() {
    setPushSettingsBusy(true);
    setPushSettingsMessage('');
    try {
      if (isIOSDevice && !isHomeScreenApp) throw new Error('Sur iPhone, ajoutez d’abord ForumForge à l’écran d’accueil, puis ouvrez l’app depuis son icône.');
      const saved = await enableProjectPush(pushSettings);
      setPushSettings(saved);
      setPushSettingsMessage('Notifications activées sur cet appareil.');
    } catch (error) {
      setPushSettingsMessage(error.message || 'Activation des notifications impossible.');
    } finally {
      setPushSettingsBusy(false);
    }
  }

  async function changePushPreference(name, value) {
    const updated = { ...pushSettings, [name]: value };
    setPushSettingsBusy(true);
    setPushSettingsMessage('');
    try {
      const saved = await updateProjectPushPreferences(updated);
      setPushSettings(saved);
      setPushSettingsMessage('Préférence enregistrée.');
    } catch (error) {
      setPushSettingsMessage(error.message || 'Enregistrement de la préférence impossible.');
    } finally {
      setPushSettingsBusy(false);
    }
  }

  async function deactivatePushNotifications() {
    setPushSettingsBusy(true);
    setPushSettingsMessage('');
    try {
      const saved = await disableProjectPush();
      setPushSettings(saved);
      setPushSettingsMessage('Notifications désactivées sur cet appareil.');
    } catch (error) {
      setPushSettingsMessage(error.message || 'Désactivation des notifications impossible.');
    } finally {
      setPushSettingsBusy(false);
    }
  }

  async function testPushNotification() {
    if (!pushNotificationsReady) {
      setPushSettingsMessage('Activez les notifications sur cet appareil avant de lancer le test.');
      return;
    }
    setPushSettingsBusy(true);
    setPushSettingsMessage('');
    try {
      const response = await fetch('/api/notifications/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ subscriptionId: pushSettings.subscriptionId }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Le serveur n’a pas pu envoyer la notification de test.');
      setPushSettingsMessage('Test push envoyé par le serveur. Vérifiez les notifications de votre appareil.');
    } catch (error) {
      setPushSettingsMessage(error.message || 'Impossible d’envoyer la notification de test.');
    } finally {
      setPushSettingsBusy(false);
    }
  }

  async function startAsyncRender() {
    if (renderingVideo) return;
    if (!voiceReady || !voiceAudioUrl || !voiceTimeline.length) return notify('Régénérez la voix off avant le rendu serveur.');
    if (cleanNarration(script) !== voicedScript || scenes.length !== voiceTimeline.length || scenes.some((scene, index) => scene.narration !== voiceTimeline[index].text)) return notify('Le script a changé. Régénérez la voix off avant le rendu.');
    if (philosophyMode && generatedVoiceProfile !== PHILOSOPHY_VOICE_PROFILE) return notify('Régénérez la voix du profil philosophie avant le rendu.');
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
    setRenderingKind('server');
    const versionId = `${activeGenerationId.current || 'render'}:github:${Date.now()}`;
    let pendingJob = null;
    addTaskLog('Rendu serveur · préparation', 'running', { message: 'Demande de rendu envoyée au serveur…' }, versionId);
    try {
      const audioResponse = await fetch(voiceAudioUrl);
      if (!audioResponse.ok) throw new Error('Impossible de lire la voix off pour le rendu serveur.');
      const audioContentType = String(audioResponse.headers.get('content-type') || 'audio/wav').split(';')[0].trim().toLowerCase();
      if (!audioContentType.startsWith('audio/')) throw new Error('Le fichier de voix off n’est pas reconnu comme une piste audio.');
      const audioBytes = new Uint8Array(await audioResponse.arrayBuffer());
      let binary = '';
      for (let index = 0; index < audioBytes.length; index += 0x8000) binary += String.fromCharCode(...audioBytes.subarray(index, index + 0x8000));
      const title = videoTitle || analysis.suggestedTitle || fallbackVideoTitle(anime.title);
      const response = await fetch('/api/render/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, audioDataUrl: `data:${audioContentType};base64,${btoa(binary)}`, scenes: renderScenes, musicVolume: renderMusicVolume, notificationSubscriptionId: pushSettings.enabled ? pushSettings.subscriptionId : '' }) });
      const created = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error([created.error || 'Création du job de rendu impossible.', created.detail].filter(Boolean).join(' '));
      const job = { id: created.jobId, token: created.token, generationId: activeGenerationId.current, versionId, status: created.status, progress: 0 };
      pendingJob = job;
      setAsyncRenderJob(job);
      try { window.localStorage.setItem('forumforge-async-render-job', JSON.stringify(job)); } catch {}
      if (created.status === 'uploading') {
        for (let uploadIndex = 0; uploadIndex < (created.uploads || []).length; uploadIndex += 1) {
          const upload = created.uploads[uploadIndex];
          const local = sceneUploads[upload.sceneIndex];
          if (!local) throw new Error(`Le média importé de la scène ${Number(upload.sceneIndex) + 1} n’est plus disponible dans cet onglet.`);
          addTaskLog('Rendu serveur · transfert des médias', 'running', { jobId: job.id, message: `Envoi du média ${uploadIndex + 1}/${created.uploads.length}…` }, versionId);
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
        addTaskLog('Rendu serveur · démarrage du traitement', 'running', { jobId: job.id, message: 'Tous les médias sont envoyés. Lancement de FFmpeg…' }, versionId);
        notify('Médias importés envoyés · lancement du rendu GitHub Actions…');
        const dispatchResponse = await fetch(`/api/render/jobs/${encodeURIComponent(job.id)}/dispatch?token=${encodeURIComponent(job.token)}`, { method: 'POST' });
        const dispatched = await dispatchResponse.json().catch(() => ({}));
        if (!dispatchResponse.ok) throw new Error([dispatched.error || 'Le rendu GitHub Actions n’a pas pu démarrer.', dispatched.detail].filter(Boolean).join(' '));
        created.status = dispatched.status || 'dispatched';
      }
      job.status = created.status || job.status;
      setAsyncRenderJob(job);
      if (job.generationId) setGenerationHistory((current) => current.map((entry) => entry.id === job.generationId ? { ...entry, renderJob: { id: job.id, status: job.status, progress: 0 }, renderVersions: [{ id: job.versionId, kind: 'github', status: 'running', createdAt: new Date().toISOString(), mimeType: 'video/webm' }, ...(entry.renderVersions || [])].slice(0, 20) } : entry));
      try { window.localStorage.setItem('forumforge-async-render-job', JSON.stringify(job)); } catch {}
      addTaskLog('Rendu serveur · traitement en arrière-plan', 'running', { jobId: job.id, message: 'Le rendu est lancé. GitHub prépare la vidéo en arrière-plan…' }, versionId);
      notify('Rendu serveur lancé en arrière-plan · vous pouvez fermer cet onglet. Le résultat sera récupéré depuis l’historique.');
    } catch (error) {
      const message = error.message || 'Réessayez.';
      if (pendingJob?.id) {
        await fetch(`/api/render/jobs/${encodeURIComponent(pendingJob.id)}?token=${encodeURIComponent(pendingJob.token)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'failed', error: message }) }).catch(() => null);
        try { window.localStorage.removeItem('forumforge-async-render-job'); } catch {}
        setAsyncRenderJob({ ...pendingJob, status: 'failed', error: message });
      }
      addTaskLog('Rendu serveur · échec', 'error', { message }, versionId);
      notify(`Rendu serveur impossible : ${message}`);
    } finally { setRenderingVideo(false); setRenderingKind(''); }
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

  function resetRestoredProject() {
    sourceSearchEpoch.current += 1;
    sourceRefreshLock.current = null;
    imageEpoch.current += 1;
    imageLocks.current.clear();
    releaseSceneVideoUrls();
    for (const url of [voiceAudioUrl, videoUrl, ...Object.values(historyVideoUrls)]) {
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    }
    if (thumbnailFiles.pngUrl?.startsWith('blob:')) URL.revokeObjectURL(thumbnailFiles.pngUrl);
    activeGenerationId.current = '';
    animeManuallySelected.current = false;
    setHistoryProjectOpen(false);
    setHistoryReadOnly(false);
    setVoiceProvider(resolveVoiceProviderForProject(defaultVoiceProvider, { contentMode: 'general', editorialTheme: '' }, elevenLabsVoices));
    setAnime(EMPTY_ANIME);
    setContentMode('general');
    setQuery('');
    setSources(DEMO_SOURCES);
    setSelectedIds(new Set(DEMO_SOURCES.map((source) => source.id)));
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
    setThumbnailSources([]);
    setThumbnailFiles({ svgUrl: '', pngUrl: '' });
    setThumbnailFrameIndex(0);
    setScenes(SCENES.map(resetSceneImage));
    setHistoryVideoUrls({});
    setSourceSearchStarted(false);
    setSourcePage(1);
    setThemePage(1);
    setSourceStatus('');
    setStage('collect');
    setWizardStep('script');
    setRenderedMusicVolume(null);
    setYoutubeKit({ status: 'idle', titles: [], description: '', tags: [], error: '' });
  }

  function clearHomeProject() {
    if (busy || renderingVideo) return;
    resetRestoredProject();
    setPromptDraft('');
    setPendingPrompt(null);
    const minutes = Number(promptDurationMinutes);
    setTargetDurationSeconds(Number.isFinite(minutes) && minutes >= 0.5 && minutes <= 5 ? Math.round(minutes * 60) : 60);
    setVoicePlaying(false);
    setVoicePaused(false);
    setVoicePosition(0);
    setView('studio');
  }

  function returnToHistory() {
    setHistoryProjectOpen(false);
    setHistoryReadOnly(false);
    setToast('');
    setView('history');
  }

  function navigateTo(nextView) {
    const returningToStudio = nextView === 'studio' && view !== 'studio';
    if (nextView === 'settings') setSettingsSection('');
    if (nextView === 'history') setToast('');
    if (historyRestoreId) {
      historyRestoreRequest.current += 1;
      imageEpoch.current += 1;
      setHistoryRestoreId('');
    }
    if (historyProjectOpen || historyReadOnly) {
      setHistoryProjectOpen(false);
      setHistoryReadOnly(false);
    }
    setView(nextView);
    if (returningToStudio) {
      const activeStep = wizardStep;
      requestAnimationFrame(() => document.getElementById(`production-step-${activeStep}`)?.scrollIntoView({ behavior: 'auto', block: 'start' }));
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
    setVoiceProvider(resolveVoiceProviderForProject(defaultVoiceProvider, { contentMode: mode, editorialTheme: '' }, elevenLabsVoices));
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
    setVoiceProvider(resolveVoiceProviderForProject(defaultVoiceProvider, { contentMode, editorialTheme: '' }, elevenLabsVoices));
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

  function selectSuggestionPrompt(prompt) {
    if (!prompt || busy || renderingVideo) return;
    imageEpoch.current += 1;
    releaseSceneVideoUrls();
    setPendingPrompt(prompt);
    setPromptDraft(prompt.type === 'article'
      ? `${prompt.source?.title || ''}\n${prompt.source?.excerpt || ''}`.trim()
      : `${prompt.theme?.title || ''}\n${prompt.theme?.description || ''}`.trim());
    setPromptDurationMinutes(String(Math.max(1, Math.round(targetDurationSeconds / 60))));
    const nextEditorialTheme = prompt.type === 'theme' ? prompt.theme?.id || '' : '';
    setVoiceProvider(resolveVoiceProviderForProject(defaultVoiceProvider, { contentMode, editorialTheme: nextEditorialTheme }, elevenLabsVoices));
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
    setVoiceTimeline([]);
    setVoicedScript('');
    setVoiceAudioUrl('');
    setVideoUrl('');
    setVideoTitle('');
    setAnalysis(EMPTY_ANALYSIS);
    setScript('');
    setEditorialTheme(nextEditorialTheme);
    setArticleContext(prompt.type === 'article' ? `${prompt.source?.title || ''}\n${prompt.source?.excerpt || ''}`.trim() : '');
    setArticleImages([]);
    setSelectedIds(new Set());
    setSourceSearchStarted(false);
    notify(`Prompt sélectionné · choisissez la durée avant de générer le script.`);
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

  async function runBackgroundScript(requestBody, metadata = {}) {
    return runBackgroundScriptWithQuotaFallback(requestBody, {
      ...metadata,
      parentGenerationId: activeGenerationId.current || '',
    });
  }

  async function collectSources() {
    setBusy(true, 'Recherche des sources');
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
    const epoch = imageEpoch.current;
    setBusy(true, 'Analyse des sources');
    notify('Analyse éditoriale · extraction des tensions et raisonnements');
    try {
      const { job, result: data } = await runBackgroundScript({ sources: selectedSources, anime: anime.title.trim(), durationSeconds: targetDurationSeconds }, { flow: 'source-analysis' });
      if (epoch !== imageEpoch.current) return;
      if (job?.id) removeBackgroundJob(job.id);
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

  function persistActiveProjectSnapshot(overrides = {}) {
    const id = activeGenerationId.current;
    if (!hydrated || !id || !scriptReady) return;
    const snapshot = createProjectSnapshot({
      query, sources, articleImages, articleContext, selectedIds: [...selectedIds], analysis, script, scriptReady, scriptValidated,
      anime, contentMode, editorialTheme, targetDurationSeconds, stage, wizardStep, voiceReady, voiceValidated, voiceTimeline,
      voicedScript, voiceArchiveSaved, voiceProvider, imagesValidated, imageSearchDone, scenes, videoTitle,
      youtubeKit, renderedMusicVolume, musicVolume: renderMusicVolume, voiceProfile: generatedVoiceProfile,
      ...overrides,
    });
    const nextHistory = generationHistory.map((entry) => entry.id === id ? { ...entry, snapshot } : entry);
    const activeEntry = nextHistory.find((entry) => entry.id === id);
    if (!activeEntry) return;
    setGenerationHistory(nextHistory);
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}');
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        ...saved,
        generationHistory: selectArchivedProjectHistory(nextHistory, id),
        activeGeneration: activeEntry,
      }));
    } catch {
      // La génération vocale reste disponible même si le navigateur bloque le stockage local.
    }
  }

  async function generateVoice() {
    if (busy) return;
    if (selectedVoiceProvider === 'imported-file') {
      voiceImportInputRef.current?.click();
      return;
    }
    const spokenText = cleanNarration(script);
    const preferNaturalTtsBoundaries = selectedVoiceProvider === 'auto' || selectedVoiceProvider === 'google-translate-free';
    const groups = narrationGroups(spokenText)
      .flatMap((group) => splitNarrationByCharacterLimit(group, MAX_NARRATION_REQUEST_CHARACTERS, { preferNaturalBoundaries: preferNaturalTtsBoundaries }));
    if (!groups.length) return notify('Écrivez la narration avant de générer la voix off.');
    persistActiveProjectSnapshot({ voiceReady: false, voiceValidated: false, voiceArchiveSaved: false });
    const epoch = imageEpoch.current;
    const controller = new AbortController();
    let audioContext;
    setBusy(true, 'Génération de la voix off');
    setVoiceValidated(false);
    setImagesValidated(false);
    setVoiceReady(false);
    setVoiceArchiveSaved(false);
    setVoiceProgress(`0 / ${groups.length} phrases · maximum ${MAX_NARRATION_SEGMENT_SECONDS} s chacune`);
    try {
      audioContext = new AudioContext({ sampleRate: 24000 });
      let tracks = new Array(groups.length);
      let generationProvider = null;
      let cursor = 1;
      let completed = 0;
      let expectedSegments = groups.length;
      let primaryWorkerError = null;
      const requestTrack = async (text, provider = null) => {
        const cacheKey = `${requiredVoiceProfile}:${provider || selectedVoiceProvider}:${text}`;
        let track = voiceCache.current.get(cacheKey);
        if (track && provider && track.provider !== provider) track = null;
        if (track) return track;
        const requestedProvider = provider || selectedVoiceProvider;
        const elevenLabsMatch = String(requestedProvider || '').match(/^elevenlabs:([A-Za-z0-9_-]{1,128})$/u);
        const elevenLabsVoice = elevenLabsMatch && elevenLabsVoices.find((voice) => voice.voice_id === elevenLabsMatch[1]);
        const response = await fetch('/api/voice', {
          method: 'POST', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60_000)]),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, language: 'en-US', contentMode, editorialTheme, voiceProfile: requiredVoiceProfile, ...(provider && provider !== 'auto' ? { provider: elevenLabsMatch ? 'elevenlabs' : provider } : {}), ...(provider && elevenLabsMatch ? { voiceId: elevenLabsMatch[1], voiceGender: elevenLabsVoice?.gender || '' } : {}) }),
        });
        if (!response.ok) {
          const failure = await response.json().catch(() => ({}));
          throw new Error([failure.error, failure.detail].filter(Boolean).join(' — ') || `Erreur vocale (${response.status}).`);
        }
        if (philosophyMode && response.headers.get('x-voice-profile') !== PHILOSOPHY_VOICE_PROFILE) {
          await response.body?.cancel();
          throw new Error('Le fournisseur n’a pas confirmé le profil philosophie. Aucun remplacement par une voix générique n’a été accepté.');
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
      const requestBoundedTrack = (text, provider = null) => synthesizeBoundedNarration(text, requestTrack, {
        maxSeconds: MAX_NARRATION_SEGMENT_SECONDS,
        provider,
        errorMessage: `Une phrase vocale dépasse ${MAX_NARRATION_SEGMENT_SECONDS} secondes même après plusieurs découpages. Modifiez cette phrase puis relancez la voix off.`,
        onSplit: ({ duration, pieces }) => {
          expectedSegments += pieces.length - 1;
          if (epoch === imageEpoch.current) setVoiceProgress(`Phrase de ${duration.toFixed(1)} s · découpage automatique pour rester sous ${MAX_NARRATION_SEGMENT_SECONDS} s`);
        },
        onComplete: () => {
          completed++;
          if (epoch === imageEpoch.current) setVoiceProgress(`${completed} / ${expectedSegments} phrases · maximum ${MAX_NARRATION_SEGMENT_SECONDS} s chacune`);
        },
      });
      // Resolve the compatible philosophy voice once, then keep that provider for every phrase.
      // Generic Google TTS is never used for philosophy, including cached phrases.
      tracks[0] = await requestBoundedTrack(groups[0], selectedVoiceProvider);
      generationProvider = tracks[0][0].provider;
      // Two bounded requests, never a request for every phrase at once.
      const worker = async () => {
        while (cursor < groups.length && !controller.signal.aborted) {
          const index = cursor++;
          const text = groups[index];
          tracks[index] = await requestBoundedTrack(text, generationProvider);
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
      const boundedTracks = tracks.flat();
      if (boundedTracks.some((track) => track.samples.length / track.sampleRate > MAX_NARRATION_SEGMENT_SECONDS)) {
        throw new Error(`Une piste vocale dépasse la limite stricte de ${MAX_NARRATION_SEGMENT_SECONDS} secondes. Relancez la génération.`);
      }
      let assembled = assembleSentenceAudio(boundedTracks, { provider: generationProvider });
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
      const providerLabel = voiceProviderOptions.find((option) => option.id === generationProvider)?.label || generationProvider;
      notify(`Voix off ${philosophyMode ? 'du profil philosophie ' : ''}prête avec ${providerLabel} · ${Math.round(assembled.duration)} s. Le montage suivra la durée réelle de la voix.`);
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

  async function importVoiceFile(file) {
    if (busy || !file) return;
    if (file.size > 500 * 1024 * 1024) return notify('Fichier trop volumineux (maximum 500 Mo). Choisissez une capture plus courte ou moins volumineuse.');
    let audioContext;
    setBusy(true, 'Importation de la voix off');
    setVoiceProgress('Lecture du fichier audio…');
    try {
      audioContext = new AudioContext({ sampleRate: 24000 });
      const decoded = await decodeImportedVoiceFile(file, audioContext, { onProgress: setVoiceProgress });
      const sampleRate = Math.min(24000, decoded.sampleRate);
      setVoiceProgress('Optimisation audio en mono…');
      await new Promise((resolve) => setTimeout(resolve, 0));
      const monoSamples = downmixAndResampleAudioBuffer(decoded, sampleRate);
      setVoiceProgress('Nettoyage et équilibrage de la voix…');
      await new Promise((resolve) => setTimeout(resolve, 0));
      const samples = prepareImportedVoiceAudio(monoSamples, sampleRate);
      const duration = samples.length / sampleRate;
      const spokenText = cleanNarration(script);
      const timeline = estimateNarrationTimeline(narrationGroups(spokenText), duration);
      setVoiceProgress('Préparation de la piste audio…');
      await new Promise((resolve) => setTimeout(resolve, 0));
      const blob = new Blob([encodeMonoWav(samples, sampleRate)], { type: 'audio/wav' });
      let archivedAudio = false;
      if (activeGenerationId.current) {
        try {
          await saveVoiceArchive(activeGenerationId.current, blob);
          archivedAudio = true;
        } catch (archiveError) {
          console.warn('[voice archive]', archiveError);
        }
      }
      imageEpoch.current += 1;
      const animeKey = animeIdentity(anime.title);
      const previouslyUsedImages = imageUseHistory[animeKey] || [];
      const generationSeed = previouslyUsedImages.length + generationHistory.filter((item) => animeIdentity(item.anime) === animeKey).length;
      const nextScenes = buildNarrationScenes(timeline, scenes, anime.title, { excludeImageUrls: previouslyUsedImages, seed: generationSeed, strictNarrationMatch: philosophyMode });
      const retainedVideoUrls = new Set(nextScenes.map((scene) => scene.videoUrl).filter(Boolean));
      for (const url of sceneVideoObjectUrls.current) {
        if (!retainedVideoUrls.has(url)) {
          URL.revokeObjectURL(url);
          sceneVideoObjectUrls.current.delete(url);
        }
      }
      setVoiceAudioUrl(URL.createObjectURL(blob));
      setVoiceTimeline(timeline);
      setVoicedScript(spokenText);
      setScenes(nextScenes);
      setVoiceValidated(false);
      setImagesValidated(false);
      setImageSearchDone(false);
      setVideoUrl('');
      setVideoTitle('');
      setThumbnailImages([]);
      setGeneratedVoiceProfile(requiredVoiceProfile);
      setVoiceReady(true);
      setVoiceArchiveSaved(archivedAudio);
      setVoicePlaying(false);
      setVoicePaused(false);
      setVoicePosition(0);
      setWizardStep('voice');
      notify(`Voix importée et préparée · ${Math.round(duration)} s. Les scènes sont réparties approximativement selon le script; vérifiez leur synchronisation.`);
    } catch (error) {
      notify(`Import de la voix impossible : ${error.message || 'format audio non pris en charge.'}`);
    } finally {
      if (audioContext && audioContext.state !== 'closed') await audioContext.close().catch(() => {});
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
    if (!voicePaused) {
      audio.currentTime = 0;
      setVoicePosition(0);
    }
    audio.play().then(() => setVoicePlaying(true)).catch(() => {
      setVoicePlaying(false);
      notify('Impossible de lire la voix off. Réessayez.');
    });
    setVoicePaused(false);
  }

  async function prepareMontage() {
    setBusy(true, 'Préparation du montage');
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
    const action = { id: `action-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, label: 'Recherche des images', status: 'running', startedAt: new Date().toISOString() };
    try { window.localStorage.setItem(ACTIVE_ACTION_STORAGE_KEY, JSON.stringify(action)); } catch {}
    setInterruptedAction(null);
    setImageSearchBusy(true);
    setImageSearchProgress(`Scène 1/${targets.length} · préparation`);
    try {
      await requestSceneImages(targets, diversify, diversify);
    } finally {
      if (epoch === imageEpoch.current) {
        setImageSearchBusy(false);
        setImageSearchProgress('');
      }
      try {
        const savedAction = JSON.parse(window.localStorage.getItem(ACTIVE_ACTION_STORAGE_KEY) || 'null');
        if (savedAction?.id === action.id) window.localStorage.removeItem(ACTIVE_ACTION_STORAGE_KEY);
      } catch {}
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
    notify(`Clip Sakugabooru #${clip.id} ajouté au plan ${id} · la licence n’a pas été vérifiée par FormPage.`);
  }

  function autoSelectSakugabooruClips(assignments) {
    const eligible = assignments.filter(({ sceneId }) => scenes.some((scene) => {
      if (String(scene.id) !== String(sceneId) || scene.videoLocked) return false;
      const empty = !scene.videoUrl && !scene.videoSource && !scene.videoClipId && !scene.videoFilename;
      const sakugabooruClip = scene.videoSource === 'sakugabooru' && Boolean(scene.videoClipId);
      return empty || sakugabooruClip;
    }));
    if (!eligible.length) return;
    const options = { replaceAutoAssigned: true, replaceSakugabooru: true };
    const prepared = autoAttachSakugabooruClips(scenes, eligible, (clip) => sakugabooruMediaProxyUrl(clip.videoUrl), options);
    if (!prepared.assignedSceneIds.length) return;
    setScenes((current) => autoAttachSakugabooruClips(current, eligible, (clip) => sakugabooruMediaProxyUrl(clip.videoUrl), options).scenes);
    setImagesValidated(false);
    setVideoUrl('');
    const count = prepared.assignedSceneIds.length;
    notify(`${count} clip${count > 1 ? 's' : ''} distinct${count > 1 ? 's' : ''} attribué${count > 1 ? 's' : ''} ou actualisé${count > 1 ? 's' : ''} automatiquement sur ${count} plan${count > 1 ? 's' : ''}. Droits Sakugabooru non vérifiés.`);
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
    if (philosophyMode && generatedVoiceProfile !== PHILOSOPHY_VOICE_PROFILE) return notify('Régénérez la voix du profil philosophie avant le rendu.');
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return notify('Ce navigateur ne peut pas exporter la vidéo. Utilisez Chrome ou Edge.');
    let audioContext;
    let audioSource;
    let musicSource;
    let musicGain;
    let stream;
    let recorder;
    let animationFrame;
    let localRenderClock;
    let stopTimer;
    let watchdogTimer;
    let musicUnavailable = false;
    let loadedVisuals = [];
    setRenderingVideo(true);
    setRenderingKind('local');
    const localVersionId = `${activeGenerationId.current || 'render'}:local:${Date.now()}`;
    addTaskLog('Rendu local · encodage vidéo', 'running', { message: 'Chargement des clips, de la voix off et préparation de la vidéo…' }, localVersionId);
    notify('Rendu local lancé. Vous pouvez changer d’onglet ; le moteur continue à produire les frames en arrière-plan.');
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
      // The selected duration is an estimate for script generation; the final
      // film follows the measured voice track and never pads it with silence.
      const renderDuration = audioBuffer.duration;
      // When every storyboard scene has its own clip, preserve the exact
      // scene-to-clip mapping. The sequential playlist is only a fallback
      // for legacy projects that do not have a complete scene storyboard.
      const storyboardUsesSceneVideos = shouldUseStoryboardSceneVideos(loadedVisuals);
      for (const visual of loadedVisuals) if (visual?.kind === 'video') configureOneShotSceneVideo(visual.media);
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
      const mimeType = [
        'video/mp4;codecs=avc1,mp4a',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ].find((type) => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error('Ce navigateur ne prend pas en charge un format vidéo exportable.');
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4000000, audioBitsPerSecond: 128000 });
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
        return unchangedMediaTimeSamples >= 12;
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
          configureOneShotSceneVideo(nextMedia);
          if (Number(nextMedia.currentTime) > 0.05 || nextMedia.ended) { try { nextMedia.currentTime = 0; } catch {} }
          nextMedia.muted = true;
          nextMedia.playbackRate = adjustedPlaybackRate;
          lastFrameMediaTime = Number.NaN;
          lastFrameProbeAt = 0;
          activeClipStartedAt = performance.now();
          unchangedMediaTimeSamples = 0;
          activeClipIndex = clip.index;
          activeClipEndAt = seconds + Math.max(0.05, shotDuration);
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
              configureOneShotSceneVideo(media);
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
        // The audio clock drives every cut. A Worker keeps requesting explicit
        // canvas frames when this tab is hidden instead of pausing the render.
        draw(Math.max(0, audioContext.currentTime - started));
      };
      localRenderClock = createLocalRenderClock({ onTick: animate, intervalMs: 1000 / 30 });
      localRenderClock.start();
      let watchdogRemainingMs = (renderAudioBuffer.duration + 15) * 1000;
      let watchdogStartedAt = 0;
      let rejectRenderWatchdog;
      const armRenderWatchdog = () => {
        if (watchdogTimer || !rejectRenderWatchdog) return;
        watchdogStartedAt = performance.now();
        watchdogTimer = window.setTimeout(() => {
          watchdogTimer = null;
          watchdogRemainingMs = 0;
          rejectRenderWatchdog(new Error('Le rendu vidéo a dépassé le délai de sécurité. Vérifiez que la voix se termine correctement puis réessayez.'));
        }, watchdogRemainingMs);
      };
      const renderWatchdog = new Promise((_, reject) => {
        rejectRenderWatchdog = reject;
        armRenderWatchdog();
      });
      animate();
      const blob = await Promise.race([videoReady, renderWatchdog]);
      if (watchdogTimer) { window.clearTimeout(watchdogTimer); watchdogTimer = null; }
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      setRenderedVideo(blob, '', 'local', localVersionId);
      const renderedTitle = String(analysis.suggestedTitle || '').trim() || fallbackVideoTitle(anime.title);
      setVideoTitle(renderedTitle);
      const archiveId = activeGenerationId.current;
      if (archiveId) {
        try {
          await saveVideoArchive(localVersionId, blob);
          setGenerationHistory((current) => current.map((entry) => entry.id === archiveId ? { ...entry, hasVideo: true, renderedAt: new Date().toISOString(), videoTitle: renderedTitle, videoSize: blob.size, renderVersions: [{ id: localVersionId, kind: 'local', status: 'completed', createdAt: new Date().toISOString(), videoTitle: renderedTitle, videoSize: blob.size, mimeType: blob.type || mimeType }, ...(entry.renderVersions || [])].slice(0, 20) } : entry));
          setHistoryVideoUrls((current) => ({ ...current, [localVersionId]: URL.createObjectURL(blob) }));
          addTaskLog('Rendu local · terminé', 'completed', { size: blob.size }, localVersionId);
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
      addTaskLog('Rendu local · échec', 'error', { message: error.message || 'vérifiez les images et réessayez.' }, localVersionId);
      notify(`Rendu impossible : ${error.message || 'vérifiez les images et réessayez.'}`);
    } finally {
      setRenderingKind('');
      if (animationFrame) cancelAnimationFrame(animationFrame);
      localRenderClock?.stop();
      if (stopTimer) window.clearTimeout(stopTimer);
      if (watchdogTimer) window.clearTimeout(watchdogTimer);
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
    const payload = { project: 'FormPage', contentMode, contentIdentity: isGeneralMode ? 'Enseignement général · anime variés en illustration' : anime.title, query, createdAt: new Date().toISOString(), requestedDurationSeconds: targetDurationSeconds, suggestedTitle: analysis.suggestedTitle || fallbackVideoTitle(anime.title), sources: selectedSources, analysis, script, scenes, voice: { mode: providers.voice ? 'provider-ready' : 'browser-preview', durationEstimateSeconds: Math.round(wordCount / (DEFAULT_NARRATION_WPM / 60)), profile: requiredVoiceProfile }, musicVolume: renderMusicVolume, providers };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    void downloadFile(blob, 'forumforge-production-pack.json');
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

  async function loadHistoryRenderVersion(versionId) {
    if (!versionId || historyVideoUrls[versionId]) return;
    const blob = await loadVideoArchive(versionId).catch(() => null);
    if (!blob?.size) return notify('Cette version vidéo n’est plus disponible sur cet appareil.');
    setHistoryVideoUrls((current) => current[versionId] ? current : { ...current, [versionId]: URL.createObjectURL(blob) });
  }

  async function restoreGeneration(entry, { readOnly = true } = {}) {
    if (historyRestoreId) return;
    const restoreRequest = historyRestoreRequest.current + 1;
    historyRestoreRequest.current = restoreRequest;
    setHistoryRestoreId(entry.id);
    try {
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
    let thumbnailBlob = null;
    const savedVersions = Array.isArray(entry.renderVersions) ? entry.renderVersions.filter((version) => version?.status === 'completed' && version.id) : [];
    const primarySavedVersion = savedVersions[0] || null;
    [voiceBlob, videoBlob, thumbnailBlob] = await Promise.all([
      !refreshPhilosophyMedia && snapshot.voiceArchiveSaved ? loadVoiceArchive(entry.id).catch(() => null) : Promise.resolve(null),
      !refreshPhilosophyMedia && entry.hasVideo ? loadVideoArchive(primarySavedVersion?.id || entry.id).catch(() => null) : Promise.resolve(null),
      !refreshPhilosophyMedia && entry.hasVideo ? loadVideoArchive(`thumbnail:${entry.id}`).catch(() => null) : Promise.resolve(null),
    ]);
    if (restoreRequest !== historyRestoreRequest.current || restoreEpoch !== imageEpoch.current) return;
    activeGenerationId.current = entry.id;
    setHistoryReadOnly(readOnly);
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
    setVoiceProvider(snapshot.voiceProvider == null ? 'google-translate-free' : normalizeVoiceProviderPreference(snapshot.voiceProvider));
    releaseSceneVideoUrls();
    const scenesToRestore = snapshot.scenes.length ? snapshot.scenes : SCENES.map(resetSceneImage);
    const restoredScenes = preserveSceneImages(scenesToRestore.map((scene) => {
      const legacySafe = restoreSceneImage(safeSceneVideo(scene), animeTitle);
      delete legacySafe.youtubeSuggestions;
      delete legacySafe.youtubeSearchStatus;
      return refreshPhilosophyMedia ? clearSceneVideo(legacySafe) : legacySafe;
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
    const restoredVersionUrls = primarySavedVersion && restoredVideoUrl ? { [primarySavedVersion.id]: restoredVideoUrl } : {};
    setHistoryVideoUrls(restoredVersionUrls);
    if (videoBlob?.size) setRenderedVideo(videoBlob, restoredVideoUrl, primarySavedVersion?.kind || 'local', primarySavedVersion?.id || ''); else { setVideoUrl(''); setVideoRenderKind(''); setVideoRenderVersionId(''); }
    const restoredTitle = snapshot.videoTitle || entry.videoTitle || entry.suggestedTitle || fallbackVideoTitle(animeTitle);
    setVideoTitle(restoredTitle);
    setYoutubeKit(snapshot.youtubeKit || { status: 'idle', titles: [], description: '', tags: [], error: '' });
    setThumbnailSources(snapshot.thumbnailSources || []);
    setThumbnailFrameIndex(Number(snapshot.thumbnailFrameIndex) || 0);
    if (thumbnailFiles.pngUrl?.startsWith('blob:')) URL.revokeObjectURL(thumbnailFiles.pngUrl);
    if (thumbnailBlob?.size) setThumbnailFiles({ svgUrl: '', pngUrl: URL.createObjectURL(thumbnailBlob) });
    else setThumbnailFiles({ svgUrl: '', pngUrl: '' });
    setThumbnailImages([]);
    setRenderedMusicVolume(snapshot.renderedMusicVolume);
    setMusicVolume(snapshot.musicVolume);
    setSourceSearchStarted(true);
    const restoredStep = refreshPhilosophyMedia ? (snapshot.scriptValidated ? 'voice' : 'script') : snapshot.wizardStep || 'script';
    setWizardStep(restoredStep);
    setHistoryProjectOpen(readOnly);
    setView(readOnly ? 'history' : 'studio');
    requestAnimationFrame(() => document.getElementById(`production-step-${restoredStep}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    if (refreshPhilosophyMedia) notify('Ancien projet philosophie restauré. Régénérez la voix du profil philosophie et les plans liés au texte ; les anciennes pistes restent dans l’archive mais ne sont pas réutilisées.');
    else if (!snapshot.version) notify('Ancien projet restauré · les étapes non archivées peuvent être reprises depuis la fiche.');
    else if (snapshot.voiceReady && !voiceBlob?.size) notify('Fiche restaurée. La piste audio n’est plus disponible localement; vous pouvez régénérer la voix.');
    else if (snapshot.scenes.some((scene) => scene.videoFilename || scene.videoUrl)) notify('Projet restauré. Les clips sources ne sont pas archivés : réimportez-les pour retrouver le montage animé.');
    else if (entry.hasVideo && !videoBlob?.size) notify('Fiche restaurée. Le rendu vidéo n’est plus disponible dans l’archive locale.');
    else notify('Projet restauré avec ses étapes, ses scènes et ses médias archivés.');
    if (restoreRequest === historyRestoreRequest.current) setHistoryRestoreId('');
  } catch (error) {
    if (restoreRequest === historyRestoreRequest.current) {
      setHistoryRestoreId('');
      notify(error?.message || 'Impossible d’ouvrir ce projet archivé.');
    }
  }
  }

  async function refreshArticleList({ silent = false, background = false } = {}) {
    const animeTitle = anime.title.trim();
    const requestEpoch = sourceSearchEpoch.current;
    if (sourceRefreshLock.current === requestEpoch) return;
    sourceRefreshLock.current = requestEpoch;
    if (background) setSourceRefreshing(true);
    else setBusy(true, 'Recherche des suggestions');
    try {
      const response = await fetch('/api/search', {
        method: 'POST', signal: AbortSignal.timeout(45_000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isGeneralMode ? { mode: 'philosophy', query: query || 'philosophie développement personnel réflexion' } : { query: query || `${animeTitle} anime article`, anime: animeTitle }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Recherche d’articles impossible.');
      if (requestEpoch !== sourceSearchEpoch.current) return;
      setSourceProviderMode(data.mode || (data.warning ? 'fallback' : 'tavily'));
      const fresh = sortArticleResults(isGeneralMode ? (Array.isArray(data.sources) ? data.sources : []) : selectAnimeSources(Array.isArray(data.sources) ? data.sources : [], animeTitle)).slice(0, ARTICLE_RESULT_LIMIT);
      const retainedTavily = background && sourceProviderMode === 'tavily'
        ? sources.filter((source) => !isDefaultArticleSource(source))
        : [];
      const combined = sortArticleResults([...fresh, ...retainedTavily]);
      const seenUrls = new Set();
      const unique = combined.filter((source) => {
        let key = source.url || source.id;
        try { const url = new URL(source.url); url.hash = ''; url.search = ''; key = url.href.toLocaleLowerCase(); } catch {}
        if (seenUrls.has(key)) return false;
        seenUrls.add(key);
        return true;
      }).slice(0, ARTICLE_RESULT_LIMIT);
      if (unique.length || !background || !sources.length) {
        const nextSources = unique.length ? unique : DEFAULT_ARTICLE_SOURCES;
        setSources(nextSources);
        setSelectedIds(new Set(nextSources.map((source) => source.id)));
      }
      if (!background) setSourcePage(1);
      setThemePage(1);
      const updatedAt = data.updatedAt || new Date().toISOString();
      setSourceUpdatedAt(updatedAt);
      const displayedCount = data.mode === 'tavily' ? unique.filter((source) => !isDefaultArticleSource(source)).length : 0;
      const updatedLabel = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(updatedAt));
      setSourceStatus(displayedCount
        ? `${displayedCount} proposition${displayedCount > 1 ? 's' : ''} Tavily · actualisé le ${updatedLabel}${data.warning ? ` · ${data.warning}` : ''}`
        : data.warning || 'Aucune proposition Tavily disponible pour le moment. Les propositions fixes restent affichées dessous.');
      if (!silent) notify(displayedCount ? `Recherche terminée · ${displayedCount} réflexion${displayedCount > 1 ? 's' : ''} Tavily affichée${displayedCount > 1 ? 's' : ''}.` : data.warning || 'Aucune proposition Tavily pertinente trouvée. Vous pouvez relancer la recherche.');
    } catch (error) {
      if (requestEpoch === sourceSearchEpoch.current) {
        const keptSources = background && sourceProviderMode === 'tavily' && sources.some((source) => !isDefaultArticleSource(source));
        if (!keptSources) {
          if (!background) {
            setSources(DEFAULT_ARTICLE_SOURCES);
            setSelectedIds(new Set(DEFAULT_ARTICLE_SOURCES.map((source) => source.id)));
          }
          setSourceProviderMode('error');
        }
        setSourceStatus(keptSources ? `Actualisation Tavily impossible · ${sources.filter((source) => !isDefaultArticleSource(source)).length} propositions précédentes conservées.` : 'Recherche Tavily impossible. Les propositions fixes restent disponibles dessous.');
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
    setSourceStatus('Recherche de nouveaux articles…');
    setSourceSearchStarted(true);
    await refreshArticleList();
  }

  async function makeScript(source, promptText = promptDraft, durationSeconds = targetDurationSeconds) {
    const epoch = imageEpoch.current;
    if (!source) return notify('Choisissez une réflexion pour générer le script.', { failure: true });
    setEditorialTheme('');
    setBusy(true, 'Génération du script');
    const generatedAnime = 'Anime mixte';
    const entryBase = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
      anime: generatedAnime,
      contentMode: 'general',
      editorialTheme: '',
      query,
      sourceTitle: source.title,
      sourceUrl: source.url,
      suggestedTitle: fallbackVideoTitle(generatedAnime),
      durationSeconds,
    };
    try {
      const { job, result } = await runBackgroundScript({ sources: [source], prompt: promptText, anime: '', contentMode: 'general', durationSeconds }, {
        flow: 'script', entry: entryBase, selectedIds: [source.id], articleContext: `${source.title || ''}\n${source.excerpt || ''}`.trim(),
      });
      if (epoch !== imageEpoch.current) return;
      if (job?.id) removeBackgroundJob(job.id);
      setSelectedIds(new Set([source.id]));
      setAnalysis(result.analysis || DEMO_ANALYSIS);
      const generatedScript = cleanNarration(result.analysis?.script || DEMO_ANALYSIS.script);
      editScript(generatedScript);
      setArticleImages([]);
      setArticleContext(`${source.title || ''}\n${source.excerpt || ''}`.trim());
      setScriptReady(true);
      const entry = {
        ...entryBase,
        angle: result.analysis?.angle || '',
        script: generatedScript,
        suggestedTitle: result.analysis?.suggestedTitle || fallbackVideoTitle(generatedAnime),
      };
      activeGenerationId.current = entry.id;
      setGenerationHistory((current) => [entry, ...current].slice(0, 15));
    } catch (error) {
      if (epoch === imageEpoch.current) {
        setScriptReady(false);
        notify(error.message || 'Génération du script impossible pour cet article.', { failure: true });
      }
    } finally {
      setBusy(false);
    }
  }

  async function makeThematicScript(theme, promptText = promptDraft, durationSeconds = targetDurationSeconds) {
    const selectedTheme = findPersonalGrowthTheme(theme?.id);
    const epoch = imageEpoch.current;
    if (!selectedTheme) return notify('Ce sujet de développement personnel n’est pas reconnu.', { failure: true });
    setEditorialTheme(selectedTheme.id);
    setSelectedIds(new Set());
    setArticleImages([]);
    setArticleContext('');
    setBusy(true, 'Génération du script');
    notify('Génération d’une réflexion originale · constat, cause, principe, méthode, limites et défi final');
    const generatedAnime = isGeneralMode ? 'Anime mixte' : anime.title.trim();
    const entryBase = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
      anime: generatedAnime,
      contentMode,
      query: `${generatedAnime} — ${selectedTheme.title}`,
      sourceTitle: '',
      sourceUrl: '',
      editorialTheme: selectedTheme.id,
      editorialThemeTitle: selectedTheme.title,
      suggestedTitle: fallbackVideoTitle(isGeneralMode ? 'anime' : anime.title),
      durationSeconds,
    };
    try {
      const { job, result } = await runBackgroundScript({ sources: [], prompt: promptText, anime: isGeneralMode ? '' : anime.title.trim(), contentMode, editorialTheme: selectedTheme.id, durationSeconds }, {
        flow: 'script', entry: entryBase, selectedIds: [], articleContext: '', editorialTheme: selectedTheme.id, contentMode,
      });
      if (epoch !== imageEpoch.current) return;
      if (job?.id) removeBackgroundJob(job.id);
      const generatedScript = cleanNarration(result.analysis?.script || '');
      if (!generatedScript) throw new Error('Le fournisseur IA n’a pas renvoyé de narration exploitable.');
      setSelectedIds(new Set());
      setAnalysis(result.analysis);
      editScript(generatedScript);
      setScriptReady(true);
      setSourceSearchStarted(true);
      const entry = {
        ...entryBase,
        angle: result.analysis?.angle || '',
        script: generatedScript,
        suggestedTitle: result.analysis?.suggestedTitle || fallbackVideoTitle(isGeneralMode ? 'anime' : anime.title),
      };
      activeGenerationId.current = entry.id;
      setGenerationHistory((current) => [entry, ...current].slice(0, 15));
      notify('Réflexion générée · sans musique et plans associés phrase par phrase.');
    } catch (error) {
      if (epoch === imageEpoch.current) {
        setScriptReady(false);
        notify(error.message || 'Génération de la réflexion impossible.', { failure: true });
      }
    } finally {
      setBusy(false);
    }
  }
  async function makeCustomScript(promptText, durationSeconds = targetDurationSeconds) {
    const epoch = imageEpoch.current;
    if (!String(promptText || '').trim()) return notify('Écrivez un prompt pour générer le script.', { failure: true });
    setEditorialTheme('');
    setSelectedIds(new Set());
    setArticleImages([]);
    setArticleContext('');
    setBusy(true, 'Génération du script');
    const generatedAnime = 'Anime mixte';
    const entryBase = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
      anime: generatedAnime,
      contentMode: 'general',
      editorialTheme: '',
      query: `${generatedAnime} — ${String(promptText).trim().slice(0, 120)}`,
      sourceTitle: String(promptText).trim().slice(0, 160),
      sourceUrl: '',
      suggestedTitle: fallbackVideoTitle(generatedAnime),
      durationSeconds,
    };
    try {
      const { job, result } = await runBackgroundScript({ sources: [], prompt: promptText, anime: '', contentMode: 'general', durationSeconds }, {
        flow: 'script', entry: entryBase, selectedIds: [], articleContext: '', editorialTheme: '', contentMode: 'general',
      });
      if (epoch !== imageEpoch.current) return;
      if (job?.id) removeBackgroundJob(job.id);
      const generatedScript = cleanNarration(result.analysis?.script || '');
      if (!generatedScript) throw new Error('Le fournisseur IA n’a pas renvoyé de narration exploitable.');
      setAnalysis(result.analysis);
      editScript(generatedScript);
      setScriptReady(true);
      setSourceSearchStarted(true);
      const entry = {
        ...entryBase,
        angle: result.analysis?.angle || '',
        script: generatedScript,
        suggestedTitle: result.analysis?.suggestedTitle || fallbackVideoTitle(generatedAnime),
      };
      activeGenerationId.current = entry.id;
      setGenerationHistory((current) => [entry, ...current].slice(0, 15));
      notify('Script généré à partir de votre prompt.');
    } catch (error) {
      if (epoch === imageEpoch.current) {
        setScriptReady(false);
        notify(error.message || 'Génération du script impossible.', { failure: true });
      }
    } finally {
      setBusy(false);
    }
  }
  function generatePendingPrompt() {
    if (!pendingPrompt && !promptDraft.trim()) return notify('Écrivez un prompt ou choisissez une suggestion.', { failure: true });
    const minutes = Number(promptDurationMinutes);
    if (!Number.isFinite(minutes) || minutes < 0.5 || minutes > 5) return notify('Choisissez une durée comprise entre 0,5 et 5 minutes dans Paramètres.', { failure: true });
    const durationSeconds = Math.round(minutes * 60);
    setTargetDurationSeconds(durationSeconds);
    if (!pendingPrompt) return void makeCustomScript(promptDraft, durationSeconds);
    if (pendingPrompt.type === 'article') return void makeScript(pendingPrompt.source, promptDraft, durationSeconds);
    return void makeThematicScript(pendingPrompt.theme, promptDraft, durationSeconds);
  }

  if (view === 'crm') return <div className="wizard-shell workspace-shell">
    <AppNavigation view={view} onNavigate={navigateTo}/><SplashScreen visible={showSplash}/>
    <header className="wizard-header"><div className="brand"><img className="brand-icon autopod-brand-icon" src="/branding/autopod-icon.svg" alt="" aria-hidden="true" /><strong>FormPage</strong></div><button type="button" className="back-link" onClick={() => navigateTo('studio')}>← Accueil</button></header>
    <ArticleSuggestions sources={orderedSources} sourceStatus={sourceStatus} sourceRefreshing={sourceRefreshing} sourceProviderMode={sourceProviderMode} busy={busy} onRefresh={() => void refreshArticleList({ background: true })} onSelectPrompt={selectSuggestionPrompt}/>
    {toast && <div className="toast toast-error" role="alert">{toast}</div>}
  </div>;
  if (view === 'settings') return <div className="wizard-shell workspace-shell">
    <AppNavigation view={view} onNavigate={navigateTo}/><SplashScreen visible={showSplash}/>
    <header className="wizard-header"><div className="brand"><img className="brand-icon autopod-brand-icon" src="/branding/autopod-icon.svg" alt="" aria-hidden="true" /><strong>FormPage</strong></div><div className="wizard-header-actions"><button type="button" className="back-link" onClick={() => navigateTo('studio')}><Icon name="arrow" size={15}/> Accueil</button></div></header>
    <main className={`settings-page ${settingsSection ? 'settings-page-detail' : ''}`}>
      {settingsSection && <button type="button" className="settings-submenu-back" onClick={() => setSettingsSection('')}>&lt; Retour</button>}
      {!settingsSection ? <>
        <nav className="settings-menu" aria-label="Sous-menus des paramètres">
          <button type="button" className="settings-entry" onClick={() => setSettingsSection('scriptVoice')}>
            <span className="settings-entry-icon"><Icon name="activity" size={19}/></span><span className="settings-entry-text"><strong>Script et voix off</strong><span>Régler la durée cible et le modèle vocal des prochains projets.</span></span><span className="settings-entry-meta">{Number(promptDurationMinutes) >= 0.5 && Number(promptDurationMinutes) <= 5 ? `${Number(promptDurationMinutes).toLocaleString('fr-FR')} min` : 'À régler'}<Icon name="arrow" size={15}/></span>
          </button>
          <button type="button" className="settings-entry" onClick={() => setSettingsSection('logs')}>
            <span className="settings-entry-icon"><Icon name="list" size={19}/></span><span className="settings-entry-text"><strong>Journal des logs</strong><span>Consulter, copier ou effacer les événements de diagnostic.</span></span><span className="settings-entry-meta">{debugLogs.length}<Icon name="arrow" size={15}/></span>
          </button>
          <button type="button" className="settings-entry" onClick={() => setSettingsSection('tasks')}>
            <span className="settings-entry-icon"><Icon name="activity" size={19}/></span><span className="settings-entry-text"><strong>Activité des tâches</strong><span>Suivre les recherches, générations et rendus récents.</span></span><span className="settings-entry-meta">{taskLogs.length}<Icon name="arrow" size={15}/></span>
          </button>
          <button type="button" className="settings-entry" onClick={() => { setPushSettingsMessage(''); setSettingsSection('notifications'); }}>
            <span className="settings-entry-icon"><Icon name="bell" size={19}/></span><span className="settings-entry-text"><strong>Notifications</strong><span>Être informé des étapes du rendu même app fermée.</span></span><span className="settings-entry-meta">{pushSettings.enabled ? 'Actives' : 'À régler'}<Icon name="arrow" size={15}/></span>
          </button>
          <button type="button" className="settings-entry" onClick={() => setSettingsSection('data')}>
            <span className="settings-entry-icon"><Icon name="database" size={19}/></span><span className="settings-entry-text"><strong>Données locales</strong><span>Voir ce qui est conservé dans votre navigateur.</span></span><span className="settings-entry-meta"><Icon name="arrow" size={15}/></span>
          </button>
          <button type="button" className="settings-entry" onClick={() => setSettingsSection('info')}>
            <span className="settings-entry-icon"><Icon name="list" size={19}/></span><span className="settings-entry-text"><strong>Infos et utilisation</strong><span>Guide rapide pour préparer et retrouver une vidéo.</span></span><span className="settings-entry-meta"><Icon name="arrow" size={15}/></span>
          </button>
        </nav>
      </> : settingsSection === 'scriptVoice' ? <>
        <div className="settings-detail-heading"><h1>Script et voix off</h1><p>Réglez la durée cible du script et choisissez la méthode vocale par défaut de vos prochains projets.</p></div>
        <section className="settings-duration-control settings-default-voice" aria-label="Réglage de la voix par défaut">
          <label htmlFor="settings-default-voice">Méthode vocale par défaut</label>
          <select id="settings-default-voice" style={{ boxSizing: 'border-box', width: '100%', minHeight: 46, padding: '10px 12px', background: '#111114', border: '1px solid var(--line)', color: 'var(--text)', font: '14px var(--body)' }} value={defaultVoiceProvider} onChange={(event) => {
            const nextProvider = event.target.value;
            if (!isKnownVoiceProvider(nextProvider)) return;
            setDefaultVoiceProvider(nextProvider);
            if (!scriptReady && !activeGenerationId.current) {
              setVoiceProvider(resolveVoiceProviderForProject(nextProvider, { contentMode, editorialTheme }, elevenLabsVoices));
            }
          }}>
            {voiceProviderOptions.map((option) => {
              const groqVoice = option.id.startsWith('groq-orpheus-') ? option.id.split('-').at(-1) : '';
              const femaleGroqVoice = ['autumn', 'diana', 'hannah'].includes(groqVoice);
              const elevenLabsVoice = option.id.startsWith('elevenlabs:');
              const masculineElevenLabs = ['male', 'masculine'].includes(option.elevenLabsGender);
              const disabled = (groqVoice && (!providers.groq || (philosophyMode && femaleGroqVoice))) || (elevenLabsVoice && (!providers.elevenlabs || (philosophyMode && !masculineElevenLabs)));
              const suffix = groqVoice && !providers.groq ? ' · clé GROQ_API_KEY requise' : philosophyMode && femaleGroqVoice ? ' · voix féminine incompatible avec philosophie' : elevenLabsVoice && !providers.elevenlabs ? ' · clé API ElevenLabs à configurer' : elevenLabsVoice && philosophyMode && !masculineElevenLabs ? ' · voix masculine requise en philosophie' : '';
              return <option value={option.id} key={option.id} disabled={Boolean(disabled)}>{option.label}{suffix}</option>;
            })}
            {defaultVoiceProvider.startsWith('elevenlabs:') && !voiceProviderOptions.some((option) => option.id === defaultVoiceProvider) && <option value={defaultVoiceProvider}>ElevenLabs · voix mémorisée</option>}
          </select>
          <p>Ce choix est mémorisé dans ce navigateur et s’applique aux prochains projets. Le projet déjà commencé conserve son propre choix vocal; vous pouvez toujours le changer dans son étape « Voix off ».</p>
          {defaultVoiceProvider === 'imported-file' && <p>La méthode « Voix importée » sera appliquée aux prochains projets. Choisissez un nouvel enregistrement adapté à chaque script.</p>}
          {defaultVoiceProvider !== 'imported-file' && <p>« Automatique » essaie les fournisseurs configurés avec repli. Le moteur retenu est conservé pour toutes les phrases d’une même narration afin d’éviter les changements de voix en cours de projet.</p>}
        </section>
        <section className="settings-duration-control" aria-label="Réglage de durée des scripts">
          <label htmlFor="settings-script-duration">Durée souhaitée</label>
          <div className="settings-duration-input-wrap"><input id="settings-script-duration" type="number" min="0.5" max="5" step="0.1" inputMode="decimal" value={promptDurationMinutes} onChange={(event) => { const value = event.target.value; setPromptDurationMinutes(value); const minutes = Number(value); if (Number.isFinite(minutes) && minutes >= 0.5 && minutes <= 5) setTargetDurationSeconds(Math.round(minutes * 60)); }} /><span>minutes</span></div>
          <p>Choisissez une valeur entre 0,5 et 5 minutes. Elle sera mémorisée dans ce navigateur et préremplira les prochaines générations.</p>
          {Number.isFinite(Number(promptDurationMinutes)) && Number(promptDurationMinutes) >= 0.5 && Number(promptDurationMinutes) <= 5 && <small>Durée sélectionnée : {Number(promptDurationMinutes).toLocaleString('fr-FR')} min · {Math.round(Number(promptDurationMinutes) * 60)} s</small>}
        </section>
      </> : settingsSection === 'notifications' ? <section className="settings-notifications-panel" aria-label="Réglages des notifications">
        <div className="settings-detail-heading"><h1>Notifications</h1><p>Choisissez les événements de rendu serveur à recevoir sur cet appareil.</p></div>
        {isIOSDevice && !isHomeScreenApp && <p className="settings-notification-notice">Sur iPhone, ajoutez d’abord ForumForge à l’écran d’accueil via Partager → Sur l’écran d’accueil, puis ouvrez l’app depuis son icône pour autoriser les notifications.</p>}
        {!supportsPushNotifications && <p className="settings-notification-notice">Ce navigateur ne prend pas en charge les notifications push. Essayez ForumForge depuis un navigateur compatible et sécurisé.</p>}
        {supportsPushNotifications && Notification.permission === 'denied' && <p className="settings-notification-notice">Les notifications sont bloquées dans les réglages de cet appareil. Autorisez-les pour ForumForge, puis réessayez.</p>}
        <button type="button" className={pushSettings.enabled ? 'secondary-action settings-notification-toggle' : 'main-action settings-notification-toggle'} onClick={pushSettings.enabled ? deactivatePushNotifications : activatePushNotifications} disabled={pushSettingsBusy || !supportsPushNotifications}>{pushSettingsBusy ? 'Mise à jour…' : pushSettings.enabled ? 'Désactiver les notifications' : 'Activer les notifications'}</button>
        {pushSettings.enabled && <p className="settings-notification-note">L’activation est mémorisée sur cet appareil et reste active après fermeture de la PWA.</p>}
        <button type="button" className="secondary-action settings-notification-test" onClick={() => void testPushNotification()} disabled={pushSettingsBusy || !pushNotificationsReady}>{pushSettingsBusy ? 'Test en cours…' : 'Tester une notification'}</button>
        {!pushNotificationsReady && <p className="settings-notification-note">Activez les notifications sur cet appareil pour lancer le test push serveur.</p>}
        {pushSettings.enabled && <div className="settings-notification-options" aria-label="Événements à notifier">
          <label><span><strong>Étapes importantes</strong><small>Démarrage du rendu et paliers d’avancement</small></span><input type="checkbox" checked={pushSettings.progress} onChange={(event) => changePushPreference('progress', event.target.checked)} disabled={pushSettingsBusy}/></label>
          <label><span><strong>Rendu terminé</strong><small>Recevoir un message quand la vidéo est prête</small></span><input type="checkbox" checked={pushSettings.completed} onChange={(event) => changePushPreference('completed', event.target.checked)} disabled={pushSettingsBusy}/></label>
          <label><span><strong>Échec du rendu</strong><small>Être prévenu si le traitement échoue</small></span><input type="checkbox" checked={pushSettings.failed} onChange={(event) => changePushPreference('failed', event.target.checked)} disabled={pushSettingsBusy}/></label>
        </div>}
        <p className="settings-notification-note">Le suivi quand l’app est fermée concerne le rendu lancé sur GitHub Actions. Les étapes qui s’exécutent dans le navigateur doivent rester ouvertes jusqu’à leur envoi au serveur.</p>
        {pushSettingsMessage && <p className="settings-notification-status" role="status">{pushSettingsMessage}</p>}
      </section> : settingsSection === 'logs' ? <section className="settings-logs-panel" aria-label="Journal des logs">
        <div className="settings-detail-heading"><h1>Journal des logs</h1><p>Ces événements aident à comprendre les erreurs de génération.</p><div className="logs-actions"><button type="button" className="main-action" onClick={copyDebugLogs} disabled={!debugLogs.length}>{debugLogsCopied ? 'Copié' : 'Copier les logs'}</button><button type="button" className="secondary-action" onClick={clearDebugLogs} disabled={!debugLogs.length}>Effacer</button></div></div>
        {!debugLogs.length ? <section className="logs-empty"><Icon name="list" size={28}/><h2>Aucun événement pour le moment</h2><p>Les prochains événements de diagnostic apparaîtront ici.</p></section> : <section className="logs-list" aria-label="Événements de diagnostic">{[...debugLogs].reverse().map((entry) => <article className={`log-entry log-${entry.level}`} key={entry.id}><div className="log-entry-top"><span className="log-level">{entry.level.toUpperCase()}</span><time dateTime={entry.at}>{new Date(entry.at).toLocaleString('fr-FR')}</time><b>{entry.event}</b></div><pre>{JSON.stringify(entry.details || {}, null, 2)}</pre></article>)}</section>}
      </section> : settingsSection === 'tasks' ? <>
        <div className="settings-detail-heading"><h1>Activité des tâches</h1><p>Les tâches les plus récentes, avec leur état et leurs détails. Cliquez ou touchez une activité pour la copier individuellement.</p><div className="logs-actions"><button type="button" className="main-action" onClick={copyTaskLogs} disabled={!taskLogs.length}>{taskLogsCopied ? 'Copié' : 'Copier les activités'}</button></div></div>
        {!taskLogs.length ? <section className="logs-empty"><Icon name="activity" size={28}/><h2>Aucune tâche récente</h2><p>Les tâches apparaîtront ici lorsqu’une recherche ou une génération sera lancée.</p></section> : <section className="settings-activity-list" aria-label="Activité récente">{taskLogs.map((task) => <article className="settings-activity-entry" key={task.id} role="button" tabIndex={0} aria-label={`Copier l’activité ${task.label}`} title="Cliquer pour copier cette activité" onClick={() => void copyTaskActivity(task)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); void copyTaskActivity(task); } }}><div className="settings-activity-top"><Icon name="activity" size={17}/><div><strong>{task.label}</strong><time dateTime={task.at}>{task.at ? new Date(task.at).toLocaleString('fr-FR') : 'Date inconnue'}</time></div><span className={`settings-task-status task-${task.status}`}>{task.status === 'running' ? 'En cours' : task.status === 'completed' ? 'Terminé' : task.status === 'failed' || task.status === 'error' ? 'Échec' : task.status}</span></div>{task.details && Object.keys(task.details).length > 0 && <pre>{JSON.stringify(task.details, null, 2)}</pre>}{copiedTaskActivityId === task.id && <div className="settings-activity-copy-footer"><span className="settings-task-copy-success" role="status">Copié</span></div>}</article>)}</section>}
      </> : settingsSection === 'info' ? <section className="settings-info-panel" aria-label="Guide d’utilisation">
        <div className="settings-detail-heading"><h1>Infos et utilisation</h1><p>Le parcours complet, de l’idée à la vidéo finale.</p></div>
        <ol className="settings-info-steps">
          <li><strong>Choisir la durée et le sujet</strong><span>Réglez la durée et le modèle vocal dans Paramètres → Script et voix off. Depuis Accueil, choisissez une suggestion ou écrivez votre propre thème, puis générez et validez le script.</span></li>
          <li><strong>Générer la voix off</strong><span>Choisissez un modèle vocal et générez la narration. Utilisez le lecteur intégré pour écouter, arrêter ou déplacer le curseur, puis validez la voix.</span></li>
          <li><strong>Ajouter les rushes</strong><span>Lancez la recherche Sakugabooru : les premières propositions pertinentes sont automatiquement attribuées aux plans vides. Vous pouvez les remplacer, relancer les recherches jusqu’à trois fois, ou choisir les rushes plan par plan. Les droits d’utilisation ne sont pas vérifiés.</span></li>
          <li><strong>Valider les visuels et lancer le rendu</strong><span>Validez les visuels pour ouvrir l’étape finale. « Rendu serveur » peut continuer en arrière-plan ; « Rendu local » doit rester ouvert dans l’application jusqu’à la fin.</span></li>
          <li><strong>Retrouver la vidéo</strong><span>Le rendu terminé s’affiche à la suite du parcours et est conservé dans l’historique local de cet appareil. Les projets et médias locaux ne sont pas synchronisés entre appareils.</span></li>
        </ol>
      </section> : <>
        <div className="settings-detail-heading"><h1>Données locales</h1><p>Cette vue affiche les volumes de projets, contacts et journaux conservés dans ce navigateur. Le cache de recherche Sakugabooru peut être vidé sans supprimer de projet ni de rush sélectionné.</p></div>
        <section className="settings-data-grid" aria-label="Résumé des données locales"><article><Icon name="clock" size={19}/><strong>{archivedHistory.length}</strong><span>projets dans l’historique</span></article><article><Icon name="users" size={19}/><strong>{crmContacts.length}</strong><span>contacts dans les suggestions</span></article><article><Icon name="list" size={19}/><strong>{debugLogs.length + taskLogs.length}</strong><span>éléments de journalisation</span></article></section>
        <button type="button" className="secondary-action" onClick={clearSearchCache}>Vider le cache de recherche Sakugabooru</button>
        <p className="step-note">Cette action efface uniquement les recherches et compteurs Sakugabooru mémorisés. Elle ne supprime ni les projets, ni les rushes déjà sélectionnés. Elle ne peut pas vider le cache HTTP global du navigateur ou de Cloudflare.</p>
        {searchCacheMessage && <p className="settings-notification-status" role="status">{searchCacheMessage}</p>}
      </>}
    </main>
    {toast && <div className="toast toast-error" role="alert">{toast}</div>}
  </div>;
  if (view === 'history' && !historyProjectOpen) return <div className="wizard-shell workspace-shell">
    <AppNavigation view={view} onNavigate={navigateTo}/><SplashScreen visible={showSplash}/>
    <header className="wizard-header"><div className="brand"><img className="brand-icon autopod-brand-icon" src="/branding/autopod-icon.svg" alt="" aria-hidden="true" /><strong>FormPage</strong></div><button type="button" className="back-link" onClick={() => navigateTo('studio')}>← Accueil</button></header>
    <main className="history-page">
      <div className="history-page-heading"><p>Tes générations précédentes, gardées dans ce navigateur (pas besoin de tout stocker sur ton téléphone).</p></div>
      {!archivedHistory.length ? <p className="history-empty-message">Aucun projet sauvegardé pour l'instant.</p> : <section className="history-project-grid" aria-label="Projets archivés">
        {archivedHistory.map((entry) => {
          const snapshot = readProjectSnapshot(entry);
          const date = entry.createdAt ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.createdAt)) : 'Date inconnue';
          const progress = [snapshot.scriptReady, snapshot.voiceValidated, snapshot.imagesValidated, Boolean(entry.hasVideo)].filter(Boolean).length;
          const isRestoring = historyRestoreId === entry.id;
          const canRestore = Boolean(entry.hasVideo || entry.snapshot);
          return <button type="button" className="history-project" key={entry.id} disabled={!canRestore || Boolean(historyRestoreId)} onClick={() => canRestore && void restoreGeneration(entry, { readOnly: Boolean(entry.hasVideo) })} aria-busy={isRestoring}>
            <span className="history-project-date">{date}</span><strong>{entry.editorialThemeTitle || entry.sourceTitle || 'Projet vidéo'}</strong>
            <span className="history-project-theme">PHILOSOPHIE · DÉVELOPPEMENT PERSONNEL</span>
            <span className="history-project-meta">{progress}/4 étapes · {entry.hasVideo ? 'vidéo complète' : entry.renderJob ? `rendu ${entry.renderJob.status === 'failed' ? 'échoué' : 'en cours'}` : 'brouillon sauvegardé'}</span>
            <span className="history-project-open">{isRestoring ? 'Restauration…' : entry.hasVideo ? 'Voir le rendu' : 'Reprendre le projet'} {canRestore && !isRestoring && <Icon name="arrow" size={14}/>}</span>
          </button>;
        })}
      </section>}
    </main>
    {toast && <div className="toast toast-error" role="alert">{toast}</div>}
  </div>;

  if (historyProjectOpen && historyReadOnly) {
    const historyEntry = generationHistory.find((entry) => entry.id === activeGenerationId.current) || {};
    return <HistoryRenderView
      entry={historyEntry}
      videoUrl={videoUrl}
      videoTitle={videoTitle}
      youtubeKit={youtubeKit}
      thumbnailImages={thumbnailImages}
      thumbnailSources={thumbnailSources}
      thumbnailFrameIndex={thumbnailFrameIndex}
      thumbnailUrl={thumbnailFiles.pngUrl}
      thumbnailBusy={thumbnailBusy}
      onCopy={copyPublicationText}
      onNavigate={navigateTo}
      onBack={returnToHistory}
      onDownloadFile={downloadFile}
      toast={toast}
    />;
  }

  return <div className={`wizard-shell workspace-shell ${historyProjectOpen ? 'history-project-workspace' : ''}`}>
    <AppNavigation view={view} onNavigate={navigateTo}/><SplashScreen visible={showSplash}/>
    <header className="wizard-header"><div className="brand"><img className="brand-icon autopod-brand-icon" src="/branding/autopod-icon.svg" alt="" aria-hidden="true" /><strong>FormPage</strong></div><div className="wizard-header-actions">{!historyProjectOpen && <><button type="button" className="back-link" onClick={clearHomeProject} disabled={busy || renderingVideo}><Icon name="plus" size={15}/> Démarrer sur un studio vierge</button><button type="button" className="back-link" onClick={() => setView('crm')}><Icon name="arrow" size={15}/> Suggestions</button><button type="button" className="back-link" onClick={() => navigateTo('history')}><Icon name="clock" size={15}/> Historique <span>{archivedHistory.length}</span></button><button type="button" className="back-link" onClick={() => navigateTo('settings')}><Icon name="gear" size={15}/> Paramètres</button></>}<span className="wizard-format">PHILOSOPHY VIDEO · 16:9</span></div></header>
    <main className="wizard-main">
      {historyProjectOpen && <button type="button" className="history-project-return" onClick={returnToHistory}>&lt; Retour</button>}
      {interruptedAction && <p className="step-note task-interrupted-notice" role="status">« {interruptedAction.label} » avait été lancée avant la fermeture. Son résultat n’a pas pu être confirmé par l’application; vérifiez l’étape et relancez le bouton correspondant si nécessaire.</p>}
      {projectReady && <div className="production-sheet">
        <section id="production-step-script" className={`wizard-step ${wizardStep === 'script' ? 'step-current' : ''}`}>
          <p className="step-intro">Écrivez votre script, puis validez-le pour préparer la voix off.</p>
          {!scriptReady && <section className="prompt-duration-panel"><label className="prompt-field"><textarea id="script-prompt" aria-label="Prompt du script" aria-describedby="script-prompt-help" value={promptDraft} onChange={(event) => setPromptDraft(event.target.value)} disabled={busy || renderingVideo} placeholder="Écrivez le thème ou les instructions de votre script…" rows={5} /></label><p id="script-prompt-help" className="prompt-requirement-note" aria-live="polite">{busy && busyAction?.label === 'Génération du script' ? 'Génération du script en cours…' : pendingPrompt ? 'Une suggestion est sélectionnée. Cliquez sur « Générer le script » pour continuer.' : promptDraft.trim() ? 'Votre consigne est prête. Cliquez sur « Générer le script » pour continuer.' : 'Saisissez un thème ou des instructions avant de générer.'}</p><div className="script-actions prompt-actions"><button type="button" className="secondary-action clear-action" onClick={clearHomeProject} disabled={busy || renderingVideo}>Vider</button><button type="button" className="main-action" onClick={generatePendingPrompt} disabled={busy || renderingVideo || (!promptDraft.trim() && !pendingPrompt)} aria-busy={busy && busyAction?.label === 'Génération du script'}>{busy && busyAction?.label === 'Génération du script' ? 'Génération du script…' : interruptedAction?.label === 'Génération du script' ? 'Relancer la génération du script' : 'Générer le script'} <Icon name="arrow" size={15}/></button></div></section>}
          {scriptReady && <><div className="script-copy-row"><span className="script-copy-hint">Copie le texte sans le retirer de l’éditeur.</span><button type="button" className="secondary-action" onClick={() => void copyPublicationText(script, 'Script')} disabled={!script.trim()} title="Copier le script dans le presse-papiers">Copier le script</button></div><textarea className="wizard-script" aria-label="Script vidéo" placeholder="Écrivez ou collez votre script ici…" value={script} onChange={(event) => editScript(event.target.value)} disabled={busy || renderingVideo}/>{analysis.openingVariants?.length > 1 && <section className="opening-variants" aria-label="Variantes de l’accroche"><div className="opening-variants-heading"><strong>Choisissez votre début préféré</strong><small>5 accroches pour le même sujet. Le reste du script et sa conclusion restent inchangés.</small></div><div className="opening-variants-list">{analysis.openingVariants.map((variant, index) => { const selected = isOpeningVariantSelected(script, analysis.openingVariants, index); return <button type="button" key={`${index}-${variant}`} className={`opening-variant ${selected ? 'is-selected' : ''}`} aria-pressed={selected} disabled={busy || renderingVideo || selected} onClick={() => { const next = applyOpeningVariant(script, analysis.openingVariants, index); if (next !== script) { editScript(next); notify(`Accroche ${index + 1} sélectionnée · le reste du script est conservé.`); } }}><span>VARIANTE {String(index + 1).padStart(2, '0')}</span><b>{variant}</b></button>; })}</div></section>}<div className="script-actions"><button type="button" className="secondary-action clear-action" disabled={busy || renderingVideo || !script.trim()} onClick={() => editScript('')}>Vider</button><button type="button" className="main-action" disabled={busy || renderingVideo} onClick={validateScript}>Valider le script et continuer <Icon name="arrow"/></button></div></>}
        </section>
        {scriptValidated && <section id="production-step-voice" className={`wizard-step ${wizardStep === 'voice' ? 'step-current' : ''}`}>
          <h2>Préparer et lisser la voix off</h2>
          {!scriptReady && <p className="step-note">Générez d’abord le script à l’étape 1.</p>}
          <div className="voice-settings-panel">
          <div className="voice-card"><label className="voice-provider-picker" htmlFor="voice-provider"><span>Méthode vocale</span><select id="voice-provider" value={selectedVoiceProvider} disabled={busy || renderingVideo} onChange={(event) => { setVoiceProvider(event.target.value); editScript(script); }} aria-label="Choisir le modèle vocal">{voiceProviderOptions.map((option) => { const groqVoice = option.id.startsWith('groq-orpheus-') ? option.id.split('-').at(-1) : ''; const femaleGroqVoice = ['autumn', 'diana', 'hannah'].includes(groqVoice); const elevenLabsVoice = option.id.startsWith('elevenlabs:'); const masculineElevenLabs = ['male', 'masculine'].includes(option.elevenLabsGender); const disabled = (groqVoice && (!providers.groq || (philosophyMode && femaleGroqVoice))) || (elevenLabsVoice && (!providers.elevenlabs || (philosophyMode && !masculineElevenLabs))); const suffix = groqVoice && !providers.groq ? ' · clé GROQ_API_KEY requise' : philosophyMode && femaleGroqVoice ? ' · indisponible en philosophie' : elevenLabsVoice && !providers.elevenlabs ? ' · clé API ElevenLabs à configurer' : elevenLabsVoice && philosophyMode && !masculineElevenLabs ? ' · voix masculine requise en philosophie' : ''; return <option value={option.id} key={option.id} disabled={Boolean(disabled)}>{option.label}{suffix}</option>; })}</select></label>{selectedVoiceProvider !== 'imported-file' && <>{elevenLabsVoicesLoading && <p className="step-note" role="status">Chargement des voix ElevenLabs…</p>}{elevenLabsVoicesError && <p className="step-note" role="status">{elevenLabsVoicesError}</p>}{!providers.elevenlabs && <p className="step-note">Ajoutez ELEVENLABS_API_KEY dans les secrets de production Cloudflare pour charger les voix de votre compte.</p>}<p className="step-note">Cloudflare Aura-2 est toujours verrouillé sur Orion. En mode automatique, le moteur choisi au premier segment reste le même pour toute la narration; aucun changement de voix ne survient en cours de génération. Google TTS ne permet pas de régler le timbre.</p></>}<div className="voice-import-row"><button className="voice-action voice-regenerate-action" onClick={generateVoice} disabled={busy || !scriptReady}>{busy ? (voiceProgress || 'Génération…') : selectedVoiceProvider === 'imported-file' ? (voiceReady ? 'Remplacer la voix off' : 'Importer une voix off') : voiceReady ? 'Régénérer la voix off' : 'Générer la voix off'}</button>{selectedVoiceProvider !== 'imported-file' && <details className="voice-import-menu"><summary className="secondary-action">Options voix off</summary><div className="voice-import-menu-content"><button type="button" className="secondary-action voice-import-action" onClick={(event) => { event.currentTarget.closest('details')?.removeAttribute('open'); voiceImportInputRef.current?.click(); }} disabled={busy || renderingVideo || !scriptReady}>Importer un fichier voix off</button><p className="step-note voice-import-note">Importez un MP3, WAV ou M4A, ou une capture vidéo MP4, MOV ou WebM avec le son, y compris en HEVC. ForumForge extrait d’abord la piste audio sur votre appareil, sans décoder les images ni envoyer la vidéo; aucune conversion manuelle n’est nécessaire. La lecture vidéo ne sert que de solution de secours si l’extraction audio directe est incompatible. L’audio est nettoyé localement : silences de début/fin raccourcis, volume égalisé; le bruit de fond n’est pas supprimé et l’alignement des scènes est estimé selon le script. En rendu serveur, seule la piste audio traitée est transmise; le rendu local reste dans le navigateur.</p></div></details>}<input ref={voiceImportInputRef} className="voice-import-input" type="file" accept="audio/*,video/mp4,video/quicktime,video/webm,.mp3,.wav,.m4a,.aac,.ogg,.mp4,.mov,.m4v,.webm" aria-label="Importer un fichier de voix off" onChange={(event) => { const input = event.currentTarget; const file = input.files?.[0]; input.value = ''; if (file) void importVoiceFile(file); }}/></div>{busy && voiceProgress && <p className="step-note voice-import-progress" role="status">{voiceProgress}</p>}{voiceReady && <div className="voice-player" aria-label="Lecteur de la voix off"><button type="button" className="voice-control" onClick={toggleVoicePlayback} aria-label={voicePlaying ? 'Mettre en pause la voix off' : voicePaused ? 'Reprendre la voix off' : 'Lire la voix off'}><Icon name={voicePlaying ? 'pause' : 'play'} size={17}/></button><input type="range" min="0" max={voiceDuration || voiceTimeline.at(-1)?.end || 1} step="0.01" value={Math.min(voicePosition, voiceDuration || voiceTimeline.at(-1)?.end || 1)} onChange={(event) => { const next = Number(event.target.value); setVoicePosition(next); if (voiceAudioRef.current) voiceAudioRef.current.currentTime = next; }} aria-label="Position de lecture de la voix off"/><span className="voice-timeline-time">{formatTimeCode(voicePosition)} / {formatTimeCode(voiceDuration || voiceTimeline.at(-1)?.end || 0)}</span><span className="voice-word-count">Anglais · {wordCount} mots</span></div>}<audio ref={voiceAudioRef} src={voiceAudioUrl} onLoadedMetadata={(event) => setVoiceDuration(Number(event.currentTarget.duration) || 0)} onTimeUpdate={(event) => setVoicePosition(Number(event.currentTarget.currentTime) || 0)} onEnded={() => { setVoicePlaying(false); setVoicePaused(false); setVoicePosition(0); if (voiceAudioRef.current) voiceAudioRef.current.currentTime = 0; }} preload="auto" /></div></div>
          {voiceReady && <button className="main-action" onClick={validateVoice} disabled={busy}>Valider la voix et continuer <Icon name="arrow"/></button>}
        </section>}
        {voiceValidated && <section id="production-step-visuals" className={`wizard-step ${wizardStep === 'visuals' ? 'step-current' : ''}`}>
          <span className="kicker">EXTRAITS VIDÉO</span><h2>Un clip muet par phrase</h2>
          <SakugabooruClipSearch key={`${contentMode}:${anime.title}:${activeGenerationId.current}`} generationId={activeGenerationId.current} anime={isGeneralMode ? '' : anime.title} mode={isGeneralMode ? 'mixed' : 'series'} scenes={scenes} onUseClip={useSakugabooruClip} onAutoSelectClips={autoSelectSakugabooruClips} onClearDuplicateClips={clearRepeatedSakugabooruClips} onSuggestionsChange={updateSakugabooruSuggestions} onSearchRepeat={(sceneIds) => setExpandedSakugabooruScenes((current) => ({ ...current, ...Object.fromEntries(sceneIds.map((sceneId) => [sceneId, true])) }))} controllerRef={sakugabooruRefreshRef} autoSearch={false} disabled={busy || renderingVideo} onBusyChange={setClipSearchBusy} />
          <div className="visual-grid">{scenes.map((scene) => {
            const loading = false;
            const sceneTitle = String(scene.title || '').replace(/^\s*(?:phase|phrase)\s+\d+\s*[:—–-]?\s*/iu, '').trim();
            return <article className="visual-card" key={scene.id} aria-busy={loading}><div className="visual-preview">{scene.videoUrl
              ? activeClipPreviewSceneId === String(scene.id)
                ? endedClipPreviews[scene.id] === scene.videoUrl
                  ? <div className="visual-clip-ended"><span>Extrait terminé</span><button type="button" onClick={() => setEndedClipPreviews((current) => { const next = { ...current }; delete next[scene.id]; return next; })}>Rejouer l’aperçu</button></div>
                  : <video key={scene.videoUrl} className="visual-clip-preview" src={scene.videoUrl} muted controls playsInline preload="none" onEnded={() => setEndedClipPreviews((current) => ({ ...current, [scene.id]: scene.videoUrl }))} onError={() => { setFailedClipPreviewUrl(scene.videoUrl); setActiveClipPreviewSceneId(''); }} aria-label={`Extrait muet du plan ${scene.id}`} />
                : <button type="button" className="visual-clip-poster" onClick={() => { setFailedClipPreviewUrl(''); setActiveClipPreviewSceneId(String(scene.id)); }} aria-label={`${failedClipPreviewUrl === scene.videoUrl ? 'Réessayer' : 'Charger'} l’aperçu vidéo du plan ${scene.id}`}>
                    {scene.videoSource === 'sakugabooru' && scene.videoPreviewUrl && <img src={scene.videoPreviewUrl} loading="lazy" alt="" />}
                    <span>{failedClipPreviewUrl === scene.videoUrl ? 'Aperçu indisponible · réessayer' : scene.videoSource === 'sakugabooru' ? 'Charger l’aperçu vidéo' : 'Lire l’aperçu du rush'}</span>
                  </button>
              : <div className="visual-empty">Choisissez un clip vidéo pour ce plan.</div>}
              <span className="scene-number">{String(scene.id).padStart(2, '0')}</span>
              {scene.videoUrl && <div className="scene-text-overlay"><span>PHRASE NARRÉE</span><p>{scene.narration || scene.description}</p></div>}</div>
              <div className="scene-card-heading">{sceneTitle && <b>{sceneTitle}</b>}<button type="button" className={`scene-lock ${scene.videoLocked ? 'is-locked' : ''}`} aria-pressed={Boolean(scene.videoLocked)} aria-label={`${scene.videoLocked ? 'Déverrouiller' : 'Verrouiller'} le plan ${scene.id}`} title={scene.videoLocked ? 'Ce plan est protégé contre les actions globales. Cliquer pour déverrouiller.' : 'Protéger ce plan contre les actions globales.'} onClick={() => toggleSceneVideoLock(scene.id)}><Icon name={scene.videoLocked ? 'lock' : 'unlock'} size={14}/><span>{scene.videoLocked ? 'Verrouillé' : 'Verrouiller'}</span></button></div>
              {(() => {
                const currentClip = clipFromScene(scene);
                const otherSelectedIds = scenes.filter((item) => String(item.id) !== String(scene.id)).map((item) => String(item.videoClipId || '')).filter(Boolean);
                const availableClipOptions = uniqueSakugabooruClipOptions(
                  currentClip,
                  sakugabooruSuggestions[String(scene.id)] || [],
                  sakugabooruAlternates[String(scene.id)] || [],
                  otherSelectedIds,
                  3,
                );
                const clipOptions = expandedSakugabooruScenes[String(scene.id)]
                  ? availableClipOptions
                  : currentClip ? [currentClip] : availableClipOptions.slice(0, 1);
                return <div className="scene-clip-picker" aria-label={`Choix des clips du plan ${scene.id}`}>
                  <div className="scene-clip-thumbnails">{clipOptions.map((clip) => {
                    const selected = String(scene.videoClipId || '') === String(clip.id);
                    const preview = clip.previewUrl || clip.videoPreviewUrl || '';
                    return <button type="button" key={clip.id} className={`scene-clip-thumbnail ${selected ? 'is-selected' : ''}`} onClick={() => useSakugabooruClip(scene.id, clip)} disabled={busy || renderingVideo || selected} aria-pressed={selected} aria-label={`${selected ? 'Clip sélectionné' : 'Sélectionner'} ${clip.name || `clip Sakugabooru ${clip.id}`}`} title={clip.name || `Clip Sakugabooru ${clip.id}`}>
                      {preview ? <img src={preview} loading="lazy" alt="" /> : <span>{String(clip.id).slice(-6)}</span>}
                    </button>;
                  })}
                  <button type="button" className="scene-clip-refresh" aria-busy={clipSearchBusy} aria-label={`Chercher de nouveaux rushes pour le plan ${scene.id}`} title="Chercher de nouveaux rushes (jusqu’à 3 propositions)" disabled={busy || renderingVideo || clipSearchBusy} onClick={() => { setExpandedSakugabooruScenes((current) => ({ ...current, [String(scene.id)]: true })); const refresh = sakugabooruRefreshRef.current?.refreshSceneSuggestions; if (typeof refresh !== 'function') { setToast('La recherche de rush n’est pas prête. Réessayez dans un instant.'); return; } void refresh(scene); }}><Icon name="refresh" size={16}/></button>
                  </div>
                  {scene.videoSource !== 'sakugabooru' && <small>{scene.videoUrl ? 'Clip importé' : 'Choisir un rush'}</small>}
                </div>;
              })()}
            </article>;
          })}</div>
          <button className="main-action" onClick={validateImages} disabled={!videosReady || renderingVideo || clipSearchBusy}>Valider les visuels et continuer <Icon name="arrow"/></button>
        </section>}
        {imagesValidated && <section id="production-step-done" className={`wizard-step ${wizardStep === 'done' ? 'step-current' : ''}`}>
          <span className="kicker">RENDU FINAL</span><h2>{videoUrl ? 'Votre vidéo est prête' : 'Rendu final'}</h2>
          <label className="music-control">Niveau de la musique de fond <span>{Math.round(renderMusicVolume * 100)} %</span><input type="range" min="0" max="20" step="1" value={Math.round(renderMusicVolume * 100)} onChange={(event) => setMusicVolume(Number(event.target.value) / 100)} aria-label="Volume de la musique de fond" /></label>
          {!videoUrl && <><button className="main-action" onClick={startAsyncRender} disabled={!voiceReady || renderingVideo || asyncRenderActive || clipSearchBusy || !videosReady} aria-busy={renderingVideo || asyncRenderActive}>{renderingVideo ? (renderingKind === 'server' ? 'Préparation du rendu serveur…' : 'Rendu local en cours…') : asyncRenderActive ? `Rendu serveur ${asyncRenderJob.status === 'uploading' ? '· envoi des médias' : '· en cours'}${asyncRenderJob?.progress ? ` · ${asyncRenderJob.progress}%` : ''}` : 'Rendu serveur'} <Icon name="play"/></button><button className="secondary-action" onClick={generateVideo} disabled={!voiceReady || renderingVideo || asyncRenderActive || clipSearchBusy || !videosReady} title="Gardez l’application ouverte jusqu’à la fin du rendu local.">Rendu local</button></>}
          {videoUrl ? <>{renderedMusicVolume !== null && Math.round(renderedMusicVolume * 100) !== Math.round(renderMusicVolume * 100) && <p className="step-note">Le volume a changé depuis ce rendu. Relancez le rendu ci-dessous pour l’appliquer.</p>}<video className="final-video" controls src={compatiblePreviewUrl || videoUrl} onError={() => { if (compatiblePreviewUrl) setCompatiblePreviewUrl(''); }}/><YoutubePublishKit kit={youtubeKit} videoTitle={videoTitle} onChooseTitle={chooseVideoTitle} onCopy={copyPublicationText} onRetry={() => setPublicationRetry((value) => value + 1)} thumbnailImages={thumbnailImages} thumbnailFrameIndex={thumbnailFrameIndex} onChooseFrame={setThumbnailFrameIndex} thumbnailCandidates={thumbnailCandidates} onChoosePhaseImage={choosePhaseThumbnail} onSearchThumbnailImages={searchThumbnailSakugabooru} thumbnailSearchBusy={thumbnailSearchBusy} thumbnailSearchHasResults={thumbnailSearchClips.length > 0} thumbnailSearchMessage={thumbnailSearchMessage} thumbnailSearchError={thumbnailSearchError} onGenerateThumbnail={() => setThumbnailGenerationRequest((value) => value + 1)} onDownloadFile={downloadFile} thumbnailSources={thumbnailSources} thumbnailUrl={thumbnailFiles.pngUrl} thumbnailBusy={thumbnailBusy}/><div className="render-versions" aria-label="Versions des rendus"><b>Versions comparables</b>{(generationHistory.find((entry) => entry.id === activeGenerationId.current)?.renderVersions || []).map((version, index) => <div className="render-version" key={version.id}><span>{version.kind === 'github' ? 'GitHub' : 'Local'} · v{index + 1}</span><small>{version.status === 'completed' ? 'Terminée' : version.status === 'running' ? 'En cours…' : 'Échec'}</small>{historyVideoUrls[version.id] ? <><video controls src={historyVideoUrls[version.id]} /><button type="button" className="secondary-action version-download" title="Sur iPhone, choisissez Enregistrer la vidéo dans le partage natif." onClick={() => void downloadFile(historyVideoUrls[version.id], `forumforge-${version.kind}-version-${index + 1}.mp4`)}>Enregistrer cette version</button></> : version.status === 'completed' && <button type="button" className="secondary-action" onClick={() => void loadHistoryRenderVersion(version.id)}>Charger cette version</button>}</div>)}</div><button type="button" className="main-action" title={videoRenderKind === 'github' ? 'MP4 H.264/AAC compatible PC. Le WebM master original reste disponible séparément.' : videoMimeType?.startsWith('video/mp4') ? 'MP4; sur iPhone, choisissez Enregistrer dans Fichiers.' : 'WebM/Opus original; pour une lecture avec son sur certains PC, utilisez le MP4 du rendu serveur.'} onClick={() => compatibleMp4Ready ? void downloadCompatibleMp4() : void downloadFile(videoUrl, videoMimeType?.startsWith('video/mp4') ? 'forumforge-video.mp4' : 'forumforge-video.webm')} disabled={compatibleMp4Ready && compatibilityDownloading}><Icon name="download"/> Enregistrer le {compatibleMp4Ready ? 'MP4 compatible (H.264 + AAC)' : videoMimeType?.startsWith('video/mp4') ? 'MP4 compatible' : 'WebM original'}</button>{compatibleMp4Ready && <><button type="button" className="secondary-action" onClick={() => void downloadFile(videoUrl, 'forumforge-video-master.webm', 'video/webm')}>Enregistrer le WebM master original</button><p className="step-note">Le WebM original reste intact et garde la meilleure fidélité des couleurs. Le MP4 H.264/AAC est une copie de compatibilité PC; son encodage 4:2:0 peut légèrement lisser les couleurs sur les détails fins.</p></>}{videoRenderKind === 'local' && !videoMimeType?.startsWith('video/mp4') && <p className="step-note">Ce navigateur a exporté le rendu local en WebM/Opus. Certains lecteurs Windows n’y lisent pas l’audio; pour un MP4 H.264/AAC, lancez le rendu serveur.</p>}<div className="render-actions"><button type="button" className="main-action" onClick={startAsyncRender} disabled={!voiceReady || renderingVideo || asyncRenderActive || clipSearchBusy || !videosReady} aria-busy={renderingVideo || asyncRenderActive}>{renderingVideo ? 'Préparation du rendu GitHub…' : asyncRenderActive ? 'Rendu GitHub en cours…' : 'Refaire le rendu · GitHub Actions'} <Icon name="refresh"/></button><button type="button" className="secondary-action" onClick={generateVideo} disabled={!voiceReady || renderingVideo || asyncRenderActive || clipSearchBusy || !videosReady} title="Gardez l’application ouverte jusqu’à la fin du rendu local.">{renderingVideo ? 'Rendu local en cours…' : 'Refaire le rendu local'} <Icon name="refresh"/></button></div><p className="step-note">Vous pouvez modifier ou remplacer les extraits, ajuster la musique, puis relancer l’un ou l’autre rendu.</p>
          </> : <p className="step-note">La vidéo finale s’affichera ici après le rendu.</p>}
        </section>}
      </div>}
    </main>
    {toast && <div className="toast toast-error" role="alert">{toast}</div>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
