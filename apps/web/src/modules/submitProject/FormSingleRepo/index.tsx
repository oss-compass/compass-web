import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm, SubmitHandler } from 'react-hook-form';
import client from '@common/gqlClient';
import { useCreateRepoTaskMutation } from '@oss-compass/graphql';
import Dialog from '@mui/material/Dialog';
import { Transition } from '@common/components/Dialog';
import SelectLike from '@common/components/SelectLike';
import Input from '@common/components/Input';
import { Button } from '@oss-compass/ui';
import Message from '@modules/submitProject/Misc/Message';
import { useSubmitUser } from '@modules/auth';
import { fillHttps } from '@common/utils';
import SwitchToCommunity from './SwitchToCommunity';
import RepoSelect from '../RepoSelect';
import { getUrlReg } from '../Misc';

type RepoSelection = { url: string; provider: string; account: string };

const FormSingleRepo = () => {
  const { t } = useTranslation();
  const { submitUser: user } = useSubmitUser();
  const accountProvider = user?.provider;
  const account = user?.account;
  const provider = accountProvider || 'github';

  const [formType, setFormType] = useState<'select' | 'input'>('input');
  const [repoSelectVisible, setRepoSelectVisible] = useState(false);
  const [selection, setSelection] = useState<RepoSelection | null>(null);

  // A provider or account switch can leave the previous selection in state.
  const selectedUrl =
    selection &&
    selection.provider === accountProvider &&
    selection.account === account
      ? selection.url
      : '';

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<{ url: string }>();
  const inputVal = watch('url');
  const canSubmit = Boolean(formType === 'select' ? selectedUrl : inputVal);

  const { isLoading, isError, mutate, data } = useCreateRepoTaskMutation(
    client,
    {
      onSuccess() {
        reset();
        setSelection(null);
      },
    }
  );
  const statusFailed = data?.createRepoTask?.status === 'false';
  const createMessage = data?.createRepoTask?.message || '';
  const createPrUrl = data?.createRepoTask?.prUrl;
  const reportUrl = data?.createRepoTask?.reportUrl;

  const onSubmit: SubmitHandler<{ url?: string }> = (data) => {
    const url = fillHttps(formType === 'select' ? selectedUrl : data.url);
    if (!url) return;

    mutate({ origin: provider, repoUrls: [url] });
  };

  const providerName =
    provider === 'github'
      ? t('common:community.github')
      : provider === 'gitee'
      ? t('common:community.gitee')
      : provider === 'gitcode'
      ? t('common:community.gitcode')
      : t('common:community.github');

  return (
    <>
      <div className="flex w-full  md:flex-col md:px-6">
        <div className="flex-1">
          <h3 className="mb-6 text-[28px] font-medium">
            {t('submit_project:single_repository')}
          </h3>

          <div className="mb-4 flex w-[560px] items-center justify-between md:w-full">
            <label className=" block text-xl font-medium">
              {formType === 'select'
                ? t('submit_project:select_your_own_repository_on', {
                    providerName: providerName,
                  })
                : t('submit_project:type_the_address_of_any_repository')}
            </label>
            <div
              className="text-primary flex cursor-pointer items-center justify-end text-sm"
              onClick={() => {
                setFormType((pre) => {
                  if (pre === 'select') return 'input';
                  if (pre === 'input') return 'select';
                  return 'input';
                });

                //  reset form
                reset();
                setSelection(null);
              }}
            >
              {formType === 'select'
                ? t('submit_project:manually_enter_repository_url')
                : t('submit_project:choose_a_repository', {
                    providerName: providerName,
                  })}
            </div>
          </div>

          <div className="mb-10 w-[560px] md:w-full">
            {formType === 'select' ? (
              <SelectLike
                value={selectedUrl}
                onChange={() => setSelection(null)}
                className="w-full"
                placeholder={
                  t('submit_project:pick_your_own_repository_on', {
                    providerName: providerName,
                  }) as string
                }
                onClick={() => setRepoSelectVisible(true)}
              />
            ) : (
              <Input
                className="w-full"
                placeholder={
                  t('submit_project:type_address_of', {
                    providerName: providerName,
                  }) as string
                }
                error={Boolean(errors?.url?.message)}
                {...register('url', {
                  required: false,
                  pattern: {
                    value: getUrlReg(provider!),
                    message: t('submit_project:please_enter_a_valid', {
                      provider: provider,
                    }),
                  },
                })}
              />
            )}

            {errors?.url?.message && (
              <p className="p-1 text-red-500 ">
                {errors?.url.message} ( {t('submit_project:eg')}:
                <span className="mx-2 font-semibold">
                  {provider === 'gitcode'
                    ? 'atomgit.com/xxx/xxx 或 gitcode.com/xxx/xxx'
                    : `${provider}.com/xxx/xxx`}
                </span>
                )
              </p>
            )}
          </div>

          <Button
            type="button"
            loading={isLoading}
            disabled={!canSubmit}
            aria-disabled={!canSubmit}
            className="min-w-[130px] bg-black"
            onClick={() => {
              if (formType === 'input') {
                handleSubmit(onSubmit)();
              }
              if (formType === 'select') {
                onSubmit({});
              }
            }}
          >
            {t('submit_project:submit')}
          </Button>

          <Message
            show={Boolean(data)}
            isError={isError || statusFailed}
            message={createMessage}
            prUrl={createPrUrl}
            reportUrl={reportUrl}
          />
        </div>

        <SwitchToCommunity />
      </div>

      <Dialog
        TransitionComponent={Transition}
        open={repoSelectVisible}
        classes={{
          paper:
            'w-[640px] md:w-full md:!m-0 h-[600px] bg-white border-2 border-black drop-shadow-2xl',
        }}
        onClose={() => {
          setRepoSelectVisible(false);
        }}
      >
        <RepoSelect
          // Discard the previous account's owner and rows if the picker is open.
          key={JSON.stringify([accountProvider, account])}
          onConfirm={(url) => {
            setSelection(
              accountProvider && account && url
                ? { url, provider: accountProvider, account }
                : null
            );
            setRepoSelectVisible(false);
          }}
        />
      </Dialog>
    </>
  );
};

export default FormSingleRepo;
