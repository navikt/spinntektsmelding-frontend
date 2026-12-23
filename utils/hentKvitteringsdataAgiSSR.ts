import { z } from 'zod';
import { SelvbestemtKvitteringSchema } from '../schema/SelvbestemtKvitteringSchema';
import fetchKvitteringsdataSSR from './fetchKvitteringsdataSSR';
import validerBackendrespons from './validerBackendrespons';

const SelvbestemtKvitteringResponseSchema = z.object({ success: SelvbestemtKvitteringSchema });

export type SelvbestemtKvitteringResponse = z.infer<typeof SelvbestemtKvitteringResponseSchema>;

export default async function hentKvitteringsdataAgiSSR(
  pathSlug?: string | Array<string>,
  token?: string
): Promise<{ data: SelvbestemtKvitteringResponse | null }> {
  if (Array.isArray(pathSlug)) {
    return { data: null };
  }

  if (pathSlug) {
    const response = await fetchKvitteringsdataSSR(
      'http://' + globalThis.process.env.IM_API_URI + process.env.INNSENDING_SELVBESTEMT_INNTEKTSMELDING_API,
      pathSlug,
      token
    );
    return {
      ...response,
      data: validerBackendrespons(
        SelvbestemtKvitteringResponseSchema,
        response.data,
        'Ugyldig respons ved henting av selvbestemt kvittering'
      )
    };
  }
  return { data: null };
}
