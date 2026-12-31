async function verifyAccessJwt(token, teamDomain, expectedAud) {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid Access token');
  const decode = (s) => JSON.parse(atob(s.replace(/-/g, '+').replace(/_/g, '/')));
  const header = decode(parts[0]);
  const payload = decode(parts[1]);
  if (header.alg !== 'RS256' || !payload.iss?.startsWith(`https://${teamDomain}/`)) throw new Error('Invalid issuer');
  if (!Array.isArray(payload.aud) || !payload.aud.includes(expectedAud)) throw new Error('Invalid audience');
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp < now || payload.nbf > now) throw new Error('Expired token');
  const jwksUrl = `https://${teamDomain}/cdn-cgi/access/certs`;
  const jwksResponse = await fetch(jwksUrl, { cf: { cacheTtl: 300 } });
  if (!jwksResponse.ok) throw new Error('Could not load Access keys');
  const jwks = await jwksResponse.json();
  const jwk = jwks.keys.find(k => k.kid === header.kid);
  if (!jwk) throw new Error('Unknown signing key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const signature = Uint8Array.from(atob(parts[2].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signature, signed);
  if (!valid) throw new Error('Invalid signature');
  return payload;
}
export async function requireAdmin(request, env) {
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD || !env.ADMIN_EMAILS) throw new Error('Admin access is not configured');
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) throw new Error('Access login required');
  const payload = await verifyAccessJwt(token, env.ACCESS_TEAM_DOMAIN, env.ACCESS_AUD);
  const email = String(payload.email || '').toLowerCase();
  const admins = env.ADMIN_EMAILS.split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  if (!admins.includes(email)) throw new Error('Not authorized');
  return email;
}
