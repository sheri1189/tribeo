import { create } from 'zustand';

export type ReportTarget = { type: 'message' | 'response' | 'user'; id: string; userId: string; circleId?: string };

/** Tiny store so any screen can open the global report sheet (rendered once in the root layout). */
export const useReportSheet = create<{ target: ReportTarget | null; open: (t: ReportTarget) => void; close: () => void }>((set) => ({
  target: null,
  open: (target) => set({ target }),
  close: () => set({ target: null }),
}));
export const reportTarget = (t: ReportTarget) => useReportSheet.getState().open(t);
