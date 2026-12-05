// Fictional statistics for the README preview and for tests. Never mixed with real history.
export function demoStats(year = new Date().getFullYear()) {
  const hours = [14, 6, 2, 0, 0, 1, 3, 22, 118, 264, 351, 312, 140, 233, 398, 452, 417, 301, 190, 162, 214, 247, 166, 61];
  const prompts = hours.reduce((a, b) => a + b, 0);
  const tokens = { input: 3_918_204, write: 96_402_118, read: 1_412_870_455, output: 21_604_310 };
  return {
    year, through: new Date(year, 11, 31), timeZone: 'Europe/Paris',
    tokens, totalTokens: tokens.input + tokens.write + tokens.read + tokens.output, responses: 58_211,
    prompts, activitySource: 'transcripts', hours, peak: hours.indexOf(Math.max(...hours)),
    days: 231, streak: 37, sessions: 1_284, projects: 42,
    added: 318_442, removed: 121_907, topLanguage: 'TypeScript', share: 0.58,
    tools: [['Bash', 21_408], ['Read', 18_115], ['Edit', 14_932], ['Grep', 6_201]], toolCalls: 67_390,
    model: 'Opus 4.5',
  };
}
