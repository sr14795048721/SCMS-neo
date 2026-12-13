FROM node:18-alpine
WORKDIR /app/frontend
# 前端在本地预构建（.next 直接 COPY），服务器上只装生产依赖，避免内存耗尽
# 构建前需在本地 frontend/ 完成 npm run build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm install --omit=dev --registry=https://registry.npmmirror.com
COPY frontend/next.config.mjs ./
COPY frontend/public ./public
COPY frontend/.next ./.next
EXPOSE 3001
# 直接用 node 启动，省去 npx 的额外进程开销
CMD ["node", "node_modules/next/dist/bin/next", "start", "--port", "3001", "--hostname", "0.0.0.0"]
