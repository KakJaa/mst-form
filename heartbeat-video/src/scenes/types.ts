import type {LabelSpec} from '../components/AnatomicalLabel';
import type {CardiacState} from '../engine/CardiacCycleController';
import type {Cam} from '../components/CameraRig';

/** A label shown between frames [in, out] (global frames). */
export type TimedLabel = LabelSpec & {in: number; out: number; dynamicSub?: (st: CardiacState) => string};
export type OverlayProps = {frame: number; st: CardiacState; cam: Cam};
