/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  basePath: '/scms',
  assetPrefix: '/scms',
  onDemandEntries: {
    maxInactiveAge: 15 * 60 * 1000,
    pagesBufferLength: 8
  },
  // 云课与物资的路径都以斜杠结尾（Django 的 /manage/、Vite 的 /scms/material/）。
  // Next 默认会把尾斜杠 308 掉，经反向代理后会与上游的跳转互相打架，这里关掉。
  skipTrailingSlashRedirect: true,
  // 本地联调：浏览器里部分请求使用裸 "/api/..." 绝对路径，
  // 生产由 Nginx 重写到 "/scms/api/..."，开发环境用下面的 rewrite 补齐。
  async rewrites() {
    if (process.env.SCMS_DEV_API_PROXY !== '1') {
      return [];
    }
    // Rewrites outside basePath must use an absolute destination (Next.js 14).
    const devOrigin = process.env.SCMS_DEV_API_ORIGIN || 'http://127.0.0.1:3000';
    const courseOrigin = process.env.SCMS_DEV_COURSE_ORIGIN || 'http://127.0.0.1:8000';
    // Rewrite sources are auto-prefixed with basePath, so "/api/:path*"
    // matches "/scms/api/:path*" and must not repeat the prefix here.
    // 云课 /scms/course 与物资 /scms/material 由 middleware.ts 转发：
    // rewrite 会丢掉尾斜杠，而 Django 与 Vite 的路由都依赖尾斜杠。
    return [
      {
        source: '/api/:path*',
        destination: `${devOrigin}/scms/api/:path*`,
        basePath: false
      },
      // 云课静态/媒体资源在 dev 下由 Django 直出（生产由 nginx alias 提供）
      {
        source: '/static/:path*',
        destination: `${courseOrigin}/static/:path*`,
        basePath: false
      },
      {
        source: '/media/:path*',
        destination: `${courseOrigin}/media/:path*`,
        basePath: false
      }
    ];
  }
};

export default nextConfig;
