import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

interface Section {
  title: string;
  body: string[];
}

/**
 * Shared body of the public legal pages (/privacy, /account-deletion): plain headed sections from i18n.
 * The contact point is `legal.contact.url` (one place): the company's public contact page (D-113).
 */
export function LegalDocument({
  ns,
  extraLink,
}: {
  ns: 'legal.privacy' | 'legal.deletion';
  extraLink?: { to: string; labelKey: string };
}) {
  const { t } = useTranslation();
  const sections = t(`${ns}.sections`, { returnObjects: true }) as Section[];
  const contactUrl = t('legal.contact.url');
  return (
    <article>
      <Typography.Title level={2}>{t(`${ns}.title`)}</Typography.Title>
      {ns === 'legal.privacy' && (
        <Typography.Paragraph type="secondary">{t('legal.privacy.updated')}</Typography.Paragraph>
      )}
      <Typography.Paragraph>{t(`${ns}.intro`)}</Typography.Paragraph>
      {sections.map((s) => (
        <section key={s.title}>
          <Typography.Title level={4}>{s.title}</Typography.Title>
          {s.body.length > 1 ? (
            <ul>
              {s.body.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <Typography.Paragraph>{s.body[0]}</Typography.Paragraph>
          )}
        </section>
      ))}
      {
        <Typography.Paragraph>
          {t('legal.contact.label')}:{' '}
          <a href={contactUrl} target="_blank" rel="noopener noreferrer">
            {contactUrl}
          </a>
        </Typography.Paragraph>
      }
      {extraLink && (
        <Typography.Paragraph>
          <Link to={extraLink.to}>{t(extraLink.labelKey)}</Link>
        </Typography.Paragraph>
      )}
    </article>
  );
}
