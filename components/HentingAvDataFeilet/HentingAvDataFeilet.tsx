import { BodyLong, Button, Dialog } from '@navikt/ds-react';
import lokalStyling from './HentingAvDataFeilet.module.css';
import Heading3 from '../Heading3';

interface HentingAvDataFeiletProps {
  handleCloseModal: () => void;
  open: boolean;
  title?: string;
  ariaLabel?: string;
  manglerTilgang?: boolean;
}

export default function HentingAvDataFeilet({
  handleCloseModal,
  open,
  title,
  ariaLabel,
  manglerTilgang = false
}: Readonly<HentingAvDataFeiletProps>) {
  const visningTitle =
    title ??
    (manglerTilgang ? 'Du har ikke tilgang til denne forespørselen' : 'Henting av data til inntektsmeldingen feilet.');
  const veiledning = manglerTilgang
    ? 'Sjekk at du har riktige tilganger i Altinn.'
    : 'Vennligst prøv igjen ved en senere anledning.';
  const visningAriaLabel = ariaLabel ?? visningTitle;

  const onOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      handleCloseModal();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <Dialog.Popup aria-label={visningAriaLabel}>
        <Dialog.Header className={lokalStyling.header}>
          <Dialog.Title>{visningTitle}</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body>
          <div className={lokalStyling.alertTekst}>
            {!manglerTilgang && <Heading3>Noe gikk galt under henting av data.</Heading3>}
            <BodyLong>{veiledning}</BodyLong>
          </div>
        </Dialog.Body>
        <Dialog.Footer>
          <Button variant='primary' onClick={handleCloseModal}>
            Lukk
          </Button>
        </Dialog.Footer>
      </Dialog.Popup>
    </Dialog>
  );
}
