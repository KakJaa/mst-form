import {ramp} from '../engine/geometry';
import {labels02} from './Scene02';
import {labels03} from './Scene03';
import {labels04} from './Scene04';
import {labels05} from './Scene05';
import {labels06} from './Scene06';
import type {TimedLabel} from './types';

export const ALL_LABELS: TimedLabel[] = [...labels02, ...labels03, ...labels04, ...labels05, ...labels06];
export const labelProgress = (l: TimedLabel, f: number) => ramp(f, l.in, l.in + 22) * (1 - ramp(f, l.out - 12, l.out));
