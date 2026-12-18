import { getToken, requestOboToken, validateToken } from '@navikt/oasis';
import httpProxyMiddleware from 'next-http-proxy-middleware';
import { createMocks } from 'node-mocks-http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../../../pages/api/flexjar-backend';

vi.mock('@navikt/oasis', () => ({
  getToken: vi.fn(),
  validateToken: vi.fn(),
  requestOboToken: vi.fn()
}));

vi.mock('@navikt/next-logger', () => ({
  logger: { info: vi.fn(), error: vi.fn() }
}));

vi.mock('next-http-proxy-middleware', () => ({
  default: vi.fn()
}));

describe('Flexjar API', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('FLEXJAR_URL', 'flexjar.example.no');
    vi.stubEnv('FLEXJAR_BACKEND_CLIENT_ID', 'client-id');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    { reason: 'missing token', token: null, valid: false },
    { reason: 'invalid token', token: 'token', valid: false },
    { reason: 'OBO error', token: 'token', valid: true }
  ])('ends the response with 401 for $reason without calling the proxy', async ({ token, valid }) => {
    vi.mocked(getToken).mockReturnValue(token);
    vi.mocked(validateToken).mockResolvedValue(
      valid ? { ok: true, payload: {} } : { ok: false, error: new Error('Invalid token'), errorType: 'unknown' }
    );
    vi.mocked(requestOboToken).mockResolvedValue({ ok: false, error: new Error('OBO failed') });
    const { req, res } = createMocks({ method: 'POST' });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(res._isEndCalled()).toBe(true);
    expect(res._getData()).toBe('');
    expect(httpProxyMiddleware).not.toHaveBeenCalled();
  });
});
