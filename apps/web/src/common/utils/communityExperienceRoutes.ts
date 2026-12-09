export const isStandaloneExperiencePath = (path: string): boolean => {
  const pathname = path.split(/[?#]/, 1)[0].replace(/^\/(en|zh)(?=\/)/, '');
  return /^\/intelligent-analysis\/(?:[^/]+\/)?(?:community-experience|experience)(?:\/|$)/.test(
    pathname
  );
};

export const isCommunityExperiencePath = (path: string): boolean =>
  isStandaloneExperiencePath(path) ||
  /^\/(?:en\/|zh\/)?intelligent-analysis\/user-journey\/?(?:[?#]|$)/.test(path);
