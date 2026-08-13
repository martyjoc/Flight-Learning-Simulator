import { FT_TO_M } from "./math.js";

/** ISA sea-level defaults. */
export const ISA_SL_TEMP_K = 288.15;
export const ISA_SL_PRESSURE_PA = 101325;
export const ISA_LAPSE_K_PER_M = 0.0065;
export const ISA_R = 287.05;
export const ISA_G = 9.80665;

export interface AtmosphereSample {
  temperatureK: number;
  pressurePa: number;
  densityKgM3: number;
  speedOfSoundMps: number;
}

/** Simple ISA troposphere model from geometric altitude meters MSL. */
export function sampleAtmosphere(altMslM: number): AtmosphereSample {
  const h = Math.max(0, altMslM);
  const temperatureK = ISA_SL_TEMP_K - ISA_LAPSE_K_PER_M * h;
  const pressurePa =
    ISA_SL_PRESSURE_PA * Math.pow(temperatureK / ISA_SL_TEMP_K, ISA_G / (ISA_R * ISA_LAPSE_K_PER_M));
  const densityKgM3 = pressurePa / (ISA_R * temperatureK);
  const speedOfSoundMps = Math.sqrt(1.4 * ISA_R * temperatureK);
  return { temperatureK, pressurePa, densityKgM3, speedOfSoundMps };
}

export function densityAtAltitudeFt(altMslFt: number): number {
  return sampleAtmosphere(altMslFt * FT_TO_M).densityKgM3;
}
