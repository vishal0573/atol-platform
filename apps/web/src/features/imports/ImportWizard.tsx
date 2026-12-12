import { useParams } from 'react-router-dom';
import { NewImport } from './NewImport';
import { BatchReview } from './BatchReview';
import { DownloadButton, WizardSteps } from './wizardParts';

export { BatchReview, DownloadButton, WizardSteps };

export default function ImportWizardPage() {
  const { type, id } = useParams();
  if (id) return <BatchReview id={id} />;
  return <NewImport type={type ?? ''} />;
}
