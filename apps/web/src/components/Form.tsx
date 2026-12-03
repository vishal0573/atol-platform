import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, App, Button, Form as AntForm, Input } from 'antd';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Controller,
  FormProvider,
  useForm,
  type ControllerRenderProps,
  type DefaultValues,
  type FieldPath,
  type FieldValues,
  type UseFormReturn,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router-dom';
import type { z } from 'zod';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import i18n from '@/i18n';

/** Encode an i18n key plus params as a zod/RHF message. Translated at render time, so language switches apply. */
export function vmsg(key: string, params?: Record<string, unknown>): string {
  return params ? JSON.stringify({ key, params }) : key;
}

function translateMessage(msg: string | undefined): string | undefined {
  if (!msg) return undefined;
  if (msg.startsWith('{')) {
    try {
      const { key, params } = JSON.parse(msg) as { key: string; params?: Record<string, unknown> };
      return i18n.t(key, params);
    } catch {
      return msg;
    }
  }
  return i18n.exists(msg) ? i18n.t(msg) : msg;
}

export function useZodForm<S extends z.ZodTypeAny>(
  schema: S,
  defaultValues: DefaultValues<z.input<S>>,
) {
  return useForm<z.input<S>, unknown, z.output<S>>({
    resolver: zodResolver(schema),
    defaultValues,
    mode: 'onBlur', // validate on blur, then live while fixing (design 10 s1.1)
    reValidateMode: 'onChange',
  });
}

/** val.min_length / val.max_length use {{n}}; the API sends { min } / { max }. */
function serverParams(fe: { code: string; params?: Record<string, unknown> }) {
  const p = fe.params;
  if (!p) return p;
  if (fe.code === 'MIN_LENGTH' && p.min !== undefined) return { ...p, n: p.min };
  if (fe.code === 'MAX_LENGTH' && p.max !== undefined) return { ...p, n: p.max };
  return p;
}

/**
 * Map a 422 problem+json onto fields (design 10 s5): the localised message of the error `code`
 * is shown, never the server's English text. Returns true when at least one field error was set.
 * Unknown codes fall back to val.server_generic.
 */
export function applyServerErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  error: unknown,
): boolean {
  const err = toAppError(error);
  if (err.status !== 422 || err.fieldErrors.length === 0) return false;
  err.fieldErrors.forEach((fe, i) => {
    const key = `val.${fe.code.toLowerCase()}`;
    form.setError(
      fe.field as FieldPath<T>,
      {
        type: 'server',
        message: vmsg(i18n.exists(key) ? key : 'val.server_generic', serverParams(fe)),
      },
      { shouldFocus: i === 0 },
    );
  });
  return true;
}

function UnsavedGuard({ dirty }: { dirty: boolean }) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    modal.confirm({
      title: t('val.unsaved'),
      okText: t('common.button.leave'),
      cancelText: t('common.button.cancel'),
      onOk: () => blocker.proceed(),
      onCancel: () => blocker.reset(),
    });
  }, [blocker, modal, t]);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
  return null;
}

export interface FormProps<T extends FieldValues, O = T> {
  form: UseFormReturn<T, unknown, O>;
  /** Throw (e.g. an AppError from axios) to surface server errors under the fields. */
  onSubmit: (values: O) => Promise<unknown> | unknown;
  children: ReactNode;
  submitLabel: ReactNode;
  submittingLabel?: ReactNode;
  /** Extra buttons next to submit (cancel, etc.). */
  extra?: ReactNode;
  /** Ask before leaving with unsaved edits. Needs a data router. Default true. */
  guardUnsaved?: boolean;
  submitBlock?: boolean;
  name?: string;
}

/**
 * react-hook-form + zod + AntD form wrapper (ATOL-014): translated field errors, 422 server errors
 * under the right field, form-level Alert for other errors, submit disabled while pending and
 * Enter ignored while submitting (double-submit protection), unsaved-changes guard.
 */
export function Form<T extends FieldValues, O = T>({
  form,
  onSubmit,
  children,
  submitLabel,
  submittingLabel,
  extra,
  guardUnsaved = true,
  submitBlock = false,
  name,
}: FormProps<T, O>) {
  const [formError, setFormError] = useState<string | null>(null);
  const { isSubmitting, isDirty, isSubmitSuccessful } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await onSubmit(values);
    } catch (e) {
      if (!applyServerErrors(form as unknown as UseFormReturn<FieldValues>, e)) {
        setFormError(errorMessage(toAppError(e)));
      }
    }
  });

  return (
    <FormProvider {...(form as unknown as UseFormReturn<FieldValues>)}>
      {guardUnsaved && <UnsavedGuard dirty={isDirty && !isSubmitting && !isSubmitSuccessful} />}
      <AntForm
        name={name}
        layout="vertical"
        requiredMark={false}
        disabled={isSubmitting}
        onFinish={() => undefined}
        onSubmitCapture={(e) => {
          e.preventDefault();
          if (isSubmitting) return; // ignore double Enter / double click
          void submit(e);
        }}
        noValidate
      >
        {formError && (
          <Alert
            type="error"
            showIcon
            role="alert"
            message={formError}
            style={{ marginBottom: 16 }}
          />
        )}
        {children}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button
            type="primary"
            htmlType="submit"
            loading={isSubmitting}
            block={submitBlock}
            size={submitBlock ? 'large' : 'middle'}
          >
            {isSubmitting && submittingLabel ? submittingLabel : submitLabel}
          </Button>
          {extra}
        </div>
      </AntForm>
    </FormProvider>
  );
}

export interface FormFieldProps<T extends FieldValues> {
  name: FieldPath<T>;
  label: ReactNode;
  /** Custom control. Defaults to an AntD Input. */
  render?: (
    field: ControllerRenderProps<T, FieldPath<T>>,
    invalid: boolean,
    id: string,
  ) => ReactNode;
  extra?: ReactNode;
}

/** Field bound to the surrounding <Form>; shows the translated error under the control. */
export function FormField<T extends FieldValues = FieldValues>({
  name,
  label,
  render,
  extra,
}: FormFieldProps<T>) {
  // Re-render when the language changes so error text re-translates.
  useTranslation();
  return (
    <Controller<T>
      name={name}
      render={({ field, fieldState }) => (
        <AntForm.Item
          label={label}
          htmlFor={name}
          validateStatus={fieldState.error ? 'error' : undefined}
          help={translateMessage(fieldState.error?.message)}
          extra={extra}
        >
          {render ? (
            render(field, !!fieldState.error, name)
          ) : (
            <Input {...field} id={name} status={fieldState.error ? 'error' : undefined} />
          )}
        </AntForm.Item>
      )}
    />
  );
}
