import { LegalDocument } from './LegalDocument';

/** Public "how to delete your account" page (/account-deletion): Play Store data-deletion URL. */
export default function AccountDeletionInfoPage() {
  return (
    <LegalDocument
      ns="legal.deletion"
      extraLink={{ to: '/privacy', labelKey: 'legal.nav.privacy' }}
    />
  );
}
