import { TrackingEvent, ModuleActionConfig } from './types';
import { getDeviceInfo } from './utils';
import { isCommunityExperiencePath } from '@common/utils/communityExperienceRoutes';

/**
 * 埋点管理器 - 负责统一管理所有埋点事件的收集和上报
 */
const FLUSH_INTERVAL = 30000;
class TrackingManager {
  private static instance: TrackingManager;
  private userId?: number | null;
  private sessionStartTime: number;
  private currentPagePath: string = '';
  private currentModule: string = '';
  private moduleStartTime: number = 0;
  private reportQueue: TrackingEvent[] = [];
  private isReporting: boolean = false;
  private reportTimer?: NodeJS.Timeout;
  private removeEventListeners?: () => void;
  private lastModuleStayReportTime: number = 0;

  private constructor() {
    this.sessionStartTime = Date.now();
  }

  public static getInstance(): TrackingManager {
    if (!TrackingManager.instance) {
      TrackingManager.instance = new TrackingManager();
    }
    return TrackingManager.instance;
  }

  /**
   * 检查是否为开发环境
   */
  private isDevelopment(): boolean {
    // 检查环境变量
    if (
      typeof process !== 'undefined' &&
      process.env.NODE_ENV === 'development'
    ) {
      return true;
    }

    // 检查是否为本地开发域名
    if (typeof window !== 'undefined') {
      const hostname = window.location.hostname;
      const isDev =
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname.includes('localhost') ||
        hostname.includes('127.0.0.1') ||
        hostname.includes('.local') ||
        window.location.port !== '';

      if (isDev) {
        console.log(
          '[TrackingManager] 检测到开发环境，埋点数据不会上传到服务器'
        );
        return true;
      }
    }

    return false;
  }

  /**
   * 初始化埋点管理器
   */
  public init() {
    if (!this.removeEventListeners) this.initEventListeners();
  }

  /**
   * 设置用户 ID
   */
  public setUserId(userId: number | null) {
    this.userId = userId;
  }

