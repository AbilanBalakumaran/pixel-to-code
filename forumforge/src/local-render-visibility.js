export function createLocalRenderVisibilityHandler({
  getHidden,
  recorder,
  audioContext,
  getActiveMedia,
  pauseAnimation,
  resumeAnimation,
  drawFrame,
  pauseWatchdog,
  resumeWatchdog,
  onPaused = () => {},
  onResumed = () => {},
  onVideoResumeError = () => {},
}) {
  let pausedForVisibility = false;
  let queuedTransition = Promise.resolve();

  const transition = async (hidden) => {
    if (hidden) {
      if (pausedForVisibility || recorder.state === 'inactive') return;
      pausedForVisibility = true;
      pauseAnimation();
      pauseWatchdog();
      getActiveMedia()?.pause();
      if (recorder.state === 'recording') recorder.pause();
      if (audioContext.state !== 'suspended' && audioContext.state !== 'closed') {
        await audioContext.suspend();
      }
      onPaused();
      return;
    }

    if (!pausedForVisibility || recorder.state === 'inactive') return;
    if (audioContext.state === 'closed') throw new Error('Le moteur audio local a été interrompu. Relancez le rendu.');

    const activeMedia = getActiveMedia();
    const resumeMedia = activeMedia && !activeMedia.ended
      ? Promise.resolve().then(() => activeMedia.play()).catch(onVideoResumeError)
      : Promise.resolve();
    const resumeAudio = audioContext.state === 'running' ? Promise.resolve() : audioContext.resume();
    await Promise.all([resumeMedia, resumeAudio]);

    if (recorder.state === 'paused') recorder.resume();
    pausedForVisibility = false;
    resumeAnimation();
    drawFrame();
    resumeWatchdog();
    onResumed();
  };

  return () => {
    const hidden = Boolean(getHidden());
    const runTransition = () => transition(hidden);
    queuedTransition = queuedTransition.then(runTransition, runTransition);
    return queuedTransition;
  };
}
