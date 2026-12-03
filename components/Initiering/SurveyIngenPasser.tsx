// Krever @navikt/lumi-survey 2.6.0 eller nyere.
import { LumiSurveyInline } from '@navikt/lumi-survey/client';
// import { survey } from "./survey";
import lokalStyling from './SurveyIngenPasser.module.css';
import type { SurveyDocumentV1 } from '@navikt/lumi-survey';

export const survey = {
  authoringSchemaVersion: 1,
  pages: [
    {
      description: '',
      id: 'sporsmal',
      questions: [
        {
          description: 'Svaret brukes bare til å forbedre denne siden og tas ikke med i saksbehandlingen.',
          id: 'sporsmal',
          maxLength: 1000,
          minRows: 4,
          prompt: 'Hvilken situasjon mangler i listen?',
          required: false,
          type: 'text'
        }
      ],
      title: ''
    }
  ],
  type: 'custom'
} satisfies SurveyDocumentV1;

export function SurveyIngenPasser() {
  return (
    // <div className={lokalStyling.surveyIngenPasser}>
    <LumiSurveyInline
      surveyId='ingen-av-situasjonene-passer-mi'
      survey={survey}
      transport={{ endpoint: '/api/lumi/feedback' }}
      style={{ panelBackground: 'neutral-soft', containerClassName: lokalStyling.surveyIngenPasser }}
    />
    // </div>
  );
}
