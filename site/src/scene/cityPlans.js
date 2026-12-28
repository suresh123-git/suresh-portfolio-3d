// What the page adds to each city's model (blender/build_city.py, whose y is minus our z): the pictures on
// its screens and the things that move through its tubes. Positions are in a block's own frame.
const v = (x, y, z) => [x, z, -y]
const GOLD = '#ffcb66'

// [block, x, y, z, width, height, line, large line, colour of the large line]: few words, so they can be read
// from the train; the card says the rest
const panel = (b, x, y, z, w, h, line, big, tint = GOLD) => [b, x, z, 0.33 - y, w, h, line, big, tint]
// a name near the top of a tower made by tower(x, y, w, d, h)
const name = (b, [x, y, w, d, h], big) => [b, x, h - 3, d / 2 - y + 0.6, w, 3.2, '', big, '#ffffff']
// result towers: a figure on each
const figures = (places, says) => places.map(([x, y, h], i) => panel(2, x, y - 5.4, h - 5.2, 9.4, 5.4, says[i][1], says[i][0]))

export const PLANS = {
  akrivia: {
    signs: [['A1', 'The monolith', 'tomato'], ['A2', 'The Kafka hub', 'teal'], ['A3', 'The result', 'sun']],
    screens: [
      panel(0, -4, 17.4, 21.5, 14, 6, 'One deploy for everything', 'Express.js monolith', '#ff8a6b'),
      [1, -4, 26.2, -19, 17, 3.8, 'Partitioned · durable · replayable', 'Kafka topics', '#5fdccd'],
      name(1, [-26.5, 20, 7, 7, 15], 'Biometric devices'),
      name(1, [-27.5, 32, 8, 8, 25], 'Microservices'),
      name(1, [17.5, 19, 7, 7, 15.4], 'Scheduling'),
      name(1, [21, 29, 7, 7, 21], 'Other services'),
      name(1, [26, 40, 8, 8, 27], 'New: replays all'),
      ...figures([[-19, 21, 24], [-7.5, 25, 31], [4, 21, 26], [15.5, 25, 33]], [
        ['-40%', 'deployment time'], ['100K+', 'transactions a day'],
        ['95%', 'of scheduling workflows automated'], ['<200 ms', 'API responses']]),
    ],
    flows: [{
      block: 1, each: 16, speed: 3.4, size: [1.1, 0.42, 0.42],
      lane: [-17, 9, [1.5, 1.2, 0.9]], // on a lane an event is a block of the log; in a pipe, a pulse
      routes: [
        [v(-23, 20, 13.6), v(-17, 21, 13.6), v(9, 21, 13.6), v(14, 19, 13.6)],
        [v(-23.5, 30, 17.4), v(-20, 24, 17.4), v(-17, 21, 17.4), v(9, 21, 17.4), v(13, 23, 17.4), v(17.5, 28, 17.4)],
        [v(-23.5, 30, 21.2), v(-20, 24, 21.2), v(-17, 21, 21.2), v(9, 21, 21.2), v(12, 25, 21.2), v(22, 38, 21.2)],
      ],
      colors: ['#ff9d2e', '#16c4b0', '#4c93ff'],
    }],
  },
  coforge: {
    signs: [['C1', 'The paper pile', 'tomato'], ['C2', 'The pipeline', 'sun'], ['C3', 'The result', 'teal']],
    screens: [
      panel(0, -4.5, 17.6, 15.6, 15, 6, 'Website pages to PDFs', 'Captured by hand', '#ff8a6b'),
      name(1, [-27, 20, 7, 7, 19], 'Website sitemap'),
      [1, -12.2, 21.4, -17, 10.6, 2.8, 'Node.js on Fargate', 'Crawler', '#ffffff'],
      [1, 2.5, 15.9, -16.3, 11, 3, 'Every page', 'PDF renderer', '#ffffff'],
      [1, 17.5, 12.4, -14.6, 6, 2.6, 'The PDFs', 'S3', '#ffffff'],
      [1, 23, 22.6, -27.8, 7.4, 2.6, 'Crawl state', 'DynamoDB', '#ffffff'],
      ...figures([[-15, 21, 27], [-1, 25, 32], [13, 21, 25]], [
        ['~70%', 'less manual capture time (our estimate)'], ['1000s', 'of PDFs a day'], ['0', 'database servers to run']]),
    ],
    flows: [{ // sheets of paper
      block: 1, each: 9, speed: 3.2, size: [1.1, 0.1, 0.85],
      routes: [[v(-23.5, 20, 15.5), v(-12, 20, 15.5), v(2, 20, 15.5), v(13.5, 20, 15.5)], [v(-12, 21, 18.8), v(6, 25, 18.8), v(19, 32, 18.8)]],
      colors: ['#fff6e2', '#ffc04d'],
    }],
  },
  ailab: {
    signs: [['L1', 'Health centres', 'teal'], ['L2', 'Forecast + voice', 'tomato'], ['L3', 'Demo Day', 'sun']],
    screens: [
      [0, -24, 12.6, -15.9, 10, 2, '', 'Health centre', '#ffffff'],
      [0, 11, 13.6, -15.9, 10, 2, '', 'Health centre', '#ffffff'],
      [0, -7, 31.6, -21.8, 13, 3.6, 'NestJS + MongoDB', 'Shared inventory', '#5fdccd'],
      [1, -24, 12.2, -15.9, 8.4, 2, '', 'Has stock', '#ffffff'],
      [1, 3, 12.2, -15.9, 8.4, 2, '', 'Running low', '#ff8a6b'],
      [1, -10.5, 13.4, -21.4, 10, 4.4, 'Moves medicine in time', 'AI forecast', '#5fdccd'],
      [1, 19, 12.6, -21.6, 12, 5, 'Telugu, Hindi, English and more', '7 languages', GOLD],
      [2, -1.5, 24.5, -27.85, 21, 10, 'Google Build with AI: Code for Communities', '2nd in India', GOLD],
    ],
    flows: [{ // boxes of medicine
      block: 1, each: 7, speed: 2.8, size: [0.95, 0.8, 0.8],
      routes: [[v(-21, 21, 15.5), v(-10.5, 23, 19.5), v(0, 21, 15.5)]],
      colors: ['#ff6a55'],
    }],
  },
  moonlight: {
    signs: [['M1', 'One toolkit', 'plum'], ['M2', 'The adapters', 'teal'], ['M3', 'Open source', 'sun']],
    screens: [
      ...[['Commands', -19], ['Skills', -9.7], ['Rules', -0.3], ['Standards', 9]].map(([t, x]) => [0, x, 13.7, -15.8, 7.4, 2.8, '', t, '#ffffff']),
      ...[['Claude Code', [-27, 19, 7, 7, 14]], ['Cursor', [-23, 33, 7, 7, 25]], ['GitHub Copilot', [-4, 41, 8, 8, 36]], ['Windsurf', [15, 32, 7, 7, 25]], ['Codex', [18.5, 19, 7, 7, 15]]]
        .map(([t, at]) => name(1, at, t)),
      ...figures([[-19, 21, 24], [-7.5, 25, 31], [4, 21, 26], [15.5, 25, 33]], [
        ['42', 'slash commands'], ['32', 'skills'], ['5', 'IDEs'], ['0', 'runtime dependencies']]),
    ],
    flows: [{
      block: 1, each: 5, speed: 3.2, size: [0.9, 0.5, 0.5],
      routes: [
        [v(-9.5, 21, 9), v(-23.5, 19.5, 9)], [v(-9, 24, 15), v(-20, 31, 15)], [v(-4, 27, 21), v(-4, 37, 21)],
        [v(1, 24, 15), v(12, 30.5, 15)], [v(1.5, 21, 9), v(15, 19.5, 9)],
      ],
      colors: ['#ffb44a', '#3fd0c0', '#9a7cff', '#5b9dff', '#ff7a5c'],
    }],
  },
}
