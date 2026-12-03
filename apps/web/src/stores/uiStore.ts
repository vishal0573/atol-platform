import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Density = 'comfortable' | 'compact';

interface UiState {
  siderCollapsed: boolean;
  density: Density;
  setSiderCollapsed: (v: boolean) => void;
  setDensity: (d: Density) => void;
}

// Language is persisted separately by i18n (LANGUAGE_STORAGE_KEY) so it is available before React mounts.
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      siderCollapsed: false,
      density: 'comfortable',
      setSiderCollapsed: (siderCollapsed) => set({ siderCollapsed }),
      setDensity: (density) => set({ density }),
    }),
    { name: 'atol.ui', version: 1 },
  ),
);
