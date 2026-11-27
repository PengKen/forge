# Forge · AI 应用工坊

## 环境变量

仓库里提交的是 `.env.local.example`。它只有变量名和占位值，没有密钥，用来说明这份应用需要哪些配置。

本机真正使用的是 `.env.local`。`npm run dev`、`npm run start` 和 `npm run db:migrate` 都会读它。这个文件已经在 `.gitignore` 里，不要提交。`.gitignore` 忽略全部 `.env*`，并单独放行 `.env.local.example`。

`.env.local` 是可选的。不创建它也能启动，这时的默认行为如下：

- 端口为 `3080`。
- 生成功能使用内置的演示数据，不调用模型。
- 数据库连接 `mysql://root@127.0.0.1:3306/forge`。连不上时，首页和生成功能照常可用，登录、作品广场和我的应用会报错。
- 会话签名密钥每次启动随机生成，重启后要重新登录。
- 站点源按请求的 Host 推断。

需要接入真实模型、数据库或固定登录会话时再创建：

```bash
cp .env.local.example .env.local
```

然后填写模型密钥、数据库连接和 `BETTER_AUTH_SECRET`。签名密钥用下面的命令生成：

```bash
openssl rand -base64 32
```

`PORT` 是进程监听端口。启动脚本 `scripts/next.mjs` 会先加载 `.env.local`，再把 `PORT` 交给 Next.js，所以改端口只改这一处。直接执行 `next start` 不会读到 `.env.local` 里的 `PORT`。默认值是 `3080`，因为这台机器的 `3000` 已被其他服务占用。前面如果有 Nginx，反代端口要和 `PORT` 一致。

`BETTER_AUTH_URL` 填浏览器打开的站点源，带协议，不带 `/atoms`，也不带结尾斜杠。本地是 `http://127.0.0.1:3080`，线上是 `https://你的域名`。

## 启动

需要 Node.js 22。

```bash
npm ci
npm run dev
```

接了 MySQL 时，第一次启动前先执行 `npm run db:migrate` 建表。

生产构建在 glibc 较旧的机器上要用 webpack：

```bash
npm run build -- --webpack
npm run start
```

开发模式（`npm run dev`）没有路径前缀，浏览器打开 `http://localhost:3080`。生产构建挂在 `/atoms` 下，打开 `http://127.0.0.1:3080/atoms`。云服务器的部署步骤见 [DEPLOYMENT.md](DEPLOYMENT.md)。
