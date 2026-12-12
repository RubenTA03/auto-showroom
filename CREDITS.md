# Credits

Altamar Motors is a fictional dealership: this is a portfolio demo, not a shop. It has no relation to, and is not
endorsed by, Volkswagen, Ford or any other car maker named in the catalogue. The model names are used only to say
which real car each entry, picture or photo depicts; those names and trademarks belong to their owners. Prices,
stock, dealerships, orders and deliveries are invented.

The car on the home page, the **Volkswagen XL Sport** (a 2014 concept car shown at the Paris Motor Show), is shown
with **frames of a real video** by a third party, credited below and next to the viewer. The **exploded view**
("despiece") is an **illustrative schematic of the XL Sport's engine and transmission drawn in code** for this
site: no third-party 3D model or texture is used, and it is not a part-by-part replica. The XL Sport figures come
from Volkswagen's press release (below). My work is the frame extraction (the frames are only resized, not retouched), the
turntable player, the drawn dealership of the scroll tour, the schematic and the web app itself. The **photos** in the galleries are real photographs by
third parties from Wikimedia Commons (CC BY-SA, CC BY, CC0 or public domain), each one credited below.

## Video: the home turntable (Volkswagen XL Sport)

"Volkswagen XL sport - Mondial de l'Automobile de Paris 2014 - 031.webm" by **Thesupermat**, from
[Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Volkswagen_XL_sport_-_Mondial_de_l'Automobile_de_Paris_2014_-_031.webm),
licensed under [Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/).

**Changes (the frames are only resized):** 748 frames, every second frame of one lap around the car (video
frames 70 to 1565), each one a real frame of the video, none interpolated, were **resized** from 1920 × 1080 to
1600 × 900 and saved as WebP (quality 64). Nothing else was changed: no stabilising, no crop, no cut-out, no
relighting, darkening or vignette, no recolouring. The stand, the visitors and the hand-held camera's shake are as
filmed. The lap was renumbered to open on a rear three-quarter view (frame 0 is video frame 1110). On the page the
player cross-fades the two neighbouring frames for in-between angles while it turns (a display effect, not a
change to the files). The car's real paint is blue; the site offers no other colour on these frames. Earlier
versions of the site used stabilised, darkened and recoloured frames; those were removed. The scripts are in
`assets-src/video/vw-xl-sport/pipeline/`.

**Share-alike:** the derived frames (`client/public/spin/vw-xl-sport/orig/000–747.webp`) are adaptations of a
CC BY-SA 4.0 work and are licensed under the same CC BY-SA 4.0 licence.

## Simulated paint in the configurator

Four catalogue photos have a paint mask made for this site (`client/public/paint/<car>/<photo>.png`, built by
`scripts/build-paint-masks.mjs` from `assets-src/paint/masks.json`): ferrari-f40/right-front,
nissan-skyline-gt-r-r32/left-front, mercedes-benz-190-e-2-3-16/right-front and datsun-240z/right-front. The outlines of the
F40 and R32 masks were made offline with SAM 2.1 small (Segment Anything Model 2.1, hiera-small, by Meta, licensed
Apache-2.0, https://huggingface.co/facebook/sam2.1-hiera-small) through `scripts/sam-paint-outlines.py`; only the
resulting images (`assets-src/paint/sam/`) are kept, and the model is not shipped with the site. The masks and
the recoloured views drawn from them in the browser are adaptations of those photos (credited below) and are shared
under each photo's own licence. The page labels every recoloured view "Colour preview (simulated)" and links back to
the original photo, which is never changed on disk.

## Scroll tour of the home ("Recorrido")

The dealership in the tour (façade, sign, doors, showroom, lamps, desk) is **drawn in HTML and CSS** for this site;
it is not a photo and depicts no real building. Inside it, the tour shows only real images, each with its credit
next to it:

- Mercedes-Benz 300 SL (W198): `mercedes-benz-300-sl-w198/right-front.webp` by Tony Hisgett from Birmingham, UK,
  CC BY 2.0 (the first photo of that car in the table below).
- Jaguar E-Type Series 1 3.8: `jaguar-e-type-series-1-3-8/left-front.webp` by Thesupermat, CC BY-SA 3.0 (likewise).
- Volkswagen XL Sport: frame 0 of the video above, by Thesupermat, CC BY-SA 4.0, only resized.
- The engine behind the XL Sport panel is the still of the exploded view (`models/xl-sport-drivetrain.webp`), the
  schematic drawn in code described below, and it is labelled "illustrative, not a photo" in the tour.

The tour's floor reflections are CSS mirror copies of those same images, faded out; they are not separate photos.

## Figures of the Volkswagen XL Sport

The spec sheet, the exploded view's spec card and its part descriptions use only the figures published by
Volkswagen: Volkswagen newsroom, "World premiere of the XL Sport",
<https://www.volkswagen-newsroom.com/en/press-releases/world-premiere-of-the-xl-sport-1500>. Engine: 90° V-twin
adapted from the Ducati 1199 Superleggera, DOHC, 1,199 cc, 147 kW (200 PS) up to 11,000 rpm, 134 Nm; 7-speed DSG plus
an intermediate gearbox (1.86); mid engine, rear-wheel drive; 890 kg; 270 km/h; 0–100 km/h in 5.7 s;
4,291 × 1,847 × 1,152 mm, wheelbase 2,424 mm. Nothing about the engine's internals beyond that is claimed.

## Exploded view: the schematic

Drawn procedurally with three.js in `client/src/despiece/schematic.js` (cylinders, pistons, rods, DOHC heads with
two camshafts each, crankshaft, crankcase, simplified intake and exhaust, the intermediate gearbox and the DSG as
labelled blocks, the rear axle). The still `client/public/models/xl-sport-drivetrain.webp` is a screenshot of that
schematic. The lighting uses three.js's built-in `RoomEnvironment` and the ambient occlusion its own `GTAOPass` (three.js examples, MIT, part of the same package); no HDR image or other third-party asset ships. All the shapes are drawn here; the gear tooth counts and other details beyond the press release are illustrative.

**Not shipped:** the offline render harness in `client/render/` (never built into the site) still loads a test model,
"Ford T" by badmacpanda ([Sketchfab](https://sketchfab.com/3d-models/ford-t-c6eae474b2844dc8a899ca17a850bada),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), from `assets-src/render-public/assets3d/ford-model-t.glb`.
The site no longer serves this model or anything rendered from it.

## Photographs

Seven photos of a **1911 Ford Model T convertible** at the Yamazaki Mazak Museum of Machine Tools (Japan), taken on
8 November 2019 by **Hunini**, from Wikimedia Commons, licensed under
[Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/).
**Changes:** each photo was resized to 1600 px wide and re-encoded as WebP, plus a 720 × 405 card picture and a 360 × 240 thumbnail
(`scripts/prepare-photos.mjs`); nothing else was edited. The resized files are under the same licence. The gallery
credits every photo next to it, with links to the licence and to its page.

| File in the app (`client/public/photos/ford-t-1911/`) | Original on Wikimedia Commons |
|---|---|
| `right-front.webp` | [1911 Ford Model T Convertible right front view in THE YAMAZAKI MAZAK MUSEUM OF MACHINE TOOLS November 8, 2019.jpg](https://commons.wikimedia.org/wiki/File:1911_Ford_Model_T_Convertible_right_front_view_in_THE_YAMAZAKI_MAZAK_MUSEUM_OF_MACHINE_TOOLS_November_8%2C_2019.jpg) |
| `front.webp` | [1911 Ford Model T Convertible front view in THE YAMAZAKI MAZAK MUSEUM OF MACHINE TOOLS November 8, 2019.jpg](https://commons.wikimedia.org/wiki/File:1911_Ford_Model_T_Convertible_front_view_in_THE_YAMAZAKI_MAZAK_MUSEUM_OF_MACHINE_TOOLS_November_8%2C_2019.jpg) |
| `right-side.webp` | [1911 Ford Model T Convertible right side view in THE YAMAZAKI MAZAK MUSEUM OF MACHINE TOOLS November 8, 2019.jpg](https://commons.wikimedia.org/wiki/File:1911_Ford_Model_T_Convertible_right_side_view_in_THE_YAMAZAKI_MAZAK_MUSEUM_OF_MACHINE_TOOLS_November_8%2C_2019.jpg) |
| `right-rear.webp` | [1911 Ford Model T Convertible right rear view in THE YAMAZAKI MAZAK MUSEUM OF MACHINE TOOLS November 8, 2019.jpg](https://commons.wikimedia.org/wiki/File:1911_Ford_Model_T_Convertible_right_rear_view_in_THE_YAMAZAKI_MAZAK_MUSEUM_OF_MACHINE_TOOLS_November_8%2C_2019.jpg) |
| `left-side.webp` | [1911 Ford Model T Convertible left side view in THE YAMAZAKI MAZAK MUSEUM OF MACHINE TOOLS November 8, 2019.jpg](https://commons.wikimedia.org/wiki/File:1911_Ford_Model_T_Convertible_left_side_view_in_THE_YAMAZAKI_MAZAK_MUSEUM_OF_MACHINE_TOOLS_November_8%2C_2019.jpg) |
| `left-front-01.webp` | [1911 Ford Model T Convertible left front view in THE YAMAZAKI MAZAK MUSEUM OF MACHINE TOOLS November 8, 2019 01.jpg](https://commons.wikimedia.org/wiki/File:1911_Ford_Model_T_Convertible_left_front_view_in_THE_YAMAZAKI_MAZAK_MUSEUM_OF_MACHINE_TOOLS_November_8%2C_2019_01.jpg) |
| `left-front-02.webp` | [1911 Ford Model T Convertible left front view in THE YAMAZAKI MAZAK MUSEUM OF MACHINE TOOLS November 8, 2019 02.jpg](https://commons.wikimedia.org/wiki/File:1911_Ford_Model_T_Convertible_left_front_view_in_THE_YAMAZAKI_MAZAK_MUSEUM_OF_MACHINE_TOOLS_November_8%2C_2019_02.jpg) |

### Photos of the other catalogue cars

Real photographs from Wikimedia Commons, one table row per photo with its author, licence and file page; author and
licence were read from each file page's metadata (Commons API), not guessed. Only CC0, public domain, CC BY and
CC BY-SA files were taken. **Share-alike:** the resized copies of the CC BY-SA photos are under the same CC BY-SA
licence as their original. **Changes:** each photo was downloaded as a Commons thumbnail (1920 px wide), resized to
1600 px wide (a few very detailed ones to 1400 or 1200 px, to keep each file under about 360 KB) and re-encoded as
WebP, plus a 720 × 405 card picture and a 360 × 240 thumbnail (both cropped to fill),
by `scripts/fetch-photos.mjs` and `scripts/prepare-photos.mjs`; nothing else was edited. The gallery shows each
photo's credit next to it, with links to the licence and to the file page. The downloads are kept in
`assets-src/photos/<car>/` and listed in `assets-src/photos/manifest.json`.

<!-- catalogue-photos:start (generated by scripts/prepare-photos.mjs) -->
| Car | File in the app (`client/public/photos/<car>/`) | Author | Licence | Original on Wikimedia Commons |
|---|---|---|---|---|
| Volkswagen XL Sport (still of the home page video, only resized) | `vw-xl-sport/left-front.webp` | Thesupermat | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Volkswagen XL sport - Mondial de l'Automobile de Paris 2014 - 031.webm](https://commons.wikimedia.org/wiki/File:Volkswagen_XL_sport_-_Mondial_de_l'Automobile_de_Paris_2014_-_031.webm) |
| Volkswagen XL Sport (still of the home page video, only resized) | `vw-xl-sport/left-side.webp` | Thesupermat | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Volkswagen XL sport - Mondial de l'Automobile de Paris 2014 - 031.webm](https://commons.wikimedia.org/wiki/File:Volkswagen_XL_sport_-_Mondial_de_l'Automobile_de_Paris_2014_-_031.webm) |
| Volkswagen XL Sport (still of the home page video, only resized) | `vw-xl-sport/right-rear.webp` | Thesupermat | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Volkswagen XL sport - Mondial de l'Automobile de Paris 2014 - 031.webm](https://commons.wikimedia.org/wiki/File:Volkswagen_XL_sport_-_Mondial_de_l'Automobile_de_Paris_2014_-_031.webm) |
| Mercedes-Benz 300 SL (W198) | `mercedes-benz-300-sl-w198/right-front.webp` | Tony Hisgett from Birmingham, UK | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1955 Mercedes Benz 300SL (31841120395).jpg](https://commons.wikimedia.org/wiki/File:1955_Mercedes_Benz_300SL_(31841120395).jpg) |
| Mercedes-Benz 300 SL (W198) | `mercedes-benz-300-sl-w198/front.webp` | Morio | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Mercedes-Benz 300SL front-right 2016 Shanghai Auto Museum.jpg](https://commons.wikimedia.org/wiki/File:Mercedes-Benz_300SL_front-right_2016_Shanghai_Auto_Museum.jpg) |
| Mercedes-Benz 280 SL (W113) | `mercedes-benz-280-sl-w113/left-front.webp` | AlfvanBeem | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) | [1969 Mercedes-Benz 280SL Automatic AL-84-19.JPG](https://commons.wikimedia.org/wiki/File:1969_Mercedes-Benz_280SL_Automatic_AL-84-19.JPG) |
| Mercedes-Benz 280 SL (W113) | `mercedes-benz-280-sl-w113/right-front.webp` | OSX | Public domain | [1969 Mercedes-Benz 280 SL (W 113) roadster (2011-10-31) 01.jpg](https://commons.wikimedia.org/wiki/File:1969_Mercedes-Benz_280_SL_(W_113)_roadster_(2011-10-31)_01.jpg) |
| Mercedes-Benz 280 SL (W113) | `mercedes-benz-280-sl-w113/left-rear.webp` | OSX | Public domain | [1969 Mercedes-Benz 280 SL (W 113) roadster (2011-10-31) 02.jpg](https://commons.wikimedia.org/wiki/File:1969_Mercedes-Benz_280_SL_(W_113)_roadster_(2011-10-31)_02.jpg) |
| Mercedes-Benz 190 E 2.3-16 | `mercedes-benz-190-e-2-3-16/right-front.webp` | Charlie from United Kingdom | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1986 Mercedes 190E 2.3 16 Cosworth (16009599658).jpg](https://commons.wikimedia.org/wiki/File:1986_Mercedes_190E_2.3_16_Cosworth_(16009599658).jpg) |
| Mercedes-Benz 190 E 2.3-16 | `mercedes-benz-190-e-2-3-16/right-rear.webp` | FotoSleuth | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Mercedes-Benz 190E 2.3 16v 'Cosworth' (36950997826).jpg](https://commons.wikimedia.org/wiki/File:Mercedes-Benz_190E_2.3_16v_%27Cosworth%27_(36950997826).jpg) |
| Porsche 356 B 1600 | `porsche-356-b-1600/right-front.webp` | Sicnag | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1960 Porsche 356B Coupe (16159587354).jpg](https://commons.wikimedia.org/wiki/File:1960_Porsche_356B_Coupe_(16159587354).jpg) |
| Porsche 356 B 1600 | `porsche-356-b-1600/left-rear.webp` | allen watkin from London, UK | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | [1963 Porsche 356B 90 (T6), rear.jpg](https://commons.wikimedia.org/wiki/File:1963_Porsche_356B_90_(T6),_rear.jpg) |
| Porsche 911 Turbo (930) | `porsche-911-turbo-930/left-front.webp` | MrWalkr | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1975 Porsche 911 Turbo 930.jpg](https://commons.wikimedia.org/wiki/File:1975_Porsche_911_Turbo_930.jpg) |
| Porsche 911 Turbo (930) | `porsche-911-turbo-930/right-front.webp` | MrWalkr | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1977 Porsche 911 (930) Turbo 3.0.jpg](https://commons.wikimedia.org/wiki/File:1977_Porsche_911_(930)_Turbo_3.0.jpg) |
| Porsche 911 Carrera RS 2.7 | `porsche-911-carrera-rs-2-7/left-front.webp` | MrWalkr | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1972 Porsche 911 Carrera RS 2.7.jpg](https://commons.wikimedia.org/wiki/File:1972_Porsche_911_Carrera_RS_2.7.jpg) |
| Porsche 911 Carrera RS 2.7 | `porsche-911-carrera-rs-2-7/front.webp` | Calreyn88 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1972 Porsche 911 Carrera 2.7 RS.jpg](https://commons.wikimedia.org/wiki/File:1972_Porsche_911_Carrera_2.7_RS.jpg) |
| Porsche 911 Carrera RS 2.7 | `porsche-911-carrera-rs-2-7/right-front.webp` | Calreyn88 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1973 Porsche 911 Carrera RS 1.jpg](https://commons.wikimedia.org/wiki/File:1973_Porsche_911_Carrera_RS_1.jpg) |
| Porsche 959 | `porsche-959/left-front.webp` | ilikewaffles11 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Porsche 959 (25869848833).jpg](https://commons.wikimedia.org/wiki/File:Porsche_959_(25869848833).jpg) |
| Porsche 959 | `porsche-959/left-rear.webp` | ilikewaffles11 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Porsche 959 (26380347182).jpg](https://commons.wikimedia.org/wiki/File:Porsche_959_(26380347182).jpg) |
| Porsche 959 | `porsche-959/right-front.webp` | Rutger van der Maar from Leiden, The Netherlands | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1988 Porsche 959 (14487003054).jpg](https://commons.wikimedia.org/wiki/File:1988_Porsche_959_(14487003054).jpg) |
| BMW 2002 | `bmw-2002/right-front.webp` | OWS Photography | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [BMW 2002 Washington DC Metro Area, USA (1).jpg](https://commons.wikimedia.org/wiki/File:BMW_2002_Washington_DC_Metro_Area,_USA_(1).jpg) |
| BMW 2002 | `bmw-2002/left-rear.webp` | Ssu | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1975 BMW 2002 2.0 litre.jpg](https://commons.wikimedia.org/wiki/File:1975_BMW_2002_2.0_litre.jpg) |
| BMW M3 (E30) | `bmw-m3-e30/right-front.webp` | Mr.choppers | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [1988 BMW M3 in Greenpoint, front right.jpg](https://commons.wikimedia.org/wiki/File:1988_BMW_M3_in_Greenpoint,_front_right.jpg) |
| BMW 3.0 CSL | `bmw-3-0-csl/left-front.webp` | Calreyn88 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1974 BMW 3.0 CSL.jpg](https://commons.wikimedia.org/wiki/File:1974_BMW_3.0_CSL.jpg) |
| BMW 3.0 CSL | `bmw-3-0-csl/right-front.webp` | Tony Hisgett from Birmingham, UK | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [BMW 3.0 CSL (54128070598).jpg](https://commons.wikimedia.org/wiki/File:BMW_3.0_CSL_(54128070598).jpg) |
| Volkswagen Type 2 (T1) | `volkswagen-type-2-t1/right-front.webp` | Jessica Merz | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | ['56 Deluxe.jpg](https://commons.wikimedia.org/wiki/File:%2756_Deluxe.jpg) |
| Volkswagen Type 2 (T1) | `volkswagen-type-2-t1/left-rear.webp` | Jessica Merz | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | ['56 Deluxe back.jpg](https://commons.wikimedia.org/wiki/File:%2756_Deluxe_back.jpg) |
| Volkswagen Type 2 (T1) | `volkswagen-type-2-t1/left-front.webp` | sv1ambo | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1964 Volkswagen T1 Transporter (Type 2) (5095834671).jpg](https://commons.wikimedia.org/wiki/File:1964_Volkswagen_T1_Transporter_(Type_2)_(5095834671).jpg) |
| Volkswagen Golf GTI (Mk1) | `volkswagen-golf-gti-mk1/left-front.webp` | Vauxford | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1979 Volkswagen Golf GTi 1.6 Front.jpg](https://commons.wikimedia.org/wiki/File:1979_Volkswagen_Golf_GTi_1.6_Front.jpg) |
| Volkswagen Golf GTI (Mk1) | `volkswagen-golf-gti-mk1/right-rear.webp` | Vauxford | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1979 Volkswagen Golf GTi 1.6 Rear.jpg](https://commons.wikimedia.org/wiki/File:1979_Volkswagen_Golf_GTi_1.6_Rear.jpg) |
| Volkswagen Golf GTI (Mk1) | `volkswagen-golf-gti-mk1/right-side.webp` | tonysphotos (Flickr) | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | [1982 VW Mk1 Golf GTi 02.jpg](https://commons.wikimedia.org/wiki/File:1982_VW_Mk1_Golf_GTi_02.jpg) |
| Audi quattro | `audi-quattro/front.webp` | Daniel Milner | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1988 Audi Quattro in Red - Front.jpg](https://commons.wikimedia.org/wiki/File:1988_Audi_Quattro_in_Red_-_Front.jpg) |
| Audi quattro | `audi-quattro/rear.webp` | Daniel Milner | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1986 Audi Quattro in Blue - Back.jpg](https://commons.wikimedia.org/wiki/File:1986_Audi_Quattro_in_Blue_-_Back.jpg) |
| Audi quattro | `audi-quattro/right-front.webp` | Kieran White from Manchester, England | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1985 Audi Quattro (14960049476).jpg](https://commons.wikimedia.org/wiki/File:1985_Audi_Quattro_(14960049476).jpg) |
| Jaguar E-Type Series 1 3.8 | `jaguar-e-type-series-1-3-8/left-front.webp` | Thesupermat | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Paris - Bonhams 2013 - Jaguar e-type série 1 3.8 litre coupé - 1962 - 001.jpg](https://commons.wikimedia.org/wiki/File:Paris_-_Bonhams_2013_-_Jaguar_e-type_s%C3%A9rie_1_3.8_litre_coup%C3%A9_-_1962_-_001.jpg) |
| Jaguar E-Type Series 1 3.8 | `jaguar-e-type-series-1-3-8/left-rear.webp` | Thesupermat | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Paris - Bonhams 2013 - Jaguar e-type série 1 3.8 litre coupé - 1962 - 002.jpg](https://commons.wikimedia.org/wiki/File:Paris_-_Bonhams_2013_-_Jaguar_e-type_s%C3%A9rie_1_3.8_litre_coup%C3%A9_-_1962_-_002.jpg) |
| Jaguar E-Type Series 1 3.8 | `jaguar-e-type-series-1-3-8/right-front.webp` | Thesupermat | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Paris - Bonhams 2013 - Jaguar e-type série 1 3.8 litre coupé - 1962 - 004.jpg](https://commons.wikimedia.org/wiki/File:Paris_-_Bonhams_2013_-_Jaguar_e-type_s%C3%A9rie_1_3.8_litre_coup%C3%A9_-_1962_-_004.jpg) |
| Jaguar XJ6 Series 1 | `jaguar-xj6-series-1/left-front.webp` | Rutger van der Maar | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1971 Jaguar XJ6 (Series I).jpg](https://commons.wikimedia.org/wiki/File:1971_Jaguar_XJ6_(Series_I).jpg) |
| Jaguar XJ6 Series 1 | `jaguar-xj6-series-1/right-front.webp` | andreboeni | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Jaguar XJ6 Series 1 2.8 litre (1971).jpg](https://commons.wikimedia.org/wiki/File:Jaguar_XJ6_Series_1_2.8_litre_(1971).jpg) |
| Aston Martin DB5 | `aston-martin-db5/left-front.webp` | MrWalkr | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1964 Aston Martin DB5 Black.jpg](https://commons.wikimedia.org/wiki/File:1964_Aston_Martin_DB5_Black.jpg) |
| Aston Martin DB5 | `aston-martin-db5/right-front.webp` | MrWalkr | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1964 Aston Martin DB5 Blue.jpg](https://commons.wikimedia.org/wiki/File:1964_Aston_Martin_DB5_Blue.jpg) |
| Austin-Healey 3000 | `austin-healey-3000/right-front.webp` | Zeppocore | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Austin Healey 3000 Mk1 BN7.jpg](https://commons.wikimedia.org/wiki/File:Austin_Healey_3000_Mk1_BN7.jpg) |
| Austin-Healey 3000 | `austin-healey-3000/right-side.webp` | Zeppocore | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Austin Healey 3000 BN7.jpg](https://commons.wikimedia.org/wiki/File:Austin_Healey_3000_BN7.jpg) |
| Mini Cooper S 1275 | `mini-cooper-s-1275/left-front.webp` | Matti Blume | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Morris Mini Cooper S, Techno-Classica 2018, Essen (IMG 8987).jpg](https://commons.wikimedia.org/wiki/File:Morris_Mini_Cooper_S,_Techno-Classica_2018,_Essen_(IMG_8987).jpg) |
| Lotus Elan | `lotus-elan/left-front.webp` | Calreyn88 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Lotus Elan Sprint 2.jpg](https://commons.wikimedia.org/wiki/File:Lotus_Elan_Sprint_2.jpg) |
| Lotus Elan | `lotus-elan/right-front.webp` | Aethonatic | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) | [Lotus Elan (2 LOT) - 21 June 2026.jpg](https://commons.wikimedia.org/wiki/File:Lotus_Elan_(2_LOT)_-_21_June_2026.jpg) |
| Lotus Esprit S1 | `lotus-esprit-s1/right-front.webp` | Mr.choppers | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Early Lotus Esprit S1 white.jpg](https://commons.wikimedia.org/wiki/File:Early_Lotus_Esprit_S1_white.jpg) |
| Lotus Esprit S1 | `lotus-esprit-s1/front.webp` | Thomas's Pics | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Lotus Esprit S1 (10519104573).jpg](https://commons.wikimedia.org/wiki/File:Lotus_Esprit_S1_(10519104573).jpg) |
| MG MGB | `mg-mgb/left-front.webp` | Thesupermat | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Paris - Bonhams 2014 - MGB Roadster - 1967 - 001.jpg](https://commons.wikimedia.org/wiki/File:Paris_-_Bonhams_2014_-_MGB_Roadster_-_1967_-_001.jpg) |
| MG MGB | `mg-mgb/right-rear.webp` | Thesupermat | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Paris - Bonhams 2014 - MGB Roadster - 1967 - 003.jpg](https://commons.wikimedia.org/wiki/File:Paris_-_Bonhams_2014_-_MGB_Roadster_-_1967_-_003.jpg) |
| Triumph TR6 | `triumph-tr6/left-front.webp` | Dario Alvarez from Orense, España | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [CaramuloPT DSCN0203 (2858952217).jpg](https://commons.wikimedia.org/wiki/File:CaramuloPT_DSCN0203_(2858952217).jpg) |
| Triumph TR6 | `triumph-tr6/front.webp` | JoachimKohler-HB | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | ["Münsterländer" Triumph TR6.jpg](https://commons.wikimedia.org/wiki/File:%22M%C3%BCnsterl%C3%A4nder%22_Triumph_TR6.jpg) |
| Triumph TR6 | `triumph-tr6/right-rear.webp` | Dario Alvarez from Orense, España | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [CaramuloPT DSCN0020 (2859816532).jpg](https://commons.wikimedia.org/wiki/File:CaramuloPT_DSCN0020_(2859816532).jpg) |
| Land Rover Series I | `land-rover-series-i/left-front.webp` | Sicnag | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1949 Land Rover Series I (24539690906).jpg](https://commons.wikimedia.org/wiki/File:1949_Land_Rover_Series_I_(24539690906).jpg) |
| Range Rover Classic (first generation) | `range-rover-classic-first-generation/right-front.webp` | Sicnag | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1972 Range Rover 4X4 (8429361242).jpg](https://commons.wikimedia.org/wiki/File:1972_Range_Rover_4X4_(8429361242).jpg) |
| Range Rover Classic (first generation) | `range-rover-classic-first-generation/right-rear.webp` | OSX | Public domain | [1972 Range Rover 3-door wagon (2010-10-02) 02.jpg](https://commons.wikimedia.org/wiki/File:1972_Range_Rover_3-door_wagon_(2010-10-02)_02.jpg) |
| Ferrari Dino 246 GT | `ferrari-dino-246-gt/left-front.webp` | Jamesx12345 | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Dino 246 GT front left in red.jpg](https://commons.wikimedia.org/wiki/File:Dino_246_GT_front_left_in_red.jpg) |
| Ferrari Dino 246 GT | `ferrari-dino-246-gt/left-rear.webp` | dave_7 from Lethbridge, Canada | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Dino 246 (3737233206).jpg](https://commons.wikimedia.org/wiki/File:Dino_246_(3737233206).jpg) |
| Ferrari Dino 246 GT | `ferrari-dino-246-gt/right-front.webp` | Marco 56, edited by Cloverleaf II | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Dino 246 GT (24627987921).jpg](https://commons.wikimedia.org/wiki/File:Dino_246_GT_(24627987921).jpg) |
| Ferrari Testarossa | `ferrari-testarossa/left-front.webp` | Thesupermat | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Paris - RM auctions - 20150204 - Ferrari Testarossa - 1989 - 008.jpg](https://commons.wikimedia.org/wiki/File:Paris_-_RM_auctions_-_20150204_-_Ferrari_Testarossa_-_1989_-_008.jpg) |
| Ferrari Testarossa | `ferrari-testarossa/left-rear.webp` | Thesupermat | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Paris - RM auctions - 20150204 - Ferrari Testarossa - 1989 - 007.jpg](https://commons.wikimedia.org/wiki/File:Paris_-_RM_auctions_-_20150204_-_Ferrari_Testarossa_-_1989_-_007.jpg) |
| Ferrari Testarossa | `ferrari-testarossa/right-front.webp` | Thesupermat | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Paris - RM auctions - 20150204 - Ferrari Testarossa - 1989 - 001.jpg](https://commons.wikimedia.org/wiki/File:Paris_-_RM_auctions_-_20150204_-_Ferrari_Testarossa_-_1989_-_001.jpg) |
| Ferrari F40 | `ferrari-f40/right-front.webp` | Fishyfool | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1990 Ferrari F40 0.jpg](https://commons.wikimedia.org/wiki/File:1990_Ferrari_F40_0.jpg) |
| Ferrari F40 | `ferrari-f40/right-rear.webp` | Kevauto | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1991 Ferrari F40 rear, concours 6.1.19.jpg](https://commons.wikimedia.org/wiki/File:1991_Ferrari_F40_rear,_concours_6.1.19.jpg) |
| Lamborghini Miura P400 | `lamborghini-miura-p400/right-front.webp` | Herranderssvensson | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [1968 Lamborghini Miura P400.jpg](https://commons.wikimedia.org/wiki/File:1968_Lamborghini_Miura_P400.jpg) |
| Lamborghini Miura P400 | `lamborghini-miura-p400/left-front.webp` | Davide Oliva from Italy | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | [1966 Lamborghini Miura P400 (4445525383).jpg](https://commons.wikimedia.org/wiki/File:1966_Lamborghini_Miura_P400_(4445525383).jpg) |
| Lamborghini Miura P400 | `lamborghini-miura-p400/right-side.webp` | kitmasterbloke | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1968 Lamborghini Miura P400 in Luzern.jpg](https://commons.wikimedia.org/wiki/File:1968_Lamborghini_Miura_P400_in_Luzern.jpg) |
| Lamborghini Countach LP400 | `lamborghini-countach-lp400/left-front.webp` | Chris Phutully from Australia | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1977 Lamborghini Countach LP400 "Periscopo" (2013 RACV Motorclassica) (10491563546).jpg](https://commons.wikimedia.org/wiki/File:1977_Lamborghini_Countach_LP400_%22Periscopo%22_(2013_RACV_Motorclassica)_(10491563546).jpg) |
| Lamborghini Countach LP400 | `lamborghini-countach-lp400/left-rear.webp` | Alexandre Prévot from Nancy, France | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | [Lamborghini Countach - Flickr - Alexandre Prévot (1).jpg](https://commons.wikimedia.org/wiki/File:Lamborghini_Countach_-_Flickr_-_Alexandre_Pr%C3%A9vot_(1).jpg) |
| Alfa Romeo Giulia Sprint GT | `alfa-romeo-giulia-sprint-gt/right-front.webp` | Llann Wé² | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [W6458 AlfaRomeo Guilia SprintGT 1966 MuseoVivo 27026XA2.jpg](https://commons.wikimedia.org/wiki/File:W6458_AlfaRomeo_Guilia_SprintGT_1966_MuseoVivo_27026XA2.jpg) |
| Alfa Romeo Giulia Sprint GT | `alfa-romeo-giulia-sprint-gt/right-rear.webp` | Llann Wé² | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [W6459 AlfaRomeo Guilia SprintGT 1966 MuseoVivo 27027XA2.jpg](https://commons.wikimedia.org/wiki/File:W6459_AlfaRomeo_Guilia_SprintGT_1966_MuseoVivo_27027XA2.jpg) |
| Lancia Stratos HF | `lancia-stratos-hf/left-front.webp` | Guywelch2000 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [1977 Lancia Stratos HF Petersen Museum June 2026.jpg](https://commons.wikimedia.org/wiki/File:1977_Lancia_Stratos_HF_Petersen_Museum_June_2026.jpg) |
| Lancia Delta HF Integrale | `lancia-delta-hf-integrale/left-front.webp` | Jeremy from Sydney, Australia | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1988 Lancia Delta HF Integrale hatchback (21301130921).jpg](https://commons.wikimedia.org/wiki/File:1988_Lancia_Delta_HF_Integrale_hatchback_(21301130921).jpg) |
| Lancia Delta HF Integrale | `lancia-delta-hf-integrale/left-rear.webp` | Jeremy from Sydney, Australia | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1988 Lancia Delta HF Integrale hatchback (20670358024).jpg](https://commons.wikimedia.org/wiki/File:1988_Lancia_Delta_HF_Integrale_hatchback_(20670358024).jpg) |
| Fiat Nuova 500 | `fiat-nuova-500/front.webp` | Calreyn88 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1964 Fiat 500 D.jpg](https://commons.wikimedia.org/wiki/File:1964_Fiat_500_D.jpg) |
| Fiat Nuova 500 | `fiat-nuova-500/right-side.webp` | JamesYoung8167 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1958 Fiat 500 -- Shanghai Automobile Museum -- 02 2023-10-31.jpg](https://commons.wikimedia.org/wiki/File:1958_Fiat_500_--_Shanghai_Automobile_Museum_--_02_2023-10-31.jpg) |
| Fiat Nuova 500 | `fiat-nuova-500/left-front.webp` | HHA124L | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | [FIAT 500 NIW 5620 Felixstowe front quarter.jpg](https://commons.wikimedia.org/wiki/File:FIAT_500_NIW_5620_Felixstowe_front_quarter.jpg) |
| Fiat 124 Sport Spider | `fiat-124-sport-spider/left-front.webp` | order_242 from Chile | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | [Fiat 124 Sport Spider 1968 (14099629907).jpg](https://commons.wikimedia.org/wiki/File:Fiat_124_Sport_Spider_1968_(14099629907).jpg) |
| Fiat 124 Sport Spider | `fiat-124-sport-spider/right-front.webp` | Mr.choppers | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Fiat 124 Sport Spider AS, Berlin (front right).jpg](https://commons.wikimedia.org/wiki/File:Fiat_124_Sport_Spider_AS,_Berlin_(front_right).jpg) |
| Fiat 124 Sport Spider | `fiat-124-sport-spider/right-rear.webp` | Mr.choppers | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Fiat 124 Sport Spider AS, Berlin (rear right).jpg](https://commons.wikimedia.org/wiki/File:Fiat_124_Sport_Spider_AS,_Berlin_(rear_right).jpg) |
| Citroën 2CV | `citroen-2cv/right-front.webp` | FaberL | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [2CV AZAM 1965 (Frans).jpg](https://commons.wikimedia.org/wiki/File:2CV_AZAM_1965_(Frans).jpg) |
| Citroën 2CV | `citroen-2cv/right-rear.webp` | Andrew Bone from Weymouth, England | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Citroen 2CV (9486006799).jpg](https://commons.wikimedia.org/wiki/File:Citroen_2CV_(9486006799).jpg) |
| Citroën DS 21 | `citroen-ds-21/right-side.webp` | PLawrence99cx | Public domain | [1972 Citroen DS 21.jpg](https://commons.wikimedia.org/wiki/File:1972_Citroen_DS_21.jpg) |
| Alpine A110 | `alpine-a110/right-front.webp` | Vauxford | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1977 Alpine A110 Berlinette 1.6 Front.jpg](https://commons.wikimedia.org/wiki/File:1977_Alpine_A110_Berlinette_1.6_Front.jpg) |
| Alpine A110 | `alpine-a110/right-rear.webp` | Vauxford | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1977 Alpine A110 Berlinette 1.6 Rear.jpg](https://commons.wikimedia.org/wiki/File:1977_Alpine_A110_Berlinette_1.6_Rear.jpg) |
| Renault 5 Turbo | `renault-5-turbo/front.webp` | Alf van Beem | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) | [Nationale oldtimerdag Zandvoort 2010, 1981 RENAULT 5 TURBO, JH-VZ-86.JPG](https://commons.wikimedia.org/wiki/File:Nationale_oldtimerdag_Zandvoort_2010,_1981_RENAULT_5_TURBO,_JH-VZ-86.JPG) |
| Renault 5 Turbo | `renault-5-turbo/right-front.webp` | Alf van Beem | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) | [Nationale oldtimerdag Zandvoort 2010, 1981 RENAULT 5 TURBO, JH-VZ-86 pic2.JPG](https://commons.wikimedia.org/wiki/File:Nationale_oldtimerdag_Zandvoort_2010,_1981_RENAULT_5_TURBO,_JH-VZ-86_pic2.JPG) |
| Peugeot 205 GTI 1.9 | `peugeot-205-gti-1-9/front.webp` | Andrew Bone from Weymouth, England | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1989 Peugeot 205 GTI 1.9 (16393596717).jpg](https://commons.wikimedia.org/wiki/File:1989_Peugeot_205_GTI_1.9_(16393596717).jpg) |
| Peugeot 205 GTI 1.9 | `peugeot-205-gti-1-9/right-front.webp` | Andrew Bone from Weymouth, England | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1989 Peugeot 205 GTI 1.9 (16396897479).jpg](https://commons.wikimedia.org/wiki/File:1989_Peugeot_205_GTI_1.9_(16396897479).jpg) |
| Peugeot 205 GTI 1.9 | `peugeot-205-gti-1-9/rear.webp` | Andrew Bone from Weymouth, England | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1989 Peugeot 205 GTI 1.9 (16556791566).jpg](https://commons.wikimedia.org/wiki/File:1989_Peugeot_205_GTI_1.9_(16556791566).jpg) |
| SEAT 600 | `seat-600/left-front.webp` | Schumi4ever | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [600 zapillo.jpg](https://commons.wikimedia.org/wiki/File:600_zapillo.jpg) |
| SEAT 600 | `seat-600/left-rear.webp` | Schumi4ever | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [600 celeste.jpg](https://commons.wikimedia.org/wiki/File:600_celeste.jpg) |
| Pegaso Z-102 | `pegaso-z-102/right-front.webp` | Arnaud 25 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Pegaso Cupula 001.JPG](https://commons.wikimedia.org/wiki/File:Pegaso_Cupula_001.JPG) |
| Pegaso Z-102 | `pegaso-z-102/left-rear.webp` | Arnaud 25 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Pegaso Cupula 003.JPG](https://commons.wikimedia.org/wiki/File:Pegaso_Cupula_003.JPG) |
| Volvo P1800 | `volvo-p1800/right-front.webp` | dave_7 from Lethbridge, Canada | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | [1966 Volvo P1800 (2721299602).jpg](https://commons.wikimedia.org/wiki/File:1966_Volvo_P1800_(2721299602).jpg) |
| Volvo P1800 | `volvo-p1800/right-rear.webp` | dave_7 from Lethbridge, Canada | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | [1966 Volvo P1800 (2721299598).jpg](https://commons.wikimedia.org/wiki/File:1966_Volvo_P1800_(2721299598).jpg) |
| Saab 900 Turbo | `saab-900-turbo/right-front.webp` | Spanish Coches | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1985 SAAB 900 Turbo (3847479057).jpg](https://commons.wikimedia.org/wiki/File:1985_SAAB_900_Turbo_(3847479057).jpg) |
| Saab 900 Turbo | `saab-900-turbo/right-rear.webp` | Spanish Coches | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1985 SAAB 900 Turbo (3847480431).jpg](https://commons.wikimedia.org/wiki/File:1985_SAAB_900_Turbo_(3847480431).jpg) |
| Ford Mustang GT 289 | `ford-mustang-gt-289/left-front.webp` | Sicnag | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1965 Ford Mustang GT Hardtop (14381786033).jpg](https://commons.wikimedia.org/wiki/File:1965_Ford_Mustang_GT_Hardtop_(14381786033).jpg) |
| Ford Mustang GT 289 | `ford-mustang-gt-289/left-rear.webp` | Jeremy from Sydney, Australia | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1965 Ford Mustang GT (23851013163).jpg](https://commons.wikimedia.org/wiki/File:1965_Ford_Mustang_GT_(23851013163).jpg) |
| Ford Thunderbird | `ford-thunderbird/right-front.webp` | TTTNIS | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) | [1955 Ford Thunderbird front.jpg](https://commons.wikimedia.org/wiki/File:1955_Ford_Thunderbird_front.jpg) |
| Ford Thunderbird | `ford-thunderbird/right-rear.webp` | TTTNIS | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) | [1955 Ford Thunderbird rear.jpg](https://commons.wikimedia.org/wiki/File:1955_Ford_Thunderbird_rear.jpg) |
| Ford GT40 | `ford-gt40/left-front.webp` | Nathan Bittinger | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1969 Ford GT40.jpg](https://commons.wikimedia.org/wiki/File:1969_Ford_GT40.jpg) |
| Ford GT40 | `ford-gt40/left-side.webp` | Kevin Decherf from Nantes, France | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | [Ford GT40 (1965) (18678246860).jpg](https://commons.wikimedia.org/wiki/File:Ford_GT40_(1965)_(18678246860).jpg) |
| Shelby Cobra 427 | `shelby-cobra-427/left-front.webp` | Thesupermat | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Bonhams - The Paris Sale 2012 - AC Shelby Cobra '427' Roadster - 1966 - 003.jpg](https://commons.wikimedia.org/wiki/File:Bonhams_-_The_Paris_Sale_2012_-_AC_Shelby_Cobra_%27427%27_Roadster_-_1966_-_003.jpg) |
| Shelby Cobra 427 | `shelby-cobra-427/left-side.webp` | Thesupermat | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Bonhams - The Paris Sale 2012 - AC Shelby Cobra '427' Roadster - 1966 - 006.jpg](https://commons.wikimedia.org/wiki/File:Bonhams_-_The_Paris_Sale_2012_-_AC_Shelby_Cobra_%27427%27_Roadster_-_1966_-_006.jpg) |
| Shelby Cobra 427 | `shelby-cobra-427/left-rear.webp` | Thesupermat | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Bonhams - The Paris Sale 2012 - AC Shelby Cobra '427' Roadster - 1966 - 007.jpg](https://commons.wikimedia.org/wiki/File:Bonhams_-_The_Paris_Sale_2012_-_AC_Shelby_Cobra_%27427%27_Roadster_-_1966_-_007.jpg) |
| Chevrolet Bel Air | `chevrolet-bel-air/right-front.webp` | Sicnag | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1957 Chevrolet Bel Air 2 door Hardtop.jpg](https://commons.wikimedia.org/wiki/File:1957_Chevrolet_Bel_Air_2_door_Hardtop.jpg) |
| Chevrolet Bel Air | `chevrolet-bel-air/right-rear.webp` | Joe Mabel | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1957 Chevrolet Bel Air 2-Door Sport Coupe in White Rock, BC - 01.jpg](https://commons.wikimedia.org/wiki/File:1957_Chevrolet_Bel_Air_2-Door_Sport_Coupe_in_White_Rock,_BC_-_01.jpg) |
| Chevrolet Corvette Sting Ray (C2) | `chevrolet-corvette-sting-ray-c2/right-front.webp` | Matti Blume | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Chevrolet Corvette C2 Stingray, Classic Days 2019, Berlin (CDB90137).jpg](https://commons.wikimedia.org/wiki/File:Chevrolet_Corvette_C2_Stingray,_Classic_Days_2019,_Berlin_(CDB90137).jpg) |
| Chevrolet Corvette Sting Ray (C2) | `chevrolet-corvette-sting-ray-c2/left-front.webp` | Ermell | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Chevrolet Corvette C2 P5200894.jpg](https://commons.wikimedia.org/wiki/File:Chevrolet_Corvette_C2_P5200894.jpg) |
| Chevrolet Corvette Sting Ray (C2) | `chevrolet-corvette-sting-ray-c2/rear.webp` | Acarpentier | Public domain | [Chevrelet Corvette Sting Ray.jpg](https://commons.wikimedia.org/wiki/File:Chevrelet_Corvette_Sting_Ray.jpg) |
| Chevrolet Camaro (first generation) | `chevrolet-camaro-first-generation/right-front.webp` | MercurySable99 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1967 Chevrolet Camaro SS 350 Sport Coupe, front right, 06-24-2024.jpg](https://commons.wikimedia.org/wiki/File:1967_Chevrolet_Camaro_SS_350_Sport_Coupe,_front_right,_06-24-2024.jpg) |
| Chevrolet Camaro (first generation) | `chevrolet-camaro-first-generation/right-rear.webp` | MercurySable99 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1967 Chevrolet Camaro SS 350 Sport Coupe, rear right, 06-24-2024.jpg](https://commons.wikimedia.org/wiki/File:1967_Chevrolet_Camaro_SS_350_Sport_Coupe,_rear_right,_06-24-2024.jpg) |
| Oldsmobile Cutlass Supreme 350 | `oldsmobile-cutlass-supreme-350/left-front.webp` | AuroraTerra | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1971 Oldsmobile Cutlass Supreme.jpg](https://commons.wikimedia.org/wiki/File:1971_Oldsmobile_Cutlass_Supreme.jpg) |
| Pontiac GTO | `pontiac-gto/left-front.webp` | Sicnag | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1964 Pontiac GTO Hardtop (8638753037).jpg](https://commons.wikimedia.org/wiki/File:1964_Pontiac_GTO_Hardtop_(8638753037).jpg) |
| Pontiac GTO | `pontiac-gto/right-rear.webp` | JOHN LLOYD from Concrete, Washington, United States | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1964 Pontiac GTO (4364434558).jpg](https://commons.wikimedia.org/wiki/File:1964_Pontiac_GTO_(4364434558).jpg) |
| Dodge Charger (second generation) | `dodge-charger-second-generation/right-front.webp` | AlfvanBeem | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) | [1968 Dodge Charger photo-1.JPG](https://commons.wikimedia.org/wiki/File:1968_Dodge_Charger_photo-1.JPG) |
| Dodge Charger (second generation) | `dodge-charger-second-generation/left-front.webp` | Sicnag | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1968 Dodge Charger.jpg](https://commons.wikimedia.org/wiki/File:1968_Dodge_Charger.jpg) |
| Dodge Charger (second generation) | `dodge-charger-second-generation/right-rear.webp` | Jeremy from Sydney, Australia | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1968 Dodge Charger (16262704077).jpg](https://commons.wikimedia.org/wiki/File:1968_Dodge_Charger_(16262704077).jpg) |
| Plymouth Barracuda | `plymouth-barracuda/right-front.webp` | Bull-Doser at English Wikipedia | Public domain | ['70 Plymouth Barracuda (Auto classique Café Intervallo).JPG](https://commons.wikimedia.org/wiki/File:%2770_Plymouth_Barracuda_(Auto_classique_Caf%C3%A9_Intervallo).JPG) |
| Toyota 2000GT | `toyota-2000gt/left-side.webp` | Norbert Aepli, Switzerland (User:Noebu) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | [2012-03-07 Motorshow Geneva 4277.JPG](https://commons.wikimedia.org/wiki/File:2012-03-07_Motorshow_Geneva_4277.JPG) |
| Toyota 2000GT | `toyota-2000gt/right-rear.webp` | Coup final | Public domain | [2000GT (REAR).JPG](https://commons.wikimedia.org/wiki/File:2000GT_(REAR).JPG) |
| Toyota Land Cruiser FJ40 | `toyota-land-cruiser-fj40/right-front.webp` | Sicnag | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1977 Toyota Landcruiser FJ40 (12942481495).jpg](https://commons.wikimedia.org/wiki/File:1977_Toyota_Landcruiser_FJ40_(12942481495).jpg) |
| Toyota Land Cruiser FJ40 | `toyota-land-cruiser-fj40/front.webp` | Vauxford | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1978 Toyota Land Cruiser FJ40 4.2.jpg](https://commons.wikimedia.org/wiki/File:1978_Toyota_Land_Cruiser_FJ40_4.2.jpg) |
| Volkswagen Beetle 1200 | `volkswagen-beetle-1200/left-rear.webp` | Jeremy from Sydney | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [1962 Volkswagen Beetle (Type 1) 1200 sedan (26786002693).jpg](https://commons.wikimedia.org/wiki/File:1962_Volkswagen_Beetle_(Type_1)_1200_sedan_(26786002693).jpg) |
| Datsun 240Z | `datsun-240z/right-front.webp` | MrWalkr | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [1972 Datsun 240Z S30.jpg](https://commons.wikimedia.org/wiki/File:1972_Datsun_240Z_S30.jpg) |
| Mazda RX-7 (first generation) | `mazda-rx-7-first-generation/right-front.webp` | TTTNIS | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) | [1978 Mazda Savanna RX-7.jpg](https://commons.wikimedia.org/wiki/File:1978_Mazda_Savanna_RX-7.jpg) |
| Honda NSX | `honda-nsx/left-front.webp` | Coolalabright | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [1991 Honda NSX (NA1) Coupe.jpg](https://commons.wikimedia.org/wiki/File:1991_Honda_NSX_(NA1)_Coupe.jpg) |
| Nissan Skyline GT-R (R32) | `nissan-skyline-gt-r-r32/left-front.webp` | Tokumeigakarinoaoshima | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) | [Nissan SKYLINE GT-R (E-BNR32) front.JPG](https://commons.wikimedia.org/wiki/File:Nissan_SKYLINE_GT-R_(E-BNR32)_front.JPG) |
<!-- catalogue-photos:end -->

## Lighting and backdrop of the renders

**Rooftop Night** — from [Poly Haven](https://polyhaven.com/a/rooftop_night).
Licence: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). It is the night sky and city far behind the
car in the renders, and the light and reflections on it. The rooftop the car stands on (floor, parapet, railing,
lamp posts) is not from the photo: it is geometry and procedural textures made in code
(`client/render/three/rooftop.js`). `scripts/prepare-assets.mjs` derives the files the render scene loads
(`assets-src/render-public/assets3d/rooftop_night_1k.hdr`, `rooftop_night_512.hdr`, `rooftop_night_bg.jpg`,
`rooftop_night_bg_2k.jpg`) from the 2K and 4K HDRs; the structures that stood on the photographer's own rooftop are
painted out of the backdrop by the script. None of these files is served by the site.

**Studio Small 09** (1K HDR) — from [Poly Haven](https://polyhaven.com/a/studio_small_09).
Licence: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Kept in the render assets for a future
neutral "workshop" sequence; not used in the current frames.

## Libraries

| Library | Version | Licence | Used for |
|---|---|---|---|
| [Leaflet](https://leafletjs.com/) | 1.9.4 | BSD-2-Clause | Delivery tracking map |
| [React](https://react.dev/) / React DOM | 18.3 | MIT | User interface |
| [React Router](https://reactrouter.com/) | 7 | MIT | Hash routing |
| [Three.js](https://threejs.org/) | 0.171 | MIT | The exploded view (a separate chunk, loaded only when the visitor opens it) and, offline, the render scene in `client/render` |
| [Vite](https://vitejs.dev/) | 7 | MIT | Dev server and build (also serves the offline render scene) |
| [Express](https://expressjs.com/) | 4.22 | MIT | HTTP API |
| [better-sqlite3](https://github.com/WiseLibrary/better-sqlite3) | 11.10 | MIT | SQLite storage |

Offline only (not shipped to the browser): [glTF-Transform](https://gltf-transform.dev/) (MIT),
[meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT) and [sharp](https://sharp.pixelplumbing.com/)
(Apache-2.0), in `assets-src/tools`, prepare the model and encode the WebP frames and photos.

## Map data

Map tiles come from the OpenStreetMap tile servers.
Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the
Open Database License (ODbL). The attribution appears on the map itself.
The tracking map only loads tiles while it is open and falls back to a plain background if they fail.
For real traffic you would switch to a tile provider of your own, as the
[OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/) asks.

Route waypoints (city coordinates) are approximate and typed by hand.
