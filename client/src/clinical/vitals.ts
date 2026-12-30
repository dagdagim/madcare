import { VitalSigns } from '../types';

export type Reading = { label: string; value: string; flag?: 'high' | 'low' };

const flag = (value: number | undefined, low: number, high: number): Reading['flag'] =>
  value === undefined || value === null ? undefined : value < low ? 'low' : value > high ? 'high' : undefined;

/** Readings with out-of-range flags. The ranges are for adults, so children get values without flags. */
export const readVitals = (v: Partial<VitalSigns> | null | undefined, age?: number): Reading[] => {
  if (!v) return [];
  const adult = age === undefined || age >= 16;
  const f = (value: number | undefined, low: number, high: number) => (adult ? flag(value, low, high) : undefined);
  const show = (value: number | undefined | null, unit: string) => (value === undefined || value === null ? 'Not taken' : `${value}${unit}`);
  return [
    { label: 'Temp', value: show(v.temperature, ' °C'), flag: flag(v.temperature, 35.5, 37.9) },
    {
      label: 'BP',
      value: v.bpSystolic && v.bpDiastolic ? `${v.bpSystolic}/${v.bpDiastolic}` : 'Not taken',
      flag: f(v.bpSystolic, 91, 139) || f(v.bpDiastolic, 50, 89)
    },
    { label: 'Pulse', value: show(v.pulse, ' bpm'), flag: f(v.pulse, 51, 100) },
    { label: 'SpO₂', value: show(v.spO2, '%'), flag: flag(v.spO2, 94, 100) },
    { label: 'Resp', value: show(v.respRate, '/min'), flag: f(v.respRate, 12, 20) },
    { label: 'Weight', value: show(v.weight, ' kg') },
    { label: 'BMI', value: show(v.bmi, ''), flag: f(v.bmi, 18.5, 29.9) },
    { label: 'Pain', value: show(v.painScore, '/10'), flag: (v.painScore || 0) >= 7 ? 'high' : undefined }
  ];
};
