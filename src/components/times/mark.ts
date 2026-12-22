/**
 * The Times' marks, drawn as outlines so they stand without a font: the
 * blackletter T of the nameplate (Grenze Gotisch Bold), on a field of 200,
 * and the icon made of it, the T in cinnabar on white, for the browser's tab.
 */

/** The T, centred on a 200-unit field: 47 wide, 64 high. */
export const TIMES_T =
  'M99.1 80.1L101.8 81.2Q100.2 81.2 99.2 83.2Q98.2 85.2 97.6 88.4Q97.1 91.7 96.9 95.6Q96.7 99.5 96.7 103.2' +
  'Q96.7 108.7 97.8 113Q99 117.2 101.5 119.6Q104.1 121.9 108.2 121.9L120.7 121.8L120.7 129.5' +
  'Q119.1 130 116.5 130.5Q113.9 130.9 111.2 131.3Q108.5 131.6 106.5 131.8Q104.5 132 103.9 132' +
  'Q96.7 132 91.8 128.6Q86.9 125.1 84.5 118.7Q82.1 112.3 82.1 103.5Q82.1 99.5 82.8 95.7Q83.6 91.9 84.9 88.8' +
  'Q86.2 87.2 88.5 85.3Q90.9 83.3 93.7 81.8Q96.5 80.3 99.1 80.1Z' +
  'M123.5 69.3L124.7 70.5L122.7 79.4Q120.7 80.2 118.2 81Q115.8 81.8 113.5 82.3Q111.2 82.8 109.5 82.8' +
  'Q107.2 82.8 105.5 82.3Q103.9 81.8 102.2 81.3Q100.6 80.8 98.4 80.8Q97.8 80.8 96.8 80.9Q95.8 81 95 81.2' +
  'L94.8 80.6L77.3 78.7L79.2 67.7Q86.1 68.7 92.3 69.6Q98.5 70.5 103 71.1Q107.6 71.6 109.5 71.6' +
  'Q111 71.6 113 71.3Q115.1 71 117.7 70.4Q120.4 69.9 123.5 69.3Z' +
  'M105.5 121.9L102.6 121.9L102.6 76L107.9 76L107.9 116.2Q107.9 116.8 107.2 118.4Q106.6 119.9 105.5 121.9Z'

/** The tab's icon, whole in its own address: nothing to download. */
export const TIMES_ICON = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="51 50 100 100"><path fill="#fff" d="M51 50h100v100H51z"/><path fill="#a3271a" d="${TIMES_T}"/></svg>`,
)}`
