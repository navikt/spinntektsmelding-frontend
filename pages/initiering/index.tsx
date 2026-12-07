import { GetServerSideProps, NextPage } from 'next';
import dynamic from 'next/dynamic';

import type { InitieringSkjemaProps } from '../../components/Initiering/InitieringSkjema';
import { hentNyeSelvbestemteAlternativer } from '../../utils/unleash.server';

const InitieringSkjema = dynamic<InitieringSkjemaProps>(() => import('../../components/Initiering/InitieringSkjema'), {
  ssr: false,
  loading: () => <output>Forbereder skjemaet...</output>
});

export const getServerSideProps: GetServerSideProps<InitieringSkjemaProps> = async ({ res, query }) => {
  res.setHeader('Cache-Control', 'private, no-store');
  return {
    props: {
      nyeSelvbestemteAlternativer: await hentNyeSelvbestemteAlternativer(),
      startNyInntektsmelding: query.ny === 'true'
    }
  };
};

const Initiering: NextPage<InitieringSkjemaProps> = (props) => <InitieringSkjema {...props} />;

export default Initiering;
