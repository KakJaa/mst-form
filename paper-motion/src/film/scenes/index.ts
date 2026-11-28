import type {FilmScene} from '../FullFilm';
import {sceneText} from '../filmText';
import * as S01 from './S01Forest';
import * as S02 from './S02Chips';
import * as S03 from './S03Pulp';
import * as S04 from './S04Cleaning';
import * as S07 from './S07Drying';
import * as S08 from './S08Finish';

export const SCENES_3D: FilmScene[] = [
  {id: '01', from: S01.FROM, frames: S01.FRAMES, Scene: S01.Forest3D, cam: S01.cam, text: sceneText('01', '1', ['From tree', 'to paper'], S01.FRAMES, [], {titleSize: 104})},
  {id: '02', from: S02.FROM, frames: S02.FRAMES, Scene: S02.Chips3D, cam: S02.cam, text: sceneText('02', '2', ['Logs to', 'wood chips'], S02.FRAMES, [
    {text: 'Debarking drum', anchor: [-0.6, 1.9, 1.35], box: {x: 1420, y: 330}, start: 24, end: 92},
    {text: 'Chipper', anchor: [6.4, 1.6, 1.1], box: {x: 1450, y: 280}, start: 112, end: 168},
  ])},
  {id: '03', from: S03.FROM, frames: S03.FRAMES, Scene: S03.Pulp3D, cam: S03.cam, text: sceneText('03', '3', ['Making', 'pulp'], S03.FRAMES, [
    {text: 'Chemicals', anchor: [-3.4, 3.8, 0.6], box: {x: 600, y: 520}, start: 64, end: 120},
    {text: 'Heat', anchor: [-0.5, 1.75, 1.5], box: {x: 1480, y: 620}, start: 124, end: 162},
    {text: 'Fibres released', anchor: [0.7, 1.9, 1.0], box: {x: 1380, y: 330}, start: 168, end: 208},
  ])},
  {id: '04', from: S04.FROM, frames: S04.FRAMES, Scene: S04.Cleaning3D, cam: S04.cam, text: sceneText('04', '4', ['Cleaning', 'the fibres'], S04.FRAMES, [
    {text: 'Screen', anchor: [0.6, 0.95, 0.7], box: {x: 1450, y: 320}, start: 30, end: 92},
    {text: 'Clean fibres', anchor: [3.25, -1.15, -0.85], box: {x: 1400, y: 330}, start: 165, end: 206},
  ])},
  {id: '07', from: S07.FROM, frames: S07.FRAMES, Scene: S07.Drying3D, cam: S07.cam, text: sceneText('07', '7', ['Drying and', 'smoothing'], S07.FRAMES, [
    {text: 'Heated cylinders', anchor: [4.6, 3.35, 1.3], box: {x: 1480, y: 720}, start: 50, end: 120},
    {text: 'Smoothing rollers', anchor: [11.4, 3.1, 1.3], box: {x: 1350, y: 720}, start: 160, end: 226},
  ])},
  {id: '08', from: S08.FROM, frames: S08.FRAMES, Scene: S08.Finish3D, cam: S08.cam, last: true, text: sceneText('08', '8', ['Paper is', 'ready!'], S08.FRAMES, [
    {text: 'Cutter', anchor: [4.6, 1.0, 0.9], box: {x: 1300, y: 300}, start: 40, end: 105},
  ], {holdTitle: true})},
];
