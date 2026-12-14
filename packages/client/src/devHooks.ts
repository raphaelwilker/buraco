/** Dev-only globals read by the browser check scripts; no-ops in production builds. */
export type SceneName = 'Menu' | 'Table' | 'End';

/** `window.__buracoScene`: the scene on screen now. */
export function markScene(name: SceneName): void {
  devExpose('__buracoScene', name);
}

export function devExpose(key: string, value: unknown): void {
  if (!import.meta.env.DEV) return;
  (window as unknown as Record<string, unknown>)[key] = value;
}
