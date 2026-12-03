import { PhoneOutlined, WhatsAppOutlined, EyeOutlined } from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { handleApiError } from '@/api/errorHandler';
import { formatMobile } from '@/lib/phone';
import { dialDigits, useRevealContact, type FinderRow } from './api';

/**
 * Reveal-then-call. The list never carries a number: "Show contact" POSTs a CALL contact (audited) and returns it;
 * the number then becomes a `tel:` link. WhatsApp makes its own audited POST and opens the wa.me deep link.
 */
export function ContactActions({
  row,
  routeId,
  vehicleTypeId,
}: {
  row: FinderRow;
  routeId?: string;
  vehicleTypeId?: string;
}) {
  const { t } = useTranslation();
  const [phone, setPhone] = useState<string | null>(null);
  const reveal = useRevealContact();
  const wa = useRevealContact();
  const c = row.contact;
  if (!c) return <Typography.Text type="secondary">{t('common.dash')}</Typography.Text>;

  const showContact = () =>
    reveal.mutate(
      { vendorId: row.vendorId, channel: 'CALL', routeId, vehicleTypeId },
      {
        onSuccess: (r) => setPhone(r.phone),
        onError: (e) => handleApiError(e),
      },
    );
  const openWhatsApp = () =>
    wa.mutate(
      { vendorId: row.vendorId, channel: 'WHATSAPP', routeId, vehicleTypeId },
      {
        onSuccess: (r) => {
          if (r.whatsapp)
            window.open(`https://wa.me/${dialDigits(r.whatsapp)}`, '_blank', 'noopener,noreferrer');
        },
        onError: (e) => handleApiError(e),
      },
    );
  const waReason = !c.whatsapp.available
    ? t(`finder.wa.${c.whatsapp.reason ?? 'NO_NUMBER'}`)
    : row.blacklisted
      ? t('finder.wa.BLACKLISTED')
      : null;

  return (
    <Flex gap={8} wrap align="center" data-testid={`contact-${row.vendorId}`}>
      {phone ? (
        <Button
          type="primary"
          icon={<PhoneOutlined />}
          href={`tel:+${dialDigits(phone)}`}
          aria-label={t('finder.call_aria', { firm: row.firm, phone: formatMobile(phone) })}
          data-testid="call-link"
        >
          {formatMobile(phone)}
        </Button>
      ) : (
        <Button
          icon={<EyeOutlined />}
          onClick={showContact}
          loading={reveal.isPending}
          disabled={!c.phoneAvailable}
          title={!c.phoneAvailable ? t('finder.no_phone') : undefined}
          aria-label={t('finder.reveal_aria', { firm: row.firm })}
          data-testid="reveal-btn"
        >
          {c.phoneAvailable ? t('finder.reveal') : t('finder.no_phone')}
        </Button>
      )}
      <Button
        icon={<WhatsAppOutlined />}
        onClick={openWhatsApp}
        loading={wa.isPending}
        disabled={!!waReason}
        title={waReason ?? undefined}
        aria-label={t('finder.wa_aria', { firm: row.firm })}
        data-testid="wa-btn"
      >
        {t('finder.whatsapp')}
      </Button>
    </Flex>
  );
}
