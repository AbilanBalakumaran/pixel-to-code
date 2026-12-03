export function containsGeminiRateLimit(value) {
  const scenes = Array.isArray(value) ? value : value?.imagesByScene;
  if (!Array.isArray(scenes)) return false;
  return scenes.some((scene) => scene?.reason === 'gemini_rate_limited'
    || Object.keys(scene?.rejections?.errors || {}).some((error) => /^visual_verification_failed_429(?:$|:)/.test(error)));
}
