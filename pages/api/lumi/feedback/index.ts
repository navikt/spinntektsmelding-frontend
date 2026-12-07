import { getToken, requestTokenxOboToken, validateIdportenToken } from '@navikt/oasis';
import type { NextApiRequest, NextApiResponse } from 'next';
import { text } from 'node:stream/consumers';

export const config = {
  api: {
    bodyParser: false
  }
};

export default async function handler(request: NextApiRequest, res: NextApiResponse) {
  if (request.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }

  const host = process.env.LUMI_API_HOST;
  const audience = process.env.LUMI_AUDIENCE;
  const feedbackPath = process.env.LUMI_FEEDBACK_PATH;
  if (!host || !audience || !feedbackPath) {
    console.error('Lumi-konfigurasjon mangler');
    return res.status(500).end();
  }

  const token = getToken(request);
  if (!token) {
    return res.status(401).end();
  }

  const validation = await validateIdportenToken(token);
  if (!validation.ok) {
    return res.status(401).end();
  }

  const obo = await requestTokenxOboToken(token, audience);
  if (!obo.ok) {
    console.error('Tokenveksling feilet:', obo.error.message);
    return res.status(500).end();
  }

  // transportPayload fra widgeten, sendt videre uendret
  const body = await text(request);

  let response: Response;
  let errorText = '';
  try {
    response = await fetch(`${host}${feedbackPath}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${obo.token}`,
        'Content-Type': 'application/json'
      },
      body,
      // Gi opp før widgeten, som venter i ti sekunder
      signal: AbortSignal.timeout(8_000)
    });
    if (!response.ok) {
      errorText = await response.text();
    }
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    console.error('Lumi API svarte ikke:', error);
    return res.status(timedOut ? 504 : 502).end();
  }

  if (!response.ok) {
    console.error(`Lumi API svarte med ${response.status}: ${errorText}`);
  }

  const retryAfter = response.headers.get('Retry-After');
  if (retryAfter) {
    res.setHeader('Retry-After', retryAfter);
  }
  return res.status(response.status).end();
}
