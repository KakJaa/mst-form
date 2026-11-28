// Master timeline from START_HERE.txt (frames @30fps, start inclusive, end exclusive).
export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;
export const TOTAL_FRAMES = 1800;

export const SCENES = [
  {id: '01', from: 0, to: 180, title: ['From tree', 'to paper'], caption: 'Have you ever wondered how a tree becomes a sheet of paper?'},
  {id: '02', from: 180, to: 390, title: ['Logs to', 'wood chips'], caption: 'Wood is collected, stripped of its bark and cut into tiny chips.'},
  {id: '03', from: 390, to: 630, title: ['Making', 'pulp'], caption: 'Heat and chemicals separate cellulose fibres from wood chips, creating pulp.'},
  {id: '04', from: 630, to: 840, title: ['Cleaning', 'the fibres'], caption: 'The pulp is washed and screened. It may be bleached for white paper.'},
  {id: '05', from: 840, to: 1080, title: ['Forming', 'the sheet'], caption: 'Watery pulp spreads over a moving mesh. Water drains, leaving a wet sheet.'},
  {id: '06', from: 1080, to: 1290, title: ['Pressing', 'out water'], caption: 'Powerful rollers squeeze out more water and compact the sheet.'},
  {id: '07', from: 1290, to: 1530, title: ['Drying and', 'smoothing'], caption: 'Heated cylinders dry the paper, and smoothing rollers give it an even surface.'},
  {id: '08', from: 1530, to: 1800, title: ['Paper is', 'ready!'], caption: "Finally, paper is rolled and cut into sheets. From the forest to your fingertips, that's how paper is made."},
] as const;

// Representative sample = scene 05 + scene 06, global frames [840, 1290).
export const SAMPLE_FROM = 840;
export const SAMPLE_TO = 1290;
export const SAMPLE_FRAMES = SAMPLE_TO - SAMPLE_FROM; // 450
export const SAMPLE_SPLIT = 1080 - SAMPLE_FROM; // local frame where scene 06 begins (240)

export const COLORS = {
  forest: '#245D38',
  leaf: '#91BC69',
  wood: '#BA8046',
  pulp: '#EBCB99',
  water: '#408BA5',
  paper: '#F7F3E8',
  steelBlue: '#2F6FA6',
  rail: '#F2C230',
  ink: '#0C1A12',
};
