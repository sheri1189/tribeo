import React from 'react';
import { Slider } from '@/components/ui/Slider';
import { sliderMax, toDisplay, toKm, useUnits } from '@/lib/units';
import { t } from '@/i18n';

/** Distance in the user's units; the value in and out is always kilometres. */
export function DistanceSlider({ label, helper, km, onChange, testID = 'slider-distance' }: { label: string; helper?: string; km: number; onChange: (km: number) => void; testID?: string }) {
  const units = useUnits((s) => s.units);
  return (
    <Slider
      testID={testID}
      label={label}
      helper={helper}
      min={1}
      max={sliderMax(units)}
      value={[toDisplay(km, units)]}
      onChange={(v) => onChange(toKm(v[0] as number, units))}
      format={(v) => t(`units.${units}`, { value: v[0] })}
    />
  );
}
