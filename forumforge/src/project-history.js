const MAX_HISTORY_ENTRIES = 15;

function isArchivedProject(entry) {
  return Boolean(entry && (entry.hasVideo === true || entry.snapshot || entry.renderJob));
}

export function selectArchivedProjectHistory(entries, activeGenerationId = '', limit = MAX_HISTORY_ENTRIES) {
  const archived = (Array.isArray(entries) ? entries : []).filter(isArchivedProject);
  const activeIndex = activeGenerationId ? archived.findIndex((entry) => entry.id === activeGenerationId) : -1;
  if (activeIndex > 0) archived.unshift(archived.splice(activeIndex, 1)[0]);
  return archived.slice(0, Math.max(0, Number(limit) || MAX_HISTORY_ENTRIES));
}

export function restoreActiveProjectHistory(entries, activeGeneration, limit = MAX_HISTORY_ENTRIES) {
  const history = Array.isArray(entries) ? [...entries] : [];
  if (!activeGeneration?.id || !activeGeneration.snapshot) return history.slice(0, Math.max(0, Number(limit) || MAX_HISTORY_ENTRIES));

  const activeIndex = history.findIndex((entry) => entry.id === activeGeneration.id);
  const activeEntry = activeIndex >= 0 ? { ...history[activeIndex], ...activeGeneration } : activeGeneration;
  const restored = [activeEntry, ...history.filter((entry) => entry.id !== activeGeneration.id)];
  return restored.slice(0, Math.max(0, Number(limit) || MAX_HISTORY_ENTRIES));
}
