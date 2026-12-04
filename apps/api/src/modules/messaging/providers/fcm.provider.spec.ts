import { ProviderError, type ProviderMessage } from '../messaging.types';
import { classifyFcmError, FcmProvider } from './fcm.provider';

const fcmError = (code: string) => Object.assign(new Error(code), { code });

const message: ProviderMessage = {
  id: 'msg-1',
  channel: 'PUSH',
  address: 'user:u1',
  language: 'HI',
  templateCode: 'requirement_new',
  idempotencyKey: 'k',
  payload: {
    number: 'PLC-1',
    kind: 'PLACEMENT',
    priority: 'URGENT',
    requirementId: 'req-1',
    templateCode: 'requirement_new',
    clientRate: 99999, // must never reach the device
  },
};

function build(devices: { id: string; fcmToken: string }[], send: jest.Mock) {
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const prisma = {
    device: { findMany: jest.fn().mockResolvedValue(devices), updateMany },
  };
  const translate = jest.fn((key: string, o: { lang: string }) => `${o.lang}:${key}`);
  const provider = new FcmProvider(prisma as never, { send } as never, { translate } as never);
  return { provider, updateMany, translate, prisma };
}

describe('FcmProvider', () => {
  it('sends a data + notification message with only ids in data, in the recipient language', async () => {
    const send = jest.fn().mockResolvedValue('projects/p/messages/abc');
    const { provider, translate } = build([{ id: 'd1', fcmToken: 'tok1' }], send);
    const res = await provider.send(message);
    expect(res).toEqual({
      providerMsgId: 'projects/p/messages/abc',
      costPaise: 0,
      billable: false,
    });
    const sent = send.mock.calls[0][0];
    expect(sent.token).toBe('tok1');
    expect(sent.data).toEqual({
      messageId: 'msg-1',
      type: 'requirement',
      kind: 'placement',
      id: 'req-1',
      deepLink: 'atol://requirement/req-1',
    });
    expect(JSON.stringify(sent)).not.toContain('99999');
    expect(sent.notification.title).toBe('hi:push.requirement_new.title');
    expect(translate).toHaveBeenCalledWith('push.requirement_new.body', {
      lang: 'hi',
      args: { number: 'PLC-1' },
    });
    expect(sent.android.notification.channelId).toBe('critical');
    expect(sent.android.collapseKey).toBe('requirement:req-1');
  });

  it('uses the generic text for a template without a push text', async () => {
    const send = jest.fn().mockResolvedValue('n');
    const { provider } = build([{ id: 'd1', fcmToken: 't' }], send);
    await provider.send({ ...message, templateCode: 'something_else' });
    expect(send.mock.calls[0][0].notification.title).toBe('hi:push.generic.title');
  });

  it('fails permanently (WhatsApp takes over) when the user has no device with a token', async () => {
    const { provider } = build([], jest.fn());
    await expect(provider.send(message)).rejects.toMatchObject({
      code: 'NO_DEVICE',
      retryable: false,
    });
  });

  it('an unregistered token is cleared and the message fails permanently', async () => {
    const send = jest
      .fn()
      .mockRejectedValue(fcmError('messaging/registration-token-not-registered'));
    const { provider, updateMany } = build([{ id: 'd1', fcmToken: 'dead' }], send);
    const err = await provider.send(message).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect(err).toMatchObject({ code: 'TOKEN_INVALID', retryable: false });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'd1', fcmToken: 'dead' },
      data: { fcmToken: null },
    });
  });

  it('a transient error is retryable and keeps the token', async () => {
    const send = jest.fn().mockRejectedValue(fcmError('messaging/server-unavailable'));
    const { provider, updateMany } = build([{ id: 'd1', fcmToken: 't' }], send);
    await expect(provider.send(message)).rejects.toMatchObject({
      code: 'messaging/server-unavailable',
      retryable: true,
    });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('succeeds when one of two devices accepts, still clearing the dead one', async () => {
    const send = jest
      .fn()
      .mockRejectedValueOnce(fcmError('messaging/invalid-registration-token'))
      .mockResolvedValueOnce('ok');
    const { provider, updateMany } = build(
      [
        { id: 'd1', fcmToken: 'bad' },
        { id: 'd2', fcmToken: 'good' },
      ],
      send,
    );
    await expect(provider.send(message)).resolves.toMatchObject({ providerMsgId: 'ok' });
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it('classifies errors', () => {
    expect(classifyFcmError(fcmError('messaging/registration-token-not-registered'))).toMatchObject(
      {
        dead: true,
        retryable: false,
      },
    );
    expect(classifyFcmError(fcmError('messaging/third-party-auth-error'))).toMatchObject({
      dead: false,
      retryable: false,
    });
    expect(classifyFcmError(fcmError('messaging/quota-exceeded')).retryable).toBe(true);
    expect(classifyFcmError(new Error('socket hang up')).retryable).toBe(true);
  });
});
