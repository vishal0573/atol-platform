import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { Input } from 'antd';
import { useTranslation } from 'react-i18next';
import { Form, FormField, useZodForm } from '@/components/Form';
import { loginSchema, normaliseIdentifier, type LoginValues } from './schemas';

export interface LoginFormProps {
  /** Perform the sign-in. Throw an AppError to show server errors. */
  onLogin: (input: { identifier: string; password: string }) => Promise<void>;
}

/** Email-or-mobile plus password. Validation, loading state and double-submit protection come from <Form>. */
export function LoginForm({ onLogin }: LoginFormProps) {
  const { t } = useTranslation();
  const form = useZodForm(loginSchema, { identifier: '', password: '' });

  return (
    <Form<LoginValues>
      name="login"
      form={form}
      guardUnsaved={false}
      submitBlock
      submitLabel={t('auth.login.submit')}
      submittingLabel={t('auth.login.submitting')}
      onSubmit={(v) =>
        onLogin({ identifier: normaliseIdentifier(v.identifier), password: v.password })
      }
    >
      <FormField<LoginValues>
        name="identifier"
        label={t('auth.login.identifier.label')}
        render={(field, invalid, id) => (
          <Input
            {...field}
            id={id}
            size="large"
            status={invalid ? 'error' : undefined}
            prefix={<UserOutlined />}
            placeholder={t('auth.login.identifier.placeholder')}
            // email, mobile number or employee code: the plain keyboard has letters, digits and @
            autoComplete="username"
          />
        )}
      />
      <FormField<LoginValues>
        name="password"
        label={t('auth.login.password.label')}
        render={(field, invalid, id) => (
          <Input.Password
            {...field}
            id={id}
            size="large"
            status={invalid ? 'error' : undefined}
            prefix={<LockOutlined />}
            placeholder={t('auth.login.password.placeholder')}
            autoComplete="current-password"
          />
        )}
      />
    </Form>
  );
}
