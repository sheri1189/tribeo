import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { t } from '@/i18n';

/** Distances are stored in kilometres; people see miles unless they switch. */
export type Units = 'mi' | 'km';
const KEY = 'tb.units';
const KM_PER_MI = 1.609344;
export const MAX_KM = 100;

function saved(): Units {
  try {
    return SecureStore.getItem(KEY) === 'km' ? 'km' : 'mi';
  } catch {
    return 'mi';
  }
}

export const useUnits = create<{ units: Units; setUnits: (u: Units) => void }>((set) => ({
  units: saved(),
  setUnits: (units) => {
    set({ units });
    try {
      SecureStore.setItem(KEY, units);
    } catch {
      /* the choice still applies for this session */
    }
  },
}));

export const toDisplay = (km: number, units: Units) => Math.max(1, Math.round(units === 'mi' ? km / KM_PER_MI : km));
export const toKm = (value: number, units: Units) => Math.min(MAX_KM, Math.max(1, Math.round(units === 'mi' ? value * KM_PER_MI : value)));
export const sliderMax = (units: Units) => toDisplay(MAX_KM, units);
export const formatDistance = (km: number, units: Units = useUnits.getState().units) => t(`units.${units}`, { value: toDisplay(km, units) });
