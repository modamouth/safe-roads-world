const taxiView = (view, width, ground = 1) => ({
  key: 'city_taxi_' + view,
  path: 'assets/school-run/taxi/' + view + '.png',
  w: width,
  ground
});

// A fictional Windhoek taxi. Both side views have their own readable number.
export const CITY_TAXI = {
  front: { ...taxiView('front', 1.8, 1149 / 1158), hx: 0.36, hy: 0.45 },
  rear: taxiView('rear', 1.8, 1190 / 1199),
  left: taxiView('left', 3.8),
  right: taxiView('right', 3.8)
};
