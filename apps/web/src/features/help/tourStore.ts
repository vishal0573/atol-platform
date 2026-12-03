import { create } from 'zustand';

/** "Show tour again" from the Help centre: the tour is requested with `force` and runs once more. */
export const useTourStore = create<{ replay: boolean; start: () => void; stop: () => void }>()(
  (set) => ({
    replay: false,
    start: () => set({ replay: true }),
    stop: () => set({ replay: false }),
  }),
);
