import type { MottattKvittering } from '../state/useKvitteringInit';
import { MottattKvitteringSchema } from '../schema/MottattKvitteringSchema';
import fetchKvitteringsdataSSR from './fetchKvitteringsdataSSR';
import validerBackendrespons from './validerBackendrespons';

export default async function hentKvitteringsdataSSR(
  pathSlug?: string | Array<string>,
  token?: string
): Promise<{ data: MottattKvittering | null }> {
  if (Array.isArray(pathSlug)) {
    return { data: null };
  }

  if (pathSlug) {
    const response = await fetchKvitteringsdataSSR(
      'http://' + globalThis.process.env.IM_API_URI + process.env.KVITTERINGDATA_API,
      pathSlug,
      token
    );
    return {
      data: validerBackendrespons(MottattKvitteringSchema, response.data, 'Ugyldig respons ved henting av kvittering')
    };
  }
  return { data: null };
}
