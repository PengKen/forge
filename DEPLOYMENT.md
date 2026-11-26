# Forge 云服务器部署

本项目按原生 Node.js 方式部署，不使用 Docker。以下命令以 Ubuntu 22.04/24.04、Node.js 22、Nginx 和 systemd 为例。

## 1. 准备服务器

安装 Node.js 22、Nginx、Git，并在腾讯云 MySQL 安全组中放行云服务器公网 IP。创建运行用户和目录：

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin forge
sudo mkdir -p /opt/forge/current /etc/forge
sudo chown -R forge:forge /opt/forge
```

应用必须使用 MySQL 专用账号，不要长期使用 `root`。可由数据库管理员执行：

```sql
CREATE DATABASE IF NOT EXISTS forge CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'forge_app'@'%' IDENTIFIED BY '替换为强密码';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP
  ON forge.* TO 'forge_app'@'%';
FLUSH PRIVILEGES;
```

迁移完成后，可进一步拆分只具备 DML 权限的运行账号。

## 2. 配置环境变量

创建 `/etc/forge/forge.env`，权限设为仅 root 和运行用户可读：

变量清单和占位值见仓库里的 `.env.local.example`。服务器上写成 `/etc/forge/forge.env`，至少包含：

```env
PORT=3080
DATABASE_URL=mysql://forge_app:URL编码后的密码@gz-cdb-bp045gob.sql.tencentcdb.com:26193/forge
BETTER_AUTH_SECRET=使用 openssl rand -base64 32 生成
BETTER_AUTH_URL=https://forge.example.com
OPENAI_BASE_URL=https://你的模型服务/v1
OPENAI_API_KEY=你的模型密钥
OPENAI_MODEL=你的默认模型
OPENAI_MODELS=
```

`PORT` 是进程监听端口。systemd 从这份文件读取它，Nginx 的 `proxy_pass` 要指向同一个端口。

```bash
sudo chown root:forge /etc/forge/forge.env
sudo chmod 640 /etc/forge/forge.env
```

密码中如果包含 `@`、`:`、`/`、`#` 等字符，必须先进行 URL 编码。

## 3. 安装、迁移与构建

将项目代码上传到 `/opt/forge/current`，然后执行：

```bash
cd /opt/forge/current
npm ci

set -a
source /etc/forge/forge.env
set +a

npm run db:migrate
npm run build

cp -r public .next/standalone/
mkdir -p .next/standalone/.next
cp -r .next/static .next/standalone/.next/
sudo chown -R forge:forge /opt/forge/current
```

每次发布新版本时，先备份数据库，再执行 migration 和 build。

## 4. systemd 进程管理

当前机器的单元文件直接在 `/data/atoms-demo` 用 Node 22 启动，并读取项目里的 `.env.local`（含 `PORT`）。安装并设为开机自启：

```bash
sudo cp /data/atoms-demo/deploy/forge.service /etc/systemd/system/forge.service
sudo systemctl daemon-reload
sudo systemctl enable --now forge
sudo systemctl status forge
```

查看日志：

```bash
journalctl -u forge -f
```

Node.js 不在 `/usr/bin/node`。这台机器用的是 `/root/.nvm/versions/node/v22.18.0/bin/node`，已经写在 `ExecStart` 里。

### PM2 替代方案

不使用 systemd 时可以：

```bash
npm install -g pm2
set -a && source /etc/forge/forge.env && set +a
HOSTNAME=127.0.0.1 pm2 start .next/standalone/server.js --name forge
pm2 save
pm2 startup
```

## 5. Nginx 与 HTTPS

复制示例并替换域名：

```bash
sudo cp deploy/nginx-forge.conf /etc/nginx/sites-available/forge
sudo ln -s /etc/nginx/sites-available/forge /etc/nginx/sites-enabled/forge
sudo nginx -t
sudo systemctl reload nginx
```

使用 Certbot 配置 HTTPS：

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d forge.example.com
```

HTTPS 生效后，确保 `BETTER_AUTH_URL` 与浏览器访问地址完全一致，再重启：

```bash
sudo systemctl restart forge
```

## 6. 验证与备份

上线后依次验证注册、登录、发布、公开分享、下架和删除。定期备份：

```bash
mysqldump --single-transaction --set-gtid-purged=OFF \
  -h gz-cdb-bp045gob.sql.tencentcdb.com -P 26193 \
  -u forge_app -p forge | gzip > forge-$(date +%F).sql.gz
```

模型密钥、数据库密码和 `BETTER_AUTH_SECRET` 不得提交到 Git。
