// The catalogue of "Altamar Motors", a fictional classic-car dealer, shared by the server and the browser.
// The dealer, its prices, showrooms and workshop are invented; the cars are real models, with no relation
// to (or endorsement by) their makers. Trademarks belong to their owners.
// Display texts (names of colours, extras...) live in the i18n dictionaries; this file only holds data.

export const BRAND = 'Altamar Motors';
export const CURRENCY = 'EUR';

import { CLASSICS } from './classics.js';
import { photosFor } from './photos.js';

/**
 * The hero car (the only one with the turntable on the home page): the Volkswagen XL Sport, a one-off concept
 * shown at the 2014 Paris Motor Show. Its turntable is made of real video frames by Thesupermat (CC BY-SA 4.0,
 * Wikimedia Commons), shown as they are: only resized (assets-src/video/vw-xl-sport/pipeline/README.md). Figures: only those of Volkswagen's own press release for the concept's world
 * premiere (Volkswagen newsroom, "World premiere of the XL Sport", see CREDITS.md). The dealer has no relation
 * to Volkswagen; the price is as fictional as every other one.
 */
export const HERO = {
  id: 'vw-xl-sport', hero: true, make: 'Volkswagen', model: 'XL Sport', name: 'Volkswagen XL Sport',
  year: '2014', years: '2014', body: 'coupe', country: 'DE', basePrice: 245000,
  // Volkswagen's figures: 90° V-twin from the Ducati 1199 Superleggera, DOHC, 1,199 cc, 147 kW / 200 PS at up to
  // 11,000 rpm, 134 Nm; 7-speed DSG plus an intermediate gearbox (1.86); mid engine, rear-wheel drive; 890 kg;
  // 270 km/h; 0-100 km/h in 5.7 s; 4,291 x 1,847 x 1,152 mm, wheelbase 2,424 mm
  specs: {
    engine: 'xlSport', layout: 'vtwin', displacementCc: 1199, powerKw: 147, powerPs: 200, maxRpm: 11000, torqueNm: 134,
    gearbox: 7, gearboxKind: 'dsg', intermediateRatio: 1.86, drive: 'rwd', enginePosition: 'mid', weightKg: 890,
    topSpeedKmh: 270, accel0100: 5.7, lengthMm: 4291, widthMm: 1847, heightMm: 1152, wheelbaseMm: 2424,
  },
  source: { title: 'World premiere of the XL Sport', publisher: 'Volkswagen newsroom', url: 'https://www.volkswagen-newsroom.com/en/press-releases/world-premiere-of-the-xl-sport-1500' },
  colors: ['blue', 'red', 'silver', 'black'],
  defaults: { colorId: 'blue', wheelsId: 'original', interiorId: 'original' },
  // three stills of the same video (front three-quarter, side, rear three-quarter) for the catalogue card and the
  // galleries: extracted at 1920 x 1080 and only resized by scripts/prepare-photos.mjs, credited like the frames
  photos: photosFor('vw-xl-sport'),
  // client/public/spin/<id>/orig/NNN.webp: the original video, 748 frames per lap (every second video frame,
  // about 0.48° apart), 1600 x 900, untouched apart from the resize; `center`: where the zoom goes (fractions)
  spin: {
    frames: 748, path: 'spin/vw-xl-sport', center: { x: 0.5, y: 0.56 },
    credit: {
      author: 'Thesupermat', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      sourceUrl: "https://commons.wikimedia.org/wiki/File:Volkswagen_XL_sport_-_Mondial_de_l'Automobile_de_Paris_2014_-_031.webm",
    },
  },
};

/**
 * The Ford Model T: a catalogue car with real photos. It and the classics
 * (shared/classics.js) make up the catalogue. The car names are the real ones; prices and stock are invented. Only figures that are
 * well documented for each car are listed; a figure that is not certain is left out instead of guessed.
 * Prices are whole euros, VAT included. Every car is petrol-powered. `colors`: the paints offered for that car.
 */
