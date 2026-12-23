// Server-side only. The Netlify build flag cannot be switched off by a runtime setting.
export function privateMode(env: NodeJS.ProcessEnv = process.env) {
  return (
    process.env.ORDEX_HOSTED !== '1' &&
    env.NETLIFY !== 'true' &&
    (env.PUBLIC_DEMO_MODE === undefined || env.PUBLIC_DEMO_MODE === 'false') &&
    env.API_BASE_URL === undefined &&
    env.DEMO_API_TOKEN === undefined
  );
}

export function service(env: NodeJS.ProcessEnv = process.env) {
  if (privateMode(env)) {
    const origin = env.API_ORIGIN ?? 'http://127.0.0.1:4100';
    return ['http://api:4100', 'http://127.0.0.1:4100'].includes(origin)
      ? { base: origin + '/api/v1', headers: new Headers() }
      : null;
  }
  if (
    env.PUBLIC_DEMO_MODE !== 'true' ||
    env.API_BASE_URL !== 'https://api-bi.ordex.lat/api/v1' ||
    !env.DEMO_API_TOKEN ||
    !/^[0-9a-f]{64}$/.test(env.DEMO_API_TOKEN)
  )
    return null;
  return {
    base: env.API_BASE_URL,
    headers: new Headers({ Authorization: 'Bearer ' + env.DEMO_API_TOKEN }),
  };
}
