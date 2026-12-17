// Each wall has an [x, roof, ground] measurement at both ends, in the
// preview dimensions given by size. World dimensions are in metres.
const building = (name, height, length, depth, size, end, facade) => ({
  key: 'city_' + name.replaceAll('-', '_'),
  path: 'assets/school-run/' + name + '.png',
  height, length, depth, size, end, facade
});

const retail = building('retail-arcade', 7, 40, 4, [480, 160], [[5, 51, 145], [48, 4, 155]], [[50, 5, 155], [458, 64, 149]]);
const office = building('office-block', 20, 30, 7, [348, 318], [[5, 53, 306], [79, 12, 315]], [[80, 15, 315], [342, 104, 311]]);
const school = building('school-frontage', 7, 44, 5, [480, 160], [[7, 48, 145], [49, 8, 151]], [[51, 8, 151], [473, 69, 143]]);
const corner = building('corner-block', 13, 34, 8, [480, 240], [[16, 52, 226], [144, 6, 235]], [[145, 6, 235], [468, 102, 228]]);
export const CITY_BUILDING_ART = [retail, office, school, corner];

// Distances along the School Run. Leave openings at the junctions and set
// the school's entrance back from the pick-up bay.
export const CITY_FRONTAGES = [
  {
    side: -1,
    blocks: [
      [25, retail], [77, corner], [121, retail], [163, office, 2], [208, retail], [252, corner], [294, retail],
      [352, office, 2], [431, retail], [473, corner], [525, retail], [570, corner, 2],
      [650, retail], [696, corner, 2], [752, retail], [794, retail], [867, school, 2.5], [921, corner],
      [975, office, 3], [1024, retail], [1082, corner], [1143, retail],
      [1248, corner], [1293, office, 2], [1344, corner], [1433, retail], [1490, corner], [1546, retail]
    ]
  },
  {
    side: 1,
    blocks: [
      [48, office, 2], [90, corner], [139, office, 3], [186, retail], [226, corner], [277, office, 3],
      [335, retail], [376, corner], [433, office, 3], [494, retail], [547, corner, 2],
      [634, office, 3], [680, retail], [733, corner], [784, office, 4], [831, retail], [896, corner, 2],
      [963, retail], [1010, office, 3], [1054, corner], [1108, retail], [1162, office, 3],
      [1248, retail], [1308, office, 3], [1350, corner], [1425, office, 3], [1483, retail], [1540, corner]
    ]
  }
];
