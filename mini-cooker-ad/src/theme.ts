import {staticFile, delayRender, continueRender} from 'remotion';

// Fonts are bundled locally (SIL OFL: Plus Jakarta Sans, Fraunces).
export const FONT = 'JakartaLocal';
export const SERIF = 'FrauncesLocal';
if (typeof document !== 'undefined') {
  const h = delayRender('fonts');
  const faces = [
    new FontFace(FONT, `url(${staticFile('fonts/PlusJakartaSans.woff2')}) format('woff2')`, {weight: '200 800'}),
    new FontFace(SERIF, `url(${staticFile('fonts/Fraunces-Italic.woff2')}) format('woff2')`, {weight: '100 900', style: 'italic'}),
  ];
  Promise.all(faces.map((ff) => ff.load()))
    .then((loaded) => {
      loaded.forEach((ff) => (document as any).fonts.add(ff));
      continueRender(h);
    })
    .catch((e) => {
      console.error(e);
      continueRender(h);
    });
}
export const C = {
  cream: '#F6F0E4',
  cream2: '#EFE6D3',
  sage: '#9DB08A',
  sageDeep: '#5F7559',
  forest: '#2C3D31',
  wood: '#B07A4A',
  gold: '#F2C46D',
  ink: '#28261F',
  white: '#FFFDF8',
};
