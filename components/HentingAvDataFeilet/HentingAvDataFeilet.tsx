import { BodyLong, Button, Dialog } from '@navikt/ds-react';
import lokalStyling from './HentingAvDataFeilet.module.css';
import Heading3 from '../Heading3';

interface HentingAvDataFeiletProps {
  handleCloseModal: () => void;
  open: boolean;
  title?: string;
  ariaLabel?: string;
}

export default function HentingAvDataFeilet({
  handleCloseModal,
  open,
  title,
  ariaLabel
}: Readonly<HentingAvDataFeiletProps>) {
  const visningTitle = title ?? 'Henting av data til inntektsmeldingen feilet.';
  const visningAriaLabel = ariaLabel ?? visningTitle;

  const onOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      handleCloseModal();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <Dialog.Popup role='alertdialog' aria-label={visningAriaLabel}>
        <Dialog.Header className={lokalStyling.header}>
          <Dialog.Title>{visningTitle}</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body>
          <div className={lokalStyling.alertTekst}>
            <Heading3>Noe gikk galt under henting av data.</Heading3>
            <BodyLong>Vennligst prøv igjen ved en senere anledning.</BodyLong>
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
