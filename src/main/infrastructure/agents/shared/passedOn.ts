const PASSED_ON = ['LANG', 'LC_ALL', 'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'http_proxy', 'https_proxy', 'no_proxy'];

// Why only these: every other variable of the user (an API key, a token) must not reach the agent.
export const passedOn = (): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(PASSED_ON.flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : []))),
  PATH: '/usr/bin:/bin',
});
