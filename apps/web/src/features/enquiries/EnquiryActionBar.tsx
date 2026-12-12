import {
  CheckCircleOutlined,
  CopyOutlined,
  EditOutlined,
  FieldTimeOutlined,
  FileDoneOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  RetweetOutlined,
  SendOutlined,
  StopOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { Button, Space } from 'antd';
import type { EnquiryDetailCtl } from './useEnquiryDetail';

/** Lifecycle buttons, driven by the server's `actions[]` and the user's permissions. */
export function EnquiryActionBar({ c }: { c: EnquiryDetailCtl }) {
  const {
    e,
    t,
    navigate,
    setDialog,
    setNeedsConfirm,
    canPost,
    canCreate,
    canClose,
    canRateSent,
    canConvertA,
    canConvertB,
    copier,
    has,
    act,
    quick,
    closeOutcomes,
  } = c;
  const buttons: JSX.Element[] = [];
  const btn = (
    key: string,
    label: string,
    icon: JSX.Element,
    onClick: () => void,
    opts: { primary?: boolean; danger?: boolean } = {},
  ) =>
    buttons.push(
      <Button
        key={key}
        icon={icon}
        type={opts.primary ? 'primary' : 'default'}
        danger={opts.danger}
        onClick={onClick}
        disabled={act.isPending || copier.pending}
      >
        {label}
      </Button>,
    );
  if (canPost && (has('post') || has('schedule'))) {
    btn(
      'post',
      t('enq.action.review_post'),
      <SendOutlined />,
      () => navigate(`/enquiries/${e.id}/post`),
      {
        primary: true,
      },
    );
  }
  // editing a draft is `enquiries.create` on the server (PATCH), posting is `enquiries.post`
  if (canCreate && (has('post') || has('schedule')))
    btn('edit', t('enq.action.edit'), <EditOutlined />, () => navigate(`/enquiries/${e.id}/edit`));
  if (canPost && has('unschedule'))
    btn(
      'unschedule',
      t('enq.action.unschedule'),
      <UndoOutlined />,
      () => void quick('unschedule', 'enq.msg.unscheduled'),
    );
  if (canRateSent && has('mark_rate_sent'))
    btn(
      'rate_sent',
      t('enq.action.rate_sent'),
      <FileDoneOutlined />,
      () => setDialog('rate_sent'),
      { primary: true },
    );
  if (canConvertA && canConvertB && has('convert') && e.remainingQty > 0)
    btn('convert', t('enq.action.convert'), <RetweetOutlined />, () => setDialog('convert'), {
      primary: !has('mark_rate_sent'),
    });
  if (canPost && has('pause'))
    btn('pause', t('enq.action.pause'), <PauseCircleOutlined />, () => setDialog('pause'));
  if (canPost && has('resume'))
    btn(
      'resume',
      t('enq.action.resume'),
      <PlayCircleOutlined />,
      () => void quick('resume', 'enq.msg.resumed'),
    );
  if (canPost && has('pause'))
    btn('extend', t('enq.action.extend'), <FieldTimeOutlined />, () => setDialog('extend'));
  if (canClose && closeOutcomes.length > 0)
    btn('close', t('enq.action.close'), <CheckCircleOutlined />, () => setDialog('close'));
  if (has('reopen'))
    btn('reopen', t('enq.action.reopen'), <UndoOutlined />, () => setDialog('reopen'));
  if (canCreate) btn('copy', t('enq.action.copy'), <CopyOutlined />, () => void copier.copy(e.id));
  if (canClose && has('cancel'))
    btn(
      'cancel',
      t('enq.action.cancel'),
      <StopOutlined />,
      () => {
        setNeedsConfirm(false);
        setDialog('cancel');
      },
      { danger: true },
    );

  return (
    <Space wrap data-testid="enquiry-actions" role="group" aria-label={t('enq.detail.actions')}>
      {buttons}
    </Space>
  );
}
