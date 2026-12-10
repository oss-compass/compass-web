export const CI_SCORING_VERSION = 'ci-experience-v2';
export const PREVIOUS_CI_SCORING_VERSION = 'ci-experience-v1';
export const LEGACY_SCORING_VERSION = 'legacy';

export const ciScoringVersionLabel = (version: string) => {
  switch (version) {
    case CI_SCORING_VERSION:
      return 'CI 综合体验评分 v2';
    case PREVIOUS_CI_SCORING_VERSION:
      return 'CI 综合体验评分 v1';
    case 'score-v0.9.0-20261123':
      return '历史 · 阶段业务分均值';
    case 'score-v0.7.2-20260825':
      return '历史 · 仓库四维均分';
    case LEGACY_SCORING_VERSION:
      return '历史 · 版本未标注';
    default:
      return version;
  }
};
