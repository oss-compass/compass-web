import { EventEmitter } from 'events';
import { act, renderHook } from '@testing-library/react';
import { useAppGA } from './ga';

let mockEvents: EventEmitter;
jest.mock('next/router', () => ({
  useRouter: () => ({ events: mockEvents }),
}));
const id = 'G-TEST';
const flag = `ga-disable-${id}`;
const community = '/intelligent-analysis/experience/issue-contribution';

beforeEach(() => {
  mockEvents = new EventEmitter();
  window.history.replaceState({}, '', '/about');
  window.gtag = jest.fn();
});

afterEach(() => {
  Reflect.deleteProperty(window, flag);
  Reflect.deleteProperty(window, 'gtag');
});

it('pauses GA before entering an experience page and resumes after leaving it', () => {
  renderHook(() => useAppGA(id));
  act(() => {
    mockEvents.emit('routeChangeStart', community);
    mockEvents.emit('routeChangeComplete', community);
  });
  expect(Reflect.get(window, flag)).toBe(true);
  expect(window.gtag).not.toHaveBeenCalled();

  act(() => mockEvents.emit('routeChangeStart', '/about'));
  expect(Reflect.get(window, flag)).toBe(true);
  act(() => mockEvents.emit('routeChangeComplete', '/about'));
  expect(Reflect.get(window, flag)).toBeUndefined();
  expect(window.gtag).toHaveBeenCalledWith('config', id, {
    page_path: '/about',
  });
});

it('preserves an existing GA opt-out when a transition is cancelled', () => {
  Reflect.set(window, flag, true);
  const { unmount } = renderHook(() => useAppGA(id));
  act(() => {
    mockEvents.emit('routeChangeStart', community);
    mockEvents.emit('routeChangeError');
  });
  expect(Reflect.get(window, flag)).toBe(true);
  unmount();
  expect(Reflect.get(window, flag)).toBe(true);
});
