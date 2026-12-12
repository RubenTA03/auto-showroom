// The catalogue of classics on sale at the fictional dealer: real cars, invented prices and stock.
// Only figures that are well documented for that exact version are given. When a figure is uncertain (several
// engines in the same years, gross vs net horsepower, a value I could not pin down) it is left out instead of
// guessed, and the interface simply does not show that row.
//
// One row per car: [make, model, years, body, country, engine layout, turbo, displacement cc, power PS, price €]
// body: coupe | saloon2 | saloon4 | roadster | convertible | hatch | offroad | van
// country: ISO code of the maker's country. layout: i18n key under specs.layouts. turbo: 1 = turbocharged.
// Prices: whole euros, VAT included, fictional (plausible for a car in good condition, not a valuation).
import { photosFor } from './photos.js';

const ROWS = [
  ['Mercedes-Benz', '300 SL (W198)', '1954–1957', 'coupe', 'DE', 'inline6', 0, 2996, 215, 1350000],
  ['Mercedes-Benz', '280 SL (W113)', '1968–1971', 'roadster', 'DE', 'inline6', 0, 2778, 170, 129000],
  ['Mercedes-Benz', '190 E 2.3-16', '1983–1988', 'saloon4', 'DE', 'inline4', 0, 2299, 185, 44900],
  ['Porsche', '356 B 1600', '1959–1963', 'coupe', 'DE', 'flat4', 0, 1582, null, 109000],
  ['Porsche', '911 Turbo (930)', '1975–1977', 'coupe', 'DE', 'flat6', 1, 2994, 260, 189000],
  ['Porsche', '911 Carrera RS 2.7', '1972–1973', 'coupe', 'DE', 'flat6', 0, 2687, 210, 595000],
  ['Porsche', '959', '1986–1988', 'coupe', 'DE', 'flat6', 1, 2849, 450, 1650000],
  ['BMW', '2002', '1968–1976', 'saloon2', 'DE', 'inline4', 0, 1990, 100, 24900],
  ['BMW', 'M3 (E30)', '1986–1991', 'saloon2', 'DE', 'inline4', 0, 2302, 200, 94900],
  ['BMW', '3.0 CSL', '1971–1975', 'coupe', 'DE', 'inline6', 0, null, null, 249000],
  ['Volkswagen', 'Beetle 1200', '1961–1965', 'saloon2', 'DE', 'flat4', 0, 1192, 34, 14500],
  ['Volkswagen', 'Type 2 (T1)', '1950–1967', 'van', 'DE', 'flat4', 0, null, null, 59900],
  ['Volkswagen', 'Golf GTI (Mk1)', '1976–1983', 'hatch', 'DE', 'inline4', 0, 1588, 110, 29900],
  ['Audi', 'quattro', '1980–1991', 'coupe', 'DE', 'inline5', 1, 2144, 200, 89900],
  ['Jaguar', 'E-Type Series 1 3.8', '1961–1964', 'coupe', 'GB', 'inline6', 0, 3781, null, 169000],
  ['Jaguar', 'XJ6 Series 1', '1968–1973', 'saloon4', 'GB', 'inline6', 0, null, null, 19900],
  ['Aston Martin', 'DB5', '1963–1965', 'coupe', 'GB', 'inline6', 0, 3995, null, 795000],
  ['Austin-Healey', '3000', '1959–1967', 'roadster', 'GB', 'inline6', 0, 2912, null, 79900],
  ['Mini', 'Cooper S 1275', '1964–1971', 'saloon2', 'GB', 'inline4', 0, 1275, null, 34900],
  ['Lotus', 'Elan', '1962–1973', 'roadster', 'GB', 'inline4', 0, 1558, null, 49900],
  ['Lotus', 'Esprit S1', '1976–1978', 'coupe', 'GB', 'inline4', 0, 1973, null, 69900],
  ['MG', 'MGB', '1962–1980', 'roadster', 'GB', 'inline4', 0, 1798, null, 22900],
  ['Triumph', 'TR6', '1968–1976', 'roadster', 'GB', 'inline6', 0, 2498, null, 32900],
  ['Land Rover', 'Series I', '1948–1958', 'offroad', 'GB', 'inline4', 0, null, null, 44900],
  ['Range Rover', 'Classic (first generation)', '1970–1996', 'offroad', 'GB', 'v8', 0, null, null, 49900],
  ['Ferrari', 'Dino 246 GT', '1969–1974', 'coupe', 'IT', 'v6', 0, 2419, 195, 395000],
  ['Ferrari', 'Testarossa', '1984–1991', 'coupe', 'IT', 'flat12', 0, 4943, 390, 169000],
  ['Ferrari', 'F40', '1987–1992', 'coupe', 'IT', 'v8', 1, 2936, 478, 2450000],
  ['Lamborghini', 'Miura P400', '1966–1969', 'coupe', 'IT', 'v12', 0, 3929, 350, 1450000],
  ['Lamborghini', 'Countach LP400', '1974–1978', 'coupe', 'IT', 'v12', 0, 3929, 375, 1190000],
  ['Alfa Romeo', 'Giulia Sprint GT', '1963–1966', 'coupe', 'IT', 'inline4', 0, 1570, 106, 54900],
  ['Lancia', 'Stratos HF', '1973–1978', 'coupe', 'IT', 'v6', 0, 2418, null, 549000],
  ['Lancia', 'Delta HF Integrale', '1987–1994', 'hatch', 'IT', 'inline4', 1, 1995, null, 69900],
  ['Fiat', 'Nuova 500', '1957–1975', 'saloon2', 'IT', 'inline2', 0, null, null, 11900],
  ['Fiat', '124 Sport Spider', '1966–1985', 'roadster', 'IT', 'inline4', 0, null, null, 21900],
  ['Citroën', '2CV', '1948–1990', 'saloon4', 'FR', 'flat2', 0, null, null, 9900],
  ['Citroën', 'DS 21', '1965–1972', 'saloon4', 'FR', 'inline4', 0, 2175, null, 39900],
  ['Alpine', 'A110', '1962–1977', 'coupe', 'FR', 'inline4', 0, null, null, 89900],
  ['Renault', '5 Turbo', '1980–1984', 'hatch', 'FR', 'inline4', 1, 1397, 160, 119000],
  ['Peugeot', '205 GTI 1.9', '1986–1994', 'hatch', 'FR', 'inline4', 0, 1905, null, 24900],
  ['SEAT', '600', '1957–1973', 'saloon2', 'ES', 'inline4', 0, null, null, 9900],
  ['Pegaso', 'Z-102', '1951–1958', 'coupe', 'ES', 'v8', 0, null, null, 950000],
  ['Volvo', 'P1800', '1961–1973', 'coupe', 'SE', 'inline4', 0, null, null, 39900],
  ['Saab', '900 Turbo', '1978–1993', 'hatch', 'SE', 'inline4', 1, null, null, 19900],
  ['Ford', 'Mustang GT 289', '1965–1966', 'coupe', 'US', 'v8', 0, 4728, null, 62000],
  ['Ford', 'Thunderbird', '1955–1957', 'convertible', 'US', 'v8', 0, null, null, 54900],
  ['Ford', 'GT40', '1964–1969', 'coupe', 'US', 'v8', 0, null, null, 4900000],
  ['Shelby', 'Cobra 427', '1965–1967', 'roadster', 'US', 'v8', 0, 6997, null, 1750000],
  ['Chevrolet', 'Bel Air', '1955–1957', 'saloon2', 'US', 'v8', 0, null, null, 49900],
  ['Chevrolet', 'Corvette Sting Ray (C2)', '1963–1967', 'coupe', 'US', 'v8', 0, null, null, 98000],
  ['Chevrolet', 'Camaro (first generation)', '1967–1969', 'coupe', 'US', 'v8', 0, null, null, 54900],
  ['Oldsmobile', 'Cutlass Supreme 350', '1971', 'saloon4', 'US', 'v8', 0, 5735, null, 27900],
  ['Pontiac', 'GTO', '1964–1967', 'coupe', 'US', 'v8', 0, 6372, null, 59900],
  ['Dodge', 'Charger (second generation)', '1968–1970', 'coupe', 'US', 'v8', 0, null, null, 89900],
  ['Plymouth', 'Barracuda', '1970–1974', 'coupe', 'US', 'v8', 0, null, null, 64900],
  ['Toyota', '2000GT', '1967–1970', 'coupe', 'JP', 'inline6', 0, 1988, 150, 995000],
  ['Toyota', 'Land Cruiser FJ40', '1960–1984', 'offroad', 'JP', 'inline6', 0, null, null, 54900],
  ['Datsun', '240Z', '1969–1973', 'coupe', 'JP', 'inline6', 0, 2393, null, 49900],
  ['Mazda', 'RX-7 (first generation)', '1978–1985', 'coupe', 'JP', 'rotary', 0, null, null, 24900],
  ['Honda', 'NSX', '1990–1997', 'coupe', 'JP', 'v6', 0, 2977, 280, 119000],
  ['Nissan', 'Skyline GT-R (R32)', '1989–1994', 'coupe', 'JP', 'inline6', 1, 2568, 280, 74900],
];

const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const PAINTS = ['red', 'white', 'black', 'silver', 'blue', 'green'];

export const CLASSICS = ROWS.map(([make, model, years, body, country, layout, turbo, cc, ps, price]) => {
  const specs = { layout };
  if (turbo) specs.turbo = true;
  if (cc) specs.displacementCc = cc;
  if (ps) specs.powerPs = ps;
  const id = slug(`${make} ${model}`);
  const photos = photosFor(id);
  return {
    id,
    make, model, name: `${make} ${model}`, year: years, years, body, country,
    basePrice: price, specs,
    colors: PAINTS,
    defaults: { colorId: PAINTS[0], wheelsId: 'original', interiorId: 'original' },
    ...(photos && { photos }),
  };
});
