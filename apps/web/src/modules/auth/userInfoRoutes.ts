// 独立体验页使用自身的 REST 登录，不依赖 Compass GraphQL 账号。
// 旧 /intelligent-analysis/user-journey 仍由 AuthRequire 校验。
export { isStandaloneExperiencePath } from '@common/utils/communityExperienceRoutes';
