import { files, logger, practice, runLive, security } from './liveAgent.ts';

const agents = '../src/main/infrastructure/agents/antigravity/';
const { AntigravityAgent } = await import(agents + 'AntigravityAgent.ts');
const { EPISODE_PREFIX } = await import(agents + 'agyEpisode.ts');
const { MIN_AGY_VERSION } = await import(agents + 'agyProgram.ts');

await runLive({
  program: 'agy',
  minVersion: MIN_AGY_VERSION,
  episodePrefix: EPISODE_PREFIX,
  agent: new AntigravityAgent({
    call: () => ({ model: 'gemini-4-hydrogen', effort: 'low' }),
    runtime: { logger },
  }),
  stages: { files, security, practice },
});
