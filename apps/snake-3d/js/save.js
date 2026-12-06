// Serpent Grove 3D — safe localStorage persistence (best score, prefs).
const KEY = 'serpent-grove-3d';

const DEFAULTS = { best: 0, muted: false, cam: 'default' };

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw);
    return {
      best: Number.isFinite(parsed.best) ? parsed.best : 0,
      muted: Boolean(parsed.muted),
      cam: parsed.cam === 'follow' ? 'follow' : 'default',
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSave(patch) {
  try {
    const cur = loadSave();
    localStorage.setItem(KEY, JSON.stringify({ ...cur, ...patch }));
  } catch {
    /* private mode / quota — game keeps playing without persistence */
  }
}