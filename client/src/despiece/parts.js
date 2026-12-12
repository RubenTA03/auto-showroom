// The parts of the drivetrain schematic (despiece/schematic.js), in the order of the list. Each id has a name and
// one sentence in the i18n dictionaries (despiece.names.<id>, despiece.descs.<id>). Only what Volkswagen's press
// release supports is drawn: a 90° V-twin with a DOHC head on each cylinder, its crankshaft and crankcase, a
// simple intake and exhaust, the intermediate gearbox (1.86), the 7-speed DSG and the drive to the rear axle.
// No internal detail is invented (no valve count, bore, stroke or firing order).
export const PART_IDS = [
  'barrels', 'heads', 'camshafts', 'pistons', 'rods', 'crankshaft', 'crankcase',
  'intake', 'exhaust', 'intermediate', 'dsg', 'axle',
];

/** Parts with a label drawn on the stage itself (the two gearboxes are plain labelled blocks). */
export const LABELLED = ['intermediate', 'dsg', 'axle'];
