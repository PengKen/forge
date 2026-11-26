# Forge · AI 应用工坊

## 环境变量

仓库里提交的是 `.env.local.example`。它只有变量名和占位值，没有密钥，用来说明这份应用需要哪些配置。

本机真正使用的是 `.env.local`。`npm run dev`、`npm run start` 和 `npm run db:migrate` 都会读它。这个文件已经在 `.gitignore` 里，不要提交。`.gitignore` 忽略全部 `.env*`，并单独放行 `.env.local.example`。

```bash
cp .env.local.example .env.local
```

然后填写模型密钥、数据库连接和 `BETTER_AUTH_SECRET`。签名密钥用下面的命令生成：

```bash
openssl rand -base64 32
```

`PORT` 是进程监听端口。启动脚本会先加载 `.env.local`，再把 `PORT` 交给 Next.js，所以改端口只改这一处。直接执行 `next start` 不会读到 `.env.local` 里的 `PORT`。示例值是 `3080`，因为这台机器的 `3000` 已被其他服务占用。前面如果有 Nginx，反代端口要和 `PORT` 一致。

`BETTER_AUTH_URL` 填浏览器打开的站点源，带协议，不带 `/atoms`，也不带结尾斜杠。本地是 `http://127.0.0.1:3080`，线上是 `https://你的域名`。

## 启动

需要 Node.js 22。

```bash
npm ci
npm run db:migrate
npm run dev
```

生产构建在 glibc 较旧的机器上要用 webpack：

```bash
npm run build -- --webpack
npm run start
```

浏览器打开 `http://127.0.0.1:3080/atoms`。云服务器的部署步骤见 [DEPLOYMENT.md](DEPLOYMENT.md)。
