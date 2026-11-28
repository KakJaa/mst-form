import type {FilmScene} from '../FullFilm';
import {sceneText} from '../filmText';
import * as S01 from './S01Forest';
import * as S02 from './S02Chips';
import * as S03 from './S03Pulp';
import * as S04 from './S04Cleaning';

export const SCENES_3D: FilmScene[] = [
  {id: '01', from: S01.FROM, frames: S01.FRAMES, Scene: S01.Forest3D, cam: S01.cam, text: sceneText('01', '1', ['From tree', 'to paper'], S01.FRAMES, [], {titleSize: 104})},
  {id: '02', from: S02.FROM, frames: S02.FRAMES, Scene: S02.Chips3D, cam: S02.cam, text: sceneText('02', '2', ['Logs to', 'wood chips'], S02.FRAMES, [
    {text: 'Debarking drum', anchor: [-0.6, 1.9, 1.35], box: {x: 1420, y: 330}, start: 24, end: 92},
    {text: 'Chipper', anchor: [6.4, 1.6, 1.1], box: {x: 1450, y: 280}, start: 112, end: 168},
  ])},
  {id: '03', from: S03.FROM, frames: S03.FRAMES, Scene: S03.Pulp3D, cam: S03.cam, text: sceneText('03', '3', ['Making', 'pulp'], S03.FRAMES, [
    {text: 'Chemicals', anchor: [-3.4, 3.8, 0.6], box: {x: 600, y: 520}, start: 70, end: 130},
    {text: 'Heat', anchor: [0.6, 0.75, 1.2], box: {x: 1450, y: 760}, start: 120, end: 168},
    {text: 'Fibres released', anchor: [0.7, 1.9, 1.0], box: {x: 1380, y: 330}, start: 170, end: 222},
  ])},
  {id: '04', from: S04.FROM, frames: S04.FRAMES, Scene: S04.Cleaning3D, cam: S04.cam, text: sceneText('04', '4', ['Cleaning', 'the fibres'], S04.FRAMES, [
    {text: 'Screen', anchor: [0.6, 0.95, 0.7], box: {x: 1450, y: 320}, start: 30, end: 92},
    {text: 'Clean fibres', anchor: [3.25, -1.15, -0.85], box: {x: 1400, y: 330}, start: 165, end: 206},
  ])},
];
