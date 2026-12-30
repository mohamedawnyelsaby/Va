// @vitest-environment jsdom
//
// The settings page is the only place a user can change their name, choose a
// language or delete their account, so the save path is tested through the real
// component: render it, fill the fields, submit, and check the request it sends
// and what it shows afterwards.
//
// It drives the DOM directly (react-dom/client + act) because this repo does not
// install @testing-library/dom, and a test dependency is not something a page
// should add.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

const m = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: 'en' }),
  useRouter: () => ({ push: m.push, refresh: m.refresh }),
}));
vi.mock('next-auth/react', () => ({ signOut: m.signOut }));

import { setSessionToken } from '@/lib/auth/session-token-client';
import SettingsPage from './page';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

/** What the fake GET answers with; the balance case flips it (PAY-12). */
let accountBalance = 1.5;

const ACCOUNT = {
  id: 'u1',
  email: 'm@example.com',
  name: 'Mohamed',
  image: null,
  piUsername: 'moh',
  piWalletId: 'pi-uid-1234567890abcdef',
  piBalance: 1.5,
  preferences: { language: 'en' },
};

type Reply = { status?: number; body: unknown };

const json = ({ status = 200, body }: Reply) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as unknown as Response;

let patchReply: Reply;
let deleteReply: Reply;
let fetchMock: ReturnType<typeof vi.fn>;
let container: HTMLDivElement;
let root: Root;

const callsFor = (method: string) =>
  fetchMock.mock.calls.filter(
    ([, init]) => ((init as RequestInit | undefined)?.method ?? 'GET').toUpperCase() === method
  );

const bodyOf = (method: string) =>
  JSON.parse(String((callsFor(method)[0] as [string, RequestInit])[1].body));

/** Flushes pending promises and React updates until `ready` holds. */
const until = async (ready: () => boolean) => {
  for (let i = 0; i < 50; i += 1) {
    if (ready()) {return;}
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
  throw new Error('the page never reached the expected state');
};

const field = <T extends HTMLElement>(name: string) =>
  container.querySelector<T>(`[name="${name}"]`);

const labelOf = (id: string) =>
  container.querySelector(`label[for="${id}"]`)?.textContent?.trim() ?? '';

const button = (text: string) =>
  Array.from(container.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === text
  ) as HTMLButtonElement | undefined;

/** Sets a controlled field the way a browser does, so React's onChange fires. */
const type = (element: HTMLInputElement | HTMLSelectElement, value: string) => {
  const proto =
    element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  act(() => {
    setter?.call(element, value);
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  });
};

const click = async (element: HTMLElement) => {
  await act(async () => {
    element.click();
  });
};

const text = () => container.textContent ?? '';

beforeEach(async () => {
  vi.clearAllMocks();
  patchReply = {
    status: 200,
    body: { ...ACCOUNT, name: 'Mohamed Awad', preferences: { language: 'en' } },
  };
  deleteReply = { status: 200, body: { message: 'Account deleted successfully' } };

  fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    if (method === 'GET') {return json({ body: { ...ACCOUNT, piBalance: accountBalance } });}
    if (method === 'PATCH') {return json(patchReply);}
    if (method === 'DELETE') {return json(deleteReply);}
    throw new Error(`unexpected ${method}`);
  });
  vi.stubGlobal('fetch', fetchMock);

  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<SettingsPage />);
  });
  await until(() => !!field('name'));
});

