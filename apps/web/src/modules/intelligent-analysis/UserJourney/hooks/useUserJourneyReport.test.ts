import { receivePreviewReport } from './useUserJourneyReport';

jest.mock('../rawData/registry', () => ({}));
jest.mock('../rawData/transform', () => ({}));
jest.mock('../rawData/loader', () => ({}));
jest.mock('../rawData/apiClient', () => ({}));

describe('review preview messages', () => {
  const parent = { postMessage: jest.fn() };
  const original = Object.getOwnPropertyDescriptor(window, 'parent')!;

  beforeEach(() => {
    Object.defineProperty(window, 'parent', {
      configurable: true,
      value: parent,
    });
  });
  afterEach(() => {
    Object.defineProperty(window, 'parent', original);
  });

  it('only accepts snapshots from the embedding window and origin', async () => {
    const result = receivePreviewReport();
    const origin = window.location.origin;
    expect(parent.postMessage).toHaveBeenCalledWith(
      'journey-review-ready',
      origin
    );
    const send = (source: Window, from: string, id: string) => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source,
          origin: from,
          data: { type: 'journey-review-snapshot', report: { id } },
        })
      );
    };
    send(window, origin, 'other-window');
    send(window.parent, 'https://untrusted.invalid', 'other-origin');
    send(window.parent, origin, 'expected');
    await expect(result).resolves.toEqual({ id: 'expected' });
  });

  it('stops listening on cancellation', async () => {
    const controller = new AbortController();
    const result = receivePreviewReport(controller.signal);
    controller.abort();
    await expect(result).rejects.toThrow('取消');
  });
});
