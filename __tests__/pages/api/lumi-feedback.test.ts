import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createMocks } from 'node-mocks-http';
import { getToken, requestTokenxOboToken, validateIdportenToken } from '@navikt/oasis';
import handler from '../../../pages/api/lumi/feedback';

vi.mock('@navikt/oasis', () => ({
  getToken: vi.fn(),
  requestTokenxOboToken: vi.fn(),
  validateIdportenToken: vi.fn()
}));

describe('API Route: /api/lumi/feedback', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('LUMI_API_HOST', 'https://lumi.example.com');
    vi.stubEnv('LUMI_AUDIENCE', 'lumi-audience');
    vi.stubEnv('LUMI_FEEDBACK_PATH', '/feedback');
    vi.stubGlobal('fetch', fetchMock);
    vi.mocked(getToken).mockReturnValue('idporten-token');
    vi.mocked(validateIdportenToken).mockResolvedValue({ ok: true, payload: {} });
    vi.mocked(requestTokenxOboToken).mockResolvedValue({ ok: true, token: 'obo-token' });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('rejects methods other than POST without forwarding the request', async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({ method: 'GET' });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader('Allow')).toBe('POST');
    expect(res._isEndCalled()).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forwards the raw payload and returns the upstream status and Retry-After', async () => {
    const body = '{ "answer": "\\u00e6", "rating": 5 }\n';
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({ method: 'POST' });
    Object.assign(req, {
      async *[Symbol.asyncIterator]() {
        yield Buffer.from(body.slice(0, 12));
        yield Buffer.from(body.slice(12));
      }
    });
    fetchMock.mockResolvedValue(new Response(null, { status: 201, headers: { 'Retry-After': '10' } }));

    await handler(req, res);

    expect(getToken).toHaveBeenCalledWith(req);
    expect(requestTokenxOboToken).toHaveBeenCalledWith('idporten-token', 'lumi-audience');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://lumi.example.com/feedback',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer obo-token',
          'Content-Type': 'application/json'
        },
        body
      })
    );
    expect(res._getStatusCode()).toBe(201);
    expect(res.getHeader('Retry-After')).toBe('10');
    expect(res._getData()).toBe('');
    expect(res._isEndCalled()).toBe(true);
  });

  it('ends the response when authentication is missing', async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({ method: 'POST' });
    vi.mocked(getToken).mockReturnValue(null);

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(res._isEndCalled()).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
