import { Space, Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import { cargoSizeText, type CargoShown } from './cargo';

/** Load type and load class as small tags (never colour alone: the text is always there). */
export function CargoTag({
  value,
  showSize,
  classOnly,
}: {
  value: CargoShown;
  showSize?: boolean;
  /** Only the class tag (vehicle type master: the heaviest class carried). */
  classOnly?: boolean;
}) {
  const { t } = useTranslation();
  const loadType = value.loadType ?? 'FTL';
  const cls = value.cargoClass ?? 'STANDARD';
  const size = showSize ? cargoSizeText(value) : undefined;
  return (
    <Space size={4} wrap>
      {!classOnly && (
        <Tag style={{ marginInlineEnd: 0 }}>{t(`enq.cargo.load_types.${loadType}`)}</Tag>
      )}
      <Tag
        color={cls === 'STANDARD' ? undefined : cls === 'ODC' ? 'orange' : 'red'}
        style={{ marginInlineEnd: 0 }}
      >
        {t(`enq.cargo.classes.${cls}`)}
        {size ? ` · ${size}` : ''}
      </Tag>
    </Space>
  );
}