afterEach(async () => {
  accountBalance = 1.5;
  await act(async () => {
    root.unmount();
  });
  container.remove();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe('settings page: fields', () => {
  it('gives every field a label and a name', () => {
    expect(field<HTMLInputElement>('name')?.value).toBe('Mohamed');
    expect(labelOf('display-name')).toBe('Display name');

    expect(field<HTMLSelectElement>('language')?.value).toBe('en');
    expect(labelOf('language')).toContain('Interface language');

    expect(labelOf('delete-confirm')).toBe('Type DELETE to confirm');

  });

  it('offers only the languages the app is translated into', () => {
    const options = Array.from(field<HTMLSelectElement>('language')?.options ?? []).map(
      (option) => option.value
    );
    expect(options).toEqual(['en', 'ar']);
  });
});

describe('settings page: save path', () => {
  it('saves the display name and the chosen language in one PATCH', async () => {
    type(field<HTMLInputElement>('name')!, 'Mohamed Awad');
    type(field<HTMLSelectElement>('language')!, 'ar');

    await click(button('Save changes')!);
    await until(() => callsFor('PATCH').length === 1);

    expect(callsFor('PATCH')[0][0]).toBe('/api/user');
    expect(bodyOf('PATCH')).toEqual({ name: 'Mohamed Awad', language: 'ar' });

    await until(() => field<HTMLInputElement>('name')?.value === 'Mohamed Awad');
    expect(text()).toContain('Saved.');
  });

  it('moves to the chosen locale so the language change is visible', async () => {
    type(field<HTMLSelectElement>('language')!, 'ar');
    await click(button('Save changes')!);

    await until(() => m.push.mock.calls.length === 1);
    expect(m.push).toHaveBeenCalledWith('/ar/settings');
  });

  it('refuses a one-character name without sending anything', async () => {
    type(field<HTMLInputElement>('name')!, 'M');
    await click(button('Save changes')!);
    await until(() => text().includes('Enter a name of 2 to 100 characters.'));

    expect(callsFor('PATCH')).toHaveLength(0);
  });

  it('shows the reason the server refused the save', async () => {
    patchReply = { status: 400, body: { error: 'String must contain at least 2 character(s)' } };
    type(field<HTMLInputElement>('name')!, 'Mohamed Awad');

    await click(button('Save changes')!);
    await until(() => text().includes('String must contain at least 2 character(s)'));
  });
});

describe('settings page: delete account', () => {
  it('will not delete until DELETE is typed', async () => {
    type(field<HTMLInputElement>('confirm')!, 'delete');
    await click(button('Delete my account')!);
    await until(() => text().includes('Type DELETE exactly to confirm.'));

    expect(callsFor('DELETE')).toHaveLength(0);
  });

  it('deletes the account and signs out', async () => {
    type(field<HTMLInputElement>('confirm')!, 'DELETE');

    await click(button('Delete my account')!);
    await until(() => m.signOut.mock.calls.length === 1);

    expect(bodyOf('DELETE')).toEqual({ confirm: 'DELETE' });
    expect(m.signOut).toHaveBeenCalledWith({ callbackUrl: '/en' });
  });

  it('clears the stored header token as well as calling signOut', async () => {
    // The defect: this path called signOut() only, so a browser that carries
    // the session in the header token (cookie blocked) was signed out of
    // nothing and stayed signed in after deleting the account.
    setSessionToken('stored-token', { persist: true });
    type(field<HTMLInputElement>('confirm')!, 'DELETE');

    await click(button('Delete my account')!);
    await until(() => m.signOut.mock.calls.length === 1);

    expect(m.signOut).toHaveBeenCalledWith({ callbackUrl: '/en' });
    expect(window.localStorage.getItem('va.session-token')).toBeNull();
  });

  it('reports why an account with payment history cannot be deleted', async () => {
    deleteReply = {
      status: 409,
      body: {
        error:
          'This account has payment history and cannot be deleted automatically. Please contact support.',
      },
    };
    type(field<HTMLInputElement>('confirm')!, 'DELETE');

    await click(button('Delete my account')!);
    await until(() => text().includes('cannot be deleted automatically'));

    expect(m.signOut).not.toHaveBeenCalled();
  });
});

describe('settings page: what it does not pretend to do', () => {
  it('offers no notification controls, because nothing reads them', () => {
    expect(container.querySelectorAll('input[type="checkbox"]').length).toBe(0);
  });

  it('shows the linked Pi wallet read-only, with no control that could change it', () => {
    expect(text()).toContain('moh');
    expect(text()).toContain('pi-uid-1');
    expect(text()).toContain('Read-only');

    const controls = Array.from(container.querySelectorAll('input, select, textarea'));
    expect(controls.every((el) => !/wallet/i.test(el.getAttribute('name') ?? ''))).toBe(true);
  });
});

describe('settings page: the balance row (PAY-12)', () => {
  const BALANCE_LABEL = 'Balance recorded on your account';

  it('shows the balance when there is one', async () => {
    await until(() => text().includes(BALANCE_LABEL));
    expect(text()).toContain('1.5');
  });

  it('hides the row when the balance is zero, so nothing promises a credit', async () => {
    accountBalance = 0;
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await act(async () => {
      root.render(<SettingsPage />);
    });
    await until(() => !!field('name'));

    expect(text()).not.toContain(BALANCE_LABEL);
  });
});
