export type Profile = 'movement' | 'learning';
export type Source = 'pointer' | 'switch' | 'gaze';
export interface Settings { profile: Profile; source: Source; dwellMs: number; targetCount: 2 | 3; speed: number; volume: number; calm: boolean }
export const defaults = (profile: Profile, reduced = false): Settings => ({
  profile, source: profile === 'movement' ? 'gaze' : 'pointer', dwellMs: 3000,
  targetCount: profile === 'movement' ? 3 : 2, speed: profile === 'movement' ? 1 : 0.8,
  volume: 0.6, calm: reduced,
});
export function normalizeSettings(value: Partial<Settings>, profile: Profile, reduced = false): Settings {
  const base = defaults(profile, reduced);
  return {
    profile,
    source: value.source === 'pointer' || value.source === 'switch' || value.source === 'gaze' ? value.source : base.source,
    // This also migrates old 500–3000 ms settings: no stored value can bypass the new minimum.
    dwellMs: Math.min(8000, Math.max(3000, Number(value.dwellMs) || base.dwellMs)),
    targetCount: value.targetCount === 3 ? 3 : value.targetCount === 2 ? 2 : base.targetCount,
    speed: Math.min(1.5, Math.max(0.5, Number(value.speed) || base.speed)),
    volume: Math.min(1, Math.max(0, Number.isFinite(value.volume) ? value.volume! : base.volume)),
    calm: typeof value.calm === 'boolean' ? value.calm : base.calm,
  };
}
export function loadSettings(profile: Profile, reduced: boolean): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem('svetlyachok-settings') || '{}') as Partial<Settings>;
    return saved.profile === profile ? normalizeSettings(saved, profile, reduced) : defaults(profile, reduced);
  } catch { return defaults(profile, reduced); }
}
export function saveSettings(s: Settings): void { localStorage.setItem('svetlyachok-settings', JSON.stringify({...s, version: 2})); }
