-- Staff self-service password reset by OTP (D-86)
ALTER TYPE "OtpPurpose" ADD VALUE IF NOT EXISTS 'PASSWORD_RESET';
