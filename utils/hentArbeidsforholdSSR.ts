import { logger } from '@navikt/next-logger';
import { AnsettelsesforholdSchema, type Ansettelsesforhold } from '../schema/AnsettelsesforholdSchema';
import fetchDataSSR from './fetchDataSSR';
import isValidUUID from './isValidUUID';
import validerBackendrespons from './validerBackendrespons';

export default async function hentArbeidsforholdSSR(
  uuid?: string | Array<string>,
  token?: string
): Promise<Ansettelsesforhold> {
  if (Array.isArray(uuid)) {
    throw new TypeError('Ugyldig uuid: må være en streng, ikke en array');
  }

  if (uuid && isValidUUID(uuid)) {
    logger.info(
      `Henter arbeidsforhold for: http://${globalThis.process.env.IM_API_URI}${globalThis.process.env.ARBEIDSFORHOLD_API}`
    );
    const data = await fetchDataSSR(
      `http://${globalThis.process.env.IM_API_URI}${globalThis.process.env.ARBEIDSFORHOLD_API}`,
      uuid,
      token
    );
    return validerBackendrespons(AnsettelsesforholdSchema, data, 'Ugyldig respons ved henting av arbeidsforhold');
  }
  throw new TypeError('Ugyldig uuid: må være en gyldig UUID');
}
