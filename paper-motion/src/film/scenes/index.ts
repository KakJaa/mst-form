import type {FilmScene} from '../FullFilm';
import {sceneText} from '../filmText';
import * as S01 from './S01Forest';

export const SCENES_3D: FilmScene[] = [
  {id: '01', from: S01.FROM, frames: S01.FRAMES, Scene: S01.Forest3D, cam: S01.cam, text: sceneText('01', '1', ['From tree', 'to paper'], S01.FRAMES, [], {titleSize: 104})},
];
