export const DEMO_TEAMS = {
  home: {
    name: 'Mumbai Mavericks',
    shortName: 'MM',
    color: '#2563eb',
    squad: [
      'Rohit Nair',
      'Ishan Verma',
      'Surya Kulkarni',
      'Tilak Rao',
      'Hardik Deshmukh',
      'Nehal Joshi',
      'Tim Parker',
      'Piyush Menon',
      'Jasprit Gill',
      'Akash Shetty',
      'Trent Carter',
    ],
    bowlers: ['Jasprit Gill', 'Trent Carter', 'Hardik Deshmukh', 'Piyush Menon', 'Akash Shetty'],
  },
  away: {
    name: 'Chennai Titans',
    shortName: 'CT',
    color: '#d97706',
    squad: [
      'Ruturaj Iyer',
      'Devon Brooks',
      'Ajinkya More',
      'Shivam Reddy',
      'Ravindra Patil',
      'MS Banerjee',
      'Moeen Khan',
      'Deepak Chahar',
      'Tushar Kapoor',
      'Maheesh Silva',
      'Matheesha Perera',
    ],
    bowlers: ['Deepak Chahar', 'Tushar Kapoor', 'Ravindra Patil', 'Maheesh Silva', 'Matheesha Perera'],
  },
};

export const WICKET_TYPES = [
  'caught',
  'bowled',
  'lbw',
  'caught behind',
  'run out',
  'stumped',
];

/**
 * Generates a realistic T20 cricket delivery outcome.
 * Probabilities sum to 1.0:
 *  - dot:    31%
 *  - 1 run:  29%
 *  - 2 runs: 10%
 *  - 3 runs:  2%
 *  - 4 runs: 11%
 *  - 6 runs:  6%
 *  - wicket:  5%
 *  - wide:    4%
 *  - noball:  2%
 */
export function generateDeliveryEvent(rng = Math.random) {
  const r = rng();

  if (r < 0.31) {
    return { eventType: 'dot', outcomeLabel: '0', runsOffBat: 0, extraRuns: 0, totalRuns: 0, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.60) {
    return { eventType: 'run', outcomeLabel: '1', runsOffBat: 1, extraRuns: 0, totalRuns: 1, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.70) {
    return { eventType: 'run', outcomeLabel: '2', runsOffBat: 2, extraRuns: 0, totalRuns: 2, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.72) {
    return { eventType: 'run', outcomeLabel: '3', runsOffBat: 3, extraRuns: 0, totalRuns: 3, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.83) {
    return { eventType: 'four', outcomeLabel: '4', runsOffBat: 4, extraRuns: 0, totalRuns: 4, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.89) {
    return { eventType: 'six', outcomeLabel: '6', runsOffBat: 6, extraRuns: 0, totalRuns: 6, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.94) {
    const wt = WICKET_TYPES[Math.floor(rng() * WICKET_TYPES.length)];
    return { eventType: 'wicket', outcomeLabel: 'W', runsOffBat: 0, extraRuns: 0, totalRuns: 0, isLegal: true, isWicket: true, wicketType: wt };
  }
  if (r < 0.98) {
    // Wide: 1 extra (rarely 2)
    const extraRuns = rng() < 0.92 ? 1 : 2;
    return { eventType: 'wide', outcomeLabel: extraRuns === 1 ? 'Wd' : `${extraRuns}Wd`, runsOffBat: 0, extraRuns, totalRuns: extraRuns, isLegal: false, isWicket: false, wicketType: null };
  }
  // No-ball: 1 extra + occasional runs off bat
  const batRoll = rng();
  const runsOffBat = batRoll < 0.55 ? 0 : batRoll < 0.8 ? 1 : batRoll < 0.94 ? 4 : 6;
  const totalRuns = 1 + runsOffBat;
  return {
    eventType: 'noball',
    outcomeLabel: runsOffBat === 0 ? 'Nb' : `${totalRuns}Nb`,
    runsOffBat,
    extraRuns: 1,
    totalRuns,
    isLegal: false,
    isWicket: false,
    wicketType: null,
  };
}