export const FORD_T = {
  id: 'ford-model-t', make: 'Ford', model: 'Model T', name: 'Ford Model T',
  // the photos are of a 1911 car, but the entry stands for the model, so it is presented by its production run
  year: '1908–1927', years: '1908–1927', decade: 1910, body: 'convertible', country: 'US', basePrice: 38900,
  // Ford's own figures for the Model T: 2,896 cc (177 cu in) side-valve inline four, 20 hp, two-speed planetary
  // gearbox, rear-wheel drive, 100 in (2,540 mm) wheelbase
  specs: { engine: 'fordT', layout: 'inline4', displacementCc: 2896, cubicInches: 177, powerHp: 20, gearbox: 2, gearboxKind: 'planetary', drive: 'rwd', wheelbaseMm: 2540 },
  colors: ['maroon', 'black'],
  defaults: { colorId: 'maroon', wheelsId: 'original', interiorId: 'original' },
  photos: fordT1911(),
};

/**
 * Real photos of a 1911 Ford Model T convertible at the Yamazaki Mazak Museum of Machine Tools, by Hunini,
 * CC BY-SA 4.0, Wikimedia Commons. Resized to 1600 px WebP by scripts/prepare-photos.mjs (the originals are
 * 3840 x 2560 JPEG in assets-src/photos/). Shape of a photo, the same for any car that gets photos:
 *   { src (1600 px), card (720 x 405), thumb (360 x 240), width, height, view (i18n key gallery.views.*),
 *     subject (gallery.subjects.*, only the Ford) or year (optional, as the file page says),
 *     author, license, licenseUrl, sourceUrl, resized }
 * The other cars' photos are in shared/photos.js (generated).
 */
