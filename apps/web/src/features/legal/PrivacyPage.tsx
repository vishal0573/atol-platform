import { LegalDocument } from './LegalDocument';

/** Public privacy policy (/privacy): needed as a public URL for the Play Store listing. */
export default function PrivacyPage() {
  return (
    <LegalDocument
      ns="legal.privacy"
      extraLink={{ to: '/account-deletion', labelKey: 'legal.privacy.delete_link' }}
    />
  );
}
