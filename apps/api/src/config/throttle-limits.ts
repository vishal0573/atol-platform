/**
 * Per-route throttle limits are read by @Throttle decorators (which are evaluated at import time), so the
 * validated env values are published here once at boot (AppModule). Defaults match doc 03 section 1.
 */
export const throttleLimits = { login: 10, otpRequest: 3 };
