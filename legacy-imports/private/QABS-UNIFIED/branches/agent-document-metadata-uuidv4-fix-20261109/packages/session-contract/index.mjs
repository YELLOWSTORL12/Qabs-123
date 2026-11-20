export const SESSION_COOKIE_NAME = 'qabs_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 8;
export const SESSION_TRANSPORT = 'secure-cookie';

export function sessionCookie(token, maxAge = SESSION_TTL_SECONDS) {
  return `${SESSION_COOKIE_NAME}=${token}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=Strict`;
}

export function expiredSessionCookie() {
  return sessionCookie('', 0);
}

export function sessionTokenFromRequest(request, { allowBearer = false } = {}) {
  const cookieHeader = request.headers.get('cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const [name, ...valueParts] = part.trim().split('=');
    if (name === SESSION_COOKIE_NAME && valueParts.length > 0) return valueParts.join('=');
  }
  if (!allowBearer) return null;
  const match = /^Bearer ([A-Za-z0-9_-]{43,})$/.exec(request.headers.get('authorization') || '');
  return match?.[1] || null;
}