function fordT1911() {
  const views = [
    ['right-front', 'rightFront', 'right front'],
    ['front', 'front', 'front'],
    ['right-side', 'rightSide', 'right side'],
    ['right-rear', 'rightRear', 'right rear'],
    ['left-side', 'leftSide', 'left side'],
    ['left-front-01', 'leftFront', 'left front', ' 01'],
    ['left-front-02', 'leftFront', 'left front', ' 02'],
  ];
  return views.map(([file, view, words, n = '']) => ({
    src: `photos/ford-t-1911/${file}.webp`,
    card: `photos/ford-t-1911/${file}-card.webp`,
    thumb: `photos/ford-t-1911/${file}-thumb.webp`,
    width: 1600, height: 1067,
    view, subject: 'fordT1911',
    author: 'Hunini', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(`1911 Ford Model T Convertible ${words} view in THE YAMAZAKI MAZAK MUSEUM OF MACHINE TOOLS November 8, 2019${n}.jpg`.replaceAll(' ', '_'))}`,
    resized: true,
  }));
}

export const MODELS = [HERO, FORD_T, ...CLASSICS];

/** Paint colours. `hex` is used by the 3D paint material; `finish` changes clearcoat/metal flakes. */
export const COLORS = [
  { id: 'white', hex: '#ecebe6', finish: 'solid', price: 0 },
  { id: 'black', hex: '#0d0f12', finish: 'solid', price: 0 },
  { id: 'red', hex: '#a3141a', finish: 'solid', price: 0 },
  { id: 'silver', hex: '#a9adb1', finish: 'metallic', price: 1900 },
  { id: 'blue', hex: '#1f3f73', finish: 'metallic', price: 1900 },
  { id: 'green', hex: '#2f4a3a', finish: 'metallic', price: 1900 },
  { id: 'gold', hex: '#a08452', finish: 'metallic', price: 1900 },
  // the Ford Model T's own maroon (the colour of the 3D model), offered only on that car
  { id: 'maroon', hex: '#5f0d0d', finish: 'solid', price: 0 },
];

/** The cars keep their original wheels and interior; the configurator hides a choice with a single option. */
export const WHEELS = [
  { id: 'original', price: 0 },
];

export const INTERIORS = [
  { id: 'original', price: 0 },
];

/** Extras for a classic car. `models` lists the models that offer it (null = every model). */
export const EXTRAS = [
  { id: 'dossier', price: 450, models: null },
  { id: 'detailing', price: 690, models: null },
  { id: 'cover', price: 380, models: null },
  { id: 'transport', price: 1200, models: null },
  { id: 'warranty', price: 2400, models: null },
];

/** Fictional restoration workshop where every car is prepared before delivery. Real coordinates of the city, invented site. */
export const FACTORY = { id: 'factory', name: 'Altamar Workshop', city: 'Zaragoza', lat: 41.6488, lng: -0.8891 };

// Waypoints along sensible motorway corridors (hard-coded, no routing API). City centres, approximate.
const P = {
  zaragoza: [41.6488, -0.8891],
  calatayud: [41.3533, -1.6430],
  medinaceli: [41.1717, -2.4339],
  guadalajara: [40.6330, -3.1669],
  madrid: [40.4168, -3.7038],
  fraga: [41.5222, 0.3497],
  lleida: [41.6176, 0.6200],
  igualada: [41.5786, 1.6172],
  barcelona: [41.3874, 2.1686],
  teruel: [40.3456, -1.1065],
  segorbe: [39.8516, -0.4890],
  sagunto: [39.6796, -0.2734],
  valencia: [39.4699, -0.3763],
  manzanares: [38.9993, -3.3699],
  bailen: [38.0937, -3.7759],
  cordoba: [37.8882, -4.7794],
  ecija: [37.5422, -5.0826],
  sevilla: [37.3891, -5.9845],
  tudela: [42.0617, -1.6047],
  logrono: [42.4627, -2.4450],
  miranda: [42.6866, -2.9467],
  bilbao: [43.2630, -2.9350],
  lucena: [37.4088, -4.4852],
  antequera: [37.0194, -4.5612],
  malaga: [36.7213, -4.4214],
};

/** Fictional dealerships in real Spanish cities. `route` = waypoints from the factory to the dealership. */
export const DEALERSHIPS = [
  { id: 'mad', name: 'Altamar Studio Madrid', city: 'Madrid', route: ['zaragoza', 'calatayud', 'medinaceli', 'guadalajara', 'madrid'] },
  { id: 'bcn', name: 'Altamar Studio Barcelona', city: 'Barcelona', route: ['zaragoza', 'fraga', 'lleida', 'igualada', 'barcelona'] },
  { id: 'vlc', name: 'Altamar Studio Valencia', city: 'Valencia', route: ['zaragoza', 'teruel', 'segorbe', 'sagunto', 'valencia'] },
  { id: 'svq', name: 'Altamar Studio Sevilla', city: 'Sevilla', route: ['zaragoza', 'calatayud', 'medinaceli', 'guadalajara', 'madrid', 'manzanares', 'bailen', 'cordoba', 'ecija', 'sevilla'] },
  { id: 'bio', name: 'Altamar Studio Bilbao', city: 'Bilbao', route: ['zaragoza', 'tudela', 'logrono', 'miranda', 'bilbao'] },
  { id: 'agp', name: 'Altamar Studio Málaga', city: 'Málaga', route: ['zaragoza', 'calatayud', 'medinaceli', 'guadalajara', 'madrid', 'manzanares', 'bailen', 'cordoba', 'lucena', 'antequera', 'malaga'] },
].map((d) => {
  const route = d.route.map((k) => P[k]);
  const [lat, lng] = route[route.length - 1];
  return { ...d, lat, lng, route };
});

export const modelById = (id) => MODELS.find((m) => m.id === id);
export const colorById = (id) => COLORS.find((c) => c.id === id);
export const wheelsById = (id) => WHEELS.find((w) => w.id === id);
export const interiorById = (id) => INTERIORS.find((i) => i.id === id);
export const extraById = (id) => EXTRAS.find((e) => e.id === id);
export const dealershipById = (id) => DEALERSHIPS.find((d) => d.id === id);
export const extrasForModel = (modelId) => EXTRAS.filter((e) => !e.models || e.models.includes(modelId));
/** The paints offered for a model, in the model's own order. */
export const colorsForModel = (modelId) => (modelById(modelId)?.colors ?? []).map(colorById).filter(Boolean);
