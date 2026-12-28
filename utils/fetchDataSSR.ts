import { logger } from '@navikt/next-logger';
import NetworkError from './NetworkError';
import isValidUUID from './isValidUUID';
import { safeTeamLogger } from './safeTeamLogger';

const fetchDataSSR = async (url: string, forespoerselId: string, token?: string) => {
  if (isValidUUID(forespoerselId) === false) {
    logger.warn(`Ugyldig forespørselId: ${forespoerselId} - må være en gyldig UUID`);
    return { status: 404, data: {} };
  }

  logger.info(`Henter data for forespørselId: ${forespoerselId} fra url: ${url}`);

  try {
    const res = await fetch(`${url}/${forespoerselId}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      }
    });

    if (!res.ok) {
      const fetchError = new NetworkError('An error occurred while fetching the data.');
      // Attach extra info to the error object.
      try {
        fetchError.info = res;
      } catch (error) {
        fetchError.info = { error };
      }
      fetchError.status = res.status;
      throw fetchError;
    }

    try {
      return await res.json();
    } catch (error) {
      const jsonError = new NetworkError('An error occurred while decoding the data.');
      safeTeamLogger.warn(
        { jsonError: error },
        'Feil ved dekoding av backendrespons for forespørselId: ' + forespoerselId + ' - ' + JSON.stringify(error)
      );
      if (typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number') {
        jsonError.status = error.status;
      }
      throw jsonError;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'An error occurred while fetching the data...';
    const networkError = new NetworkError(message);
    if (typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number') {
      networkError.status = error.status;
    }
    networkError.info = error as object;
    throw networkError;
  }
};

export default fetchDataSSR;
