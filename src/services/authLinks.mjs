// Tokens live in the URL fragment, which is not sent to the server with page requests.
export function parseAuthAction(hash) {
  if (typeof hash !== 'string') return null;
  for (const [prefix, type] of [['#/verify-email/', 'verify'], ['#/reset-password/', 'reset']]) {
    if (hash.startsWith(prefix)) return { type, token: hash.slice(prefix.length) };
  }
  return null;
}
export function validAuthToken(token) {
  return typeof token === 'string' && /^[a-f0-9]{64}$/i.test(token);
}
