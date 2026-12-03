import { Alert, Button, Form as AntForm, Modal } from 'antd';
import { useEffect, useState, type ReactNode } from 'react';
import {
  FormProvider,
  type DefaultValues,
  type FieldValues,
  type UseFormReturn,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { toAppError } from '@/api/problem';
import { useZodForm } from '@/components/Form';
import { useBp } from '@/hooks/useBp';
import { applyDemandErrors } from './formErrors';

export interface ActionDialogProps<S extends z.ZodTypeAny> {
  open: boolean;
  title: ReactNode;
  okText: ReactNode;
  danger?: boolean;
  schema: S;
  defaults: DefaultValues<z.input<S>>;
  /** Form controls; use FormField so errors show under the right control. */
  children: (form: UseFormReturn<z.input<S>, unknown, z.output<S>>) => ReactNode;
  /** Throw to keep the dialog open and show the error; resolve to close it. */
  onSubmit: (values: z.output<S>) => Promise<unknown>;
  onClose: () => void;
  /** Called when the server says the record changed (409 VERSION_CONFLICT): reload and close. */
  onConflict?: () => void;
  intro?: ReactNode;
}

/**
 * One dialog for every lifecycle action (pause, extend, close, cancel, fail...): a zod form with
 * translated errors, server errors under the fields or in an alert, and submit disabled while
 * the request runs (double-submit protection).
 */
export function ActionDialog<S extends z.ZodTypeAny>({
  open,
  title,
  okText,
  danger,
  schema,
  defaults,
  children,
  onSubmit,
  onClose,
  onConflict,
  intro,
}: ActionDialogProps<S>) {
  const { t } = useTranslation();
  const bp = useBp();
  const form = useZodForm(schema, defaults);
  const [messages, setMessages] = useState<string[]>([]);
  const [conflict, setConflict] = useState(false);
  const { isSubmitting } = form.formState;

  useEffect(() => {
    if (open) {
      form.reset(defaults);
      setMessages([]);
      setConflict(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const run = form.handleSubmit(async (values) => {
    setMessages([]);
    try {
      await onSubmit(values);
      onClose();
    } catch (e) {
      setConflict(toAppError(e).code === 'VERSION_CONFLICT');
      setMessages(applyDemandErrors(form as unknown as UseFormReturn<FieldValues>, e).messages);
    }
  });

  return (
    <Modal
      open={open}
      title={title}
      onCancel={() => !isSubmitting && onClose()}
      maskClosable={false}
      destroyOnHidden
      width={bp === 'xs' ? '100%' : 520}
      style={bp === 'xs' ? { top: 0, maxWidth: '100vw', margin: 0, paddingBottom: 0 } : undefined}
      footer={[
        <Button key="cancel" disabled={isSubmitting} onClick={onClose}>
          {t('common.button.cancel')}
        </Button>,
        <Button
          key="ok"
          type="primary"
          danger={danger}
          loading={isSubmitting}
          onClick={() => {
            if (!isSubmitting) void run();
          }}
        >
          {okText}
        </Button>,
      ]}
    >
      <FormProvider {...(form as unknown as UseFormReturn<FieldValues>)}>
        <AntForm
          layout="vertical"
          requiredMark={false}
          disabled={isSubmitting}
          noValidate
          onSubmitCapture={(e) => {
            e.preventDefault();
            if (!isSubmitting) void run();
          }}
        >
          {intro}
          {messages.length > 0 && (
            <Alert
              type="error"
              showIcon
              role="alert"
              style={{ marginBottom: 12 }}
              message={messages.join(' ')}
              action={
                conflict && onConflict ? (
                  <Button size="small" onClick={onConflict}>
                    {t('common.button.refresh')}
                  </Button>
                ) : undefined
              }
            />
          )}
          {children(form)}
          {/* Enter submits from a text field */}
          <button type="submit" hidden aria-hidden tabIndex={-1} />
        </AntForm>
      </FormProvider>
    </Modal>
  );
}