  /**
   * 初始化事件监听器
   */
  private initEventListeners() {
    if (typeof window === 'undefined' || this.isCommunityExperience()) return;

    // 页面卸载标志，防止重复上报
    let isUnloading = false;

    // 页面卸载时上报模块停留时长
    const handleBeforeUnload = () => {
      if (isUnloading) return;
      isUnloading = true;
      // 页面卸载时只上报模块停留时长
      this.reportModuleStay(this.currentPagePath);
      this.flushReports();
    };

    // 页面可见性变化时的处理
    const handleVisibilityChange = () => {
      if (document.hidden) {
        // 页面隐藏时上报模块停留时长（但不是卸载）
        if (!isUnloading) {
          this.reportModuleStay(this.currentPagePath);
        }
      } else {
        // 页面重新可见时重新开始模块计时
        isUnloading = false;
        this.moduleStartTime = Date.now();
        // 重置防重复上报时间戳
        this.lastModuleStayReportTime = 0;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    this.removeEventListeners = () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };

    // 定期上报数据（每 30 秒）
    this.reportTimer = setInterval(() => {
      console.log('report');
      this.flushReports();
    }, FLUSH_INTERVAL);
  }

  /**
   * 路由变化时调用
   */
  public onRouteChange(newPath: string) {
    const oldPath = this.currentPagePath;
    const oldModule = this.currentModule;
    const newModule = this.extractModuleFromPath(newPath);

    // 如果路径没有变化，直接返回
    if (oldPath === newPath) {
      return;
    }

    // 如果有旧路径且有模块，上报模块停留时长
    if (oldPath && this.currentModule && this.moduleStartTime > 0) {
      this.reportModuleStay(oldPath);
      // 路由切换后重置防重复上报时间戳，避免后续事件重复上报
      this.lastModuleStayReportTime = Date.now();
    }

    // 更新当前路径和模块
    this.currentPagePath = newPath;
    this.currentModule = newModule;

    // 重新开始模块计时
    this.moduleStartTime = Date.now();

    // 上报模块访问（所有路由切换都要上报）
    if (newModule) {
      const type = this.extractTypeFromPath(newPath);
      this.reportModuleClick(newModule, type);
    } else {
      // 非模块页面（如主页）也要上报
      const type = this.extractTypeFromPath(newPath);
      this.reportModuleClick('home', type);
    }
  }

  /**
   * 从路径中提取模块名
   */
  private extractModuleFromPath(path: string): string {
    const pathSegments = path.split('/').filter(Boolean);
    if (pathSegments.length === 0) return 'home';

    const firstSegment = pathSegments[0];
    const moduleMap: Record<string, string> = {
      '': 'home',
      analyze: 'analyze',
      developer: 'developer',
      'os-selection': 'os-selection',
      'os-situation': 'os-situation',
      dataHub: 'dataHub',
      lab: 'lab',
    };

    return moduleMap[firstSegment] || firstSegment;
  }

  /**
   * 上报模块停留时长
   */
  private reportModuleStay(path?: string) {
    if (!this.currentModule || this.moduleStartTime === 0) return;

    const now = Date.now();
    // 防重复上报：如果距离上次上报时间小于 500ms，则跳过
    if (now - this.lastModuleStayReportTime < 500) {
      // console.log(
      //   'reportModuleStay: 跳过重复上报，距离上次上报时间:',
      //   now - this.lastModuleStayReportTime,
      //   'ms'
      // );
      return;
    }

    const targetPath = path || this.currentPagePath;
    const type = this.extractTypeFromPath(targetPath);
    const stayDuration = now - this.moduleStartTime;

    // 只有停留时长大于0才上报
    if (stayDuration > 0) {
      const event = this.createEvent(
        'module_stay',
        {
          module: this.currentModule,
          type: type,
          stay_duration: stayDuration,
          enter_time: this.moduleStartTime,
          leave_time: now,
        },
        this.currentModule
      );
      this.addToQueue(event);
      this.lastModuleStayReportTime = now;
    }
  }

  /**
   * 从路径中提取 type 参数（子路由和 hash）
   */
  private extractTypeFromPath(path: string): string[] {
    const type: string[] = [];

    try {
      // 如果是完整 URL，直接解析
      let url: URL;
      if (path.startsWith('http://') || path.startsWith('https://')) {
        url = new URL(path);
      } else {
        // 如果是相对路径，使用当前域名或默认 base URL
        const baseUrl =
          typeof window !== 'undefined'
            ? window.location.origin
            : 'https://compass.gitee.com/';
        url = new URL(path, baseUrl);
      }

      const pathSegments = url.pathname.split('/').filter(Boolean);

      // 获取最后一个路径段作为 type
      if (pathSegments.length > 1) {
        type.push(pathSegments[pathSegments.length - 1]);
      }

      // 如果有 hash，也加入 type 数组
      if (url.hash) {
        type.push(url.hash.substring(1)); // 去掉#号
      }
    } catch (error) {
      // 如果 URL 解析失败，降级到简单的字符串处理
      console.warn('Failed to parse URL, using fallback method:', error);
      const segments = path.split('/').filter(Boolean);
      if (segments.length > 1) {
        type.push(segments[segments.length - 1]);
      }

      // 处理 hash
      const hashIndex = path.indexOf('#');
      if (hashIndex !== -1) {
        type.push(path.substring(hashIndex + 1));
      }
    }

    return type;
  }

  /**
   * 上报模块访问
   */
  private reportModuleClick(module: string, type: string[]) {
    const event = this.createEvent(
      'module_visit',
      {
        module: module,
        type: type,
      },
      module,
      true // 需要添加 referrer 字段
    );
    this.addToQueue(event);
  }

  /**
   * 上报模块核心功能点击事件
   */
  public reportModuleAction(module: string, type: string, content?: any) {
    if (this.isCommunityExperience()) return;
    const event = this.createEvent(
      'module_click',
      {
        module,
        type,
        content,
      },
      module
    );
    this.addToQueue(event);
  }

  /**
   * 创建事件对象
   */
  private createEvent(
    eventType: string,
    data: Record<string, any>,
    moduleId?: string,
    includeReferrer?: boolean
  ): TrackingEvent {
    const deviceInfo = getDeviceInfo();
    const event: TrackingEvent = {
      event_type: eventType,
      timestamp: Date.now(),
      user_id: this.userId,
      page_path: this.currentPagePath,
      module_id: moduleId,
      device_user_agent: deviceInfo.userAgent,
      device_language: deviceInfo.language,
      device_timezone: deviceInfo.timezone,
      data,
    };

    // 只有 reportModuleClick 需要添加 referrer 字段
    if (includeReferrer && typeof document !== 'undefined') {
      event.referrer = document.referrer || '';
    }

    return event;
  }

  /**
   * 添加事件到队列
   */
  private addToQueue(event: TrackingEvent) {
    this.reportQueue.push(event);
    // 如果队列过长，立即上报
    if (this.reportQueue.length >= 10) {
      this.flushReports();
    }
  }

  /**
   * 批量上报事件
   */
  private async flushReports() {
    if (
      this.reportQueue.length === 0 ||
      this.isReporting ||
      this.isCommunityExperience()
    )
      return;

    // 开发环境下不上传埋点数据
    if (this.isDevelopment()) {
      console.log(this.reportQueue);
      console.log(
        '[TrackingManager] 开发环境 - 跳过埋点数据上传：',
        this.reportQueue.length,
        '个事件'
      );
      // 清空队列但不上传
      this.reportQueue = [];
      return;
    }

    this.isReporting = true;
    const eventsToReport = [...this.reportQueue];
    this.reportQueue = [];

    try {
      await this.sendEvents(eventsToReport);
    } catch (error) {
      console.error('Failed to report tracking events:', error);
      // 失败的事件重新加入队列
      this.reportQueue.unshift(...eventsToReport);
    } finally {
      this.isReporting = false;
    }
  }

  /**
   * 发送事件到服务器
   */
  private async sendEvents(data: TrackingEvent[]) {
    // 双重保险：再次检查开发环境
    if (this.isDevelopment()) {
      console.log('[TrackingManager] 开发环境 - 阻止埋点数据发送');
      return;
    }

    const payload = { events: data };

    // 优先使用 sendBeacon API，确保页面卸载时数据能够发送
    if (navigator.sendBeacon) {
      const jsonData = JSON.stringify(payload);
      const blob = new Blob([jsonData], { type: 'application/json' });
      const success = navigator.sendBeacon('/api/v2/trackEvent/save', blob);

      if (!success) {
        throw new Error('sendBeacon failed');
      }
    } else {
      // 降级到 fetch API
      const response = await fetch('/api/v2/trackEvent/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
    }
  }

  /**
   * 埋点事件上报函数
   */
  public trackEvent(config: ModuleActionConfig): void {
    if (typeof window === 'undefined' || this.isCommunityExperience()) {
      return;
    }

    const deviceInfo = getDeviceInfo();
    const event: TrackingEvent = {
      event_type: 'module_click',
      timestamp: Date.now(),
      user_id: this.userId,
      page_path: this.currentPagePath || window.location.pathname,
      module_id: config.module,
      device_user_agent: deviceInfo.userAgent,
      device_language: deviceInfo.language,
      device_timezone: deviceInfo.timezone,
      data: config,
    };

    this.addToQueue(event);
  }

  /**
   * 销毁管理器
   */
  public destroy() {
    // Finish the previous site visit without sending requests on the experience page.
    if (this.isCommunityExperience()) this.reportModuleStay();
    this.removeEventListeners?.();
    this.removeEventListeners = undefined;
    if (this.reportTimer) {
      clearInterval(this.reportTimer);
      this.reportTimer = undefined;
    }
    this.currentPagePath = '';
    this.currentModule = '';
    this.moduleStartTime = 0;
    this.lastModuleStayReportTime = 0;
    this.flushReports();
  }

  private isCommunityExperience(): boolean {
    return (
      typeof window !== 'undefined' &&
      isCommunityExperiencePath(window.location.pathname)
    );
  }
}

export default TrackingManager;
