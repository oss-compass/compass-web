import React from 'react';
import axios from 'axios';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import client from '@common/gqlClient';
import { userInfoStore } from '@modules/auth';
import { CreateRepoTaskDocument } from '@oss-compass/graphql';
import Auth from '../Misc/Auth';
import FormSingleRepo from '.';

jest.mock('@modules/auth', () => ({
  ...jest.requireActual('@modules/auth/UserInfoStore'),
  ...jest.requireActual('@modules/auth/useUserInfo'),
}));
jest.mock('axios', () => ({ get: jest.fn() }));
jest.mock('next/router', () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { provider: string }) =>
      key === 'submit_project:switch_to'
        ? `Switch to ${options?.provider}`
        : key,
  }),
}));

const request = jest.spyOn(client, 'request');
const pickerPlaceholder = 'submit_project:pick_your_own_repository_on';

const github = { provider: 'github', account: 'shared', nickname: 'shared' };
const gitee = { ...github, provider: 'gitee' };

async function pickRepository() {
  fireEvent.click(
    await screen.findByRole('button', { name: 'submit_project:pick_it' })
  );
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

async function expectSubmission(origin: string, url: string) {
  await screen.findByText('submit_project:submit_success');
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(
    expect.objectContaining({
      document: CreateRepoTaskDocument,
      variables: { origin, repoUrls: [url] },
    })
  );
}

beforeEach(() => {
  userInfoStore.submitProvider = 'github';
  userInfoStore.currentUser = {
    id: 1,
    name: 'Example User',
    roleLevel: 0,
    email: 'user@example.com',
    language: 'en',
    emailVerified: true,
    loginBinds: [github, gitee],
  };

  request.mockResolvedValue({ createRepoTask: null });
  jest.mocked(axios.get).mockImplementation(async (url: string) => {
    if (!url.endsWith('/repos')) return { data: [] };

    const provider = url.includes('gitee.com') ? 'gitee' : 'github';
    const account = url.split('/').slice(-2, -1)[0];
    return {
      data: [
        {
          id: 1,
          name: `${provider}-repo`,
          full_name: `${account}/${provider}-repo`,
          html_url: `https://${provider}.com/${account}/${provider}-repo.git`,
          updated_at: '2025-01-01T00:00:00Z',
        },
      ],
    };
  });
});

afterEach(() => {
  userInfoStore.currentUser = null;
  userInfoStore.submitProvider = null;
  jest.clearAllMocks();
});

function renderForm(staleTime = 0) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, cacheTime: Infinity, staleTime },
    },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <Auth />
      <FormSingleRepo />
    </QueryClientProvider>
  );
}

it('blocks a GitHub selection after switching to the Gitee account', async () => {
  // Keep the same-named GitHub account's results fresh across the switch.
  renderForm(Infinity);
  fireEvent.click(screen.getByText('submit_project:choose_a_repository'));
  fireEvent.click(screen.getByPlaceholderText(pickerPlaceholder));
  await pickRepository();

  const picker = screen.getByPlaceholderText(pickerPlaceholder);
  expect(picker).toHaveValue('https://github.com/shared/github-repo');
  fireEvent.click(screen.getByRole('button', { name: 'Switch to Gitee' }));
  await screen.findByRole('button', { name: 'Switch to GitHub' });

  const submit = screen.getByRole('button', { name: 'submit_project:submit' });
  fireEvent.click(submit);
  expect(picker).toHaveValue('');
  expect(submit).toHaveAttribute('aria-disabled', 'true');

  fireEvent.click(picker);
  await pickRepository();
  expect(request).not.toHaveBeenCalled();
  expect(picker).toHaveValue('https://gitee.com/shared/gitee-repo');
  expect(axios.get).toHaveBeenCalledWith(
    'https://gitee.com/api/v5/users/shared/orgs',
    expect.anything()
  );
  expect(submit).toHaveAttribute('aria-disabled', 'false');
  fireEvent.click(submit);
  await expectSubmission('gitee', 'https://gitee.com/shared/gitee-repo');
});

it('replaces an open picker and invalidates the selection when the account changes', async () => {
  renderForm();
  fireEvent.click(screen.getByText('submit_project:choose_a_repository'));
  const picker = screen.getByPlaceholderText(pickerPlaceholder);
  fireEvent.click(picker);
  await pickRepository();
  fireEvent.click(picker);
  await screen.findByText('shared/github-repo');

  await act(async () => {
    userInfoStore.currentUser!.loginBinds = [
      { ...github, account: 'another', nickname: 'another' },
    ];
  });
  await screen.findByText('another/github-repo');
  expect(screen.queryByText('shared/github-repo')).toBeNull();
  expect(picker).toHaveValue('');
  await pickRepository();

  fireEvent.click(
    screen.getByRole('button', { name: 'submit_project:submit' })
  );
  await expectSubmission('github', 'https://github.com/another/github-repo');
});

it('validates and normalizes a manually entered URL for the active provider', async () => {
  renderForm();
  fireEvent.click(screen.getByRole('button', { name: 'Switch to Gitee' }));
  await screen.findByRole('button', { name: 'Switch to GitHub' });

  const input = screen.getByPlaceholderText('submit_project:type_address_of');
  const submit = screen.getByRole('button', { name: 'submit_project:submit' });
  fireEvent.change(input, {
    target: { value: 'github.com/shared/github-repo' },
  });
  fireEvent.click(submit);
  await screen.findByText(/submit_project:please_enter_a_valid/);
  expect(request).not.toHaveBeenCalled();

  fireEvent.change(input, { target: { value: 'gitee.com/shared/gitee-repo' } });
  fireEvent.click(submit);
  await expectSubmission('gitee', 'https://gitee.com/shared/gitee-repo');
});
