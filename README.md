# YangCi的通讯便利店

> 把想说的话，交给风、马蹄和信鸽。

一个可爱的像素风一对一通讯应用：注册后自动获得 8 位 UID，按 UID 加好友；成为好友后，可以选择 **步行、信鸽、骑马、摩托车、汽车、高铁、飞机、互联网** 八种方式寄信。消息什么时候到、会不会丢，由**通讯方式 + 两座城市的真实直线距离**决定；发出后，发送方和接收方都会在聊天页看到同一张在途卡片和倒计时。

前端是 React + Vite + TypeScript，可托管在 GitHub Pages；后端由 Supabase 提供认证、Postgres 数据、Realtime 与头像 Storage。另有一个纯浏览器的本地演示后端，方便不配置云端就完整体验。

## 在线体验

**<https://yangci0126.github.io/yangci-comm-store/>**

已部署到 GitHub Pages，生产后端位于独立的 Supabase 项目 `yangci-comm-store`。这里不是本地演示版：请使用自己的邮箱注册，并查收 Supabase 发出的验证邮件。

## 预览

以下截图来自本地演示模式（`pnpm dev:demo` 构建）。截图中的“本地演示”标记只属于演示后端，线上构建不会出现。

### 登录页

![登录页](docs/screenshots/login-desktop.png)

### 大厅与在途信件

| 便利店大厅 | 一封坐汽车的信正在路上 |
| --- | --- |
| ![大厅](docs/screenshots/home.png) | ![在途消息卡片](docs/screenshots/chat-transit.png) |

### 丢信与重新寄送

| 寄信人看到的“丢失” | 收信人看到的密封信封 |
| --- | --- |
| ![丢失卡片](docs/screenshots/chat-lost.png) | ![收信人的密封信封](docs/screenshots/chat-sealed.png) |

### 手机上的小店

<img src="docs/screenshots/mobile-chat.png" width="320" alt="手机聊天页" />

## 功能

- 邮箱 + 密码注册和登录、邮箱验证、忘记密码重置、退出登录。
- 注册时由数据库触发器立即分配 **8 位纯数字 UID**（不以 0 开头、不连号、不可修改）。
- 个人资料：8 个内置像素头像或自定义上传头像、昵称、性别、当前城市。
- 按 UID **精确查找**用户，发送好友申请，对方同意后成为好友；也支持撤回申请、婉拒、解除好友。
- **只有好友能互发消息**，权限校验在数据库端完成，不只是隐藏按钮。
- 每条消息单独选择通讯方式；发出前先预览距离、预计耗时、丢失概率。
- 以城市中心坐标计算球面直线距离，**发出时锁定**距离、方式和送达时刻；后续换城市不会影响在途消息。
- 发送后双方聊天页出现方式图标、距离、预计耗时、丢失率、**实时倒计时和进度条**。
- 接收方在送达前只能看到密封卡片；倒计时结束后正文才解锁。
- 丢失由服务端在发送时预先抽签，丢失时刻在途中随机；丢失后双方都能看到，接收方永远拿不到正文；发送方可以点“放回输入框，重新寄送”，这会创建一条全新消息，重新抽签、重新计时。
- 双方都关掉网页也不影响结算：状态只依赖服务端时间戳，下次打开呈现正确结果。
- 响应式像素风界面，手机 390px 宽度可用；`prefers-reduced-motion` 下减少动画。

第一版只做一对一文字消息（可输入 Emoji）；不做群聊、图片/语音/视频、撤回、已读回执、浏览器推送。

## 投递规则

公式：

```text
预计耗时（秒） = max(该方式最短秒数, ceil(距离 km ÷ 速度 km/h × 3600))
送达时刻       = 服务端发出时刻 + 预计耗时
```

| 通讯方式 | 速度 | 100 km 耗时 | 丢失概率 |
| --- | ---: | ---: | ---: |
| 步行 | 5 km/h | 20 小时 | 1 / 1000 |
| 信鸽 | 70 km/h | 约 1 小时 26 分 | 1 / 100 |
| 骑马 | 20 km/h | 5 小时 | 1 / 1000 |
| 摩托车 | 80 km/h | 1 小时 15 分 | 1 / 50,000,000 |
| 汽车 | 120 km/h | 50 分钟 | 1 / 50,000,000 |
| 高铁 | 300 km/h | 20 分钟 | 1 / 50,000,000 |
| 飞机 | 800 km/h | 7 分 30 秒 | 1 / 50,000,000 |
| 互联网 | 光速传播 | 最低显示 3 秒 | 1 / 100,000,000 |

补充约定：

- 第 9 条需求里的“骑车”按第 6 条通讯方式列表理解成“汽车”，没有新增自行车方式。
- **同城**只定位到市时距离为 0，所以同城按 **10 km** 占位距离估算；跨城用两座城市中心的球面直线距离（不是驾车导航里程、不是铁路/航线里程）。
- “互联网”按光速传播计算，但为了能在界面上看到倒计时，**最低显示 3 秒**；这是 `delivery_methods.min_seconds` 里的可调常量。
- 丢失时刻：先按该方式概率决定是否丢失；若丢失，再在 `[0, 预计耗时)` 内按秒均匀取一个时刻，所以可能刚发出（第 0 秒）就丢失，也可能在途中或快到终点时丢失。
- 随机结果在服务端产生并保存在私有表 `private.message_secrets` 中，不会提前下发给浏览器；客户端只通过 `get_message_states()` 看到“此刻已经发生”的状态。
- 接收方收到的是在途信封通知而不是正文。只有 `delivered` 后才返回 `body`；`lost` 时接收方 `body` 永远为 `null`。

这些数字在 `src/lib/delivery.ts` 和 SQL 迁移的 `delivery_methods` 表中各有一份；`tests/delivery.test.ts` 和 `tests/sql.test.ts` 共同守住它们。

## 技术结构

```text
GitHub Pages（静态 SPA）
   │  supabase-js（anon key，仅前端安全密钥）
   ▼
Supabase
   ├─ Auth：邮箱/密码、验证邮件、密码重置（PKCE）
   ├─ PostgreSQL：profiles / friend_requests / friendships / messages / 私有投递秘密
   │     └─ 所有写操作与读取都走 SECURITY DEFINER RPC，RLS 兜底
   ├─ Realtime：public.messages 的 INSERT 事件（只含信封元数据）
   └─ Storage：公开的 avatars 桶，用户只能写自己 UID 目录下的对象
```

关键点：

- **消息信封** `public.messages`：方式、距离、耗时、发出时间、预计送达时间等，不含正文。参与者可以 `select` 自己的行，Realtime 用它推送在途信封。
- **秘密** `private.message_secrets`：正文、预抽签的 `loss_after_seconds`。前端角色对 `private` schema 无任何权限，只由服务端函数访问。
- **状态推导**：`transit → delivered | lost`，全部由 `created_at / deliver_at / loss_after_seconds` 和服务器时间 `clock_timestamp()` 计算，不依赖客户端定时器或后台任务。
- **实时倒计时**：聊天页同时使用三样东西：服务端校时（`get_server_time`）、每 0.8 秒对在途消息的状态轮询（`get_message_states`）、Supabase Realtime / 本地演示 storage 事件触发的新信封刷新。倒计时显示用校准后的服务器偏移，不信任本机时钟。
- **幂等发送**：每次发送带一个 `client_token`，`(sender_id, client_token)` 唯一；网络抖动重试不会重复投递。
- **UID 限频**：`find_user_by_uid` 每个用户每分钟最多 30 次精确查询，超出返回 `RATE_LIMITED`。
- **定位隐私**：浏览器只把经纬度用于在本地 384 座城市的列表里找最近城市；不会把精确坐标发送给服务器。服务器只保存城市名称、城市代码、城市中心坐标，且城市坐标表不对客户端开放。

## 本地运行

需要 Node.js ≥ 22.12 与 pnpm 11（仓库 `packageManager` 固定为 `pnpm@11.28.5`）。

### 方式一：零配置本地演示

```bash
pnpm install
pnpm dev:demo
```

打开终端给出的地址（默认 <http://127.0.0.1:5173>）。演示后端完全在浏览器里：

- 账号、好友、消息存在 `localStorage`，当前登录会话在 `sessionStorage`；
- 同一浏览器打开的多个标签页共享数据、可分别登录两个账号，实时看到对方寄来的信；
- “我的资料 → 本地演示工具”可以设置“下一封信必定丢失”，用来演示丢信和重新寄送；
- 密码只做本地演示用的哈希，**不能用于真实数据**；不要把演示构建部署给真实用户。

还可以运行：

```bash
pnpm build:demo
pnpm test:e2e     # 需要本机安装 Chrome；会自动复用 4173 端口上的服务或自行启动
```

### 方式二：连接 Supabase 开发

1. 在 [Supabase](https://supabase.com/) 新建项目。
2. 在项目的 **SQL Editor** 中按文件名顺序依次粘贴并运行：
   - `supabase/migrations/20261225000100_schema.sql`
   - `supabase/migrations/20261225000200_storage.sql`
   - `supabase/migrations/20261225000300_realtime.sql`

   或者用 Supabase CLI：`supabase link --project-ref <ref>` 然后 `supabase db push`（迁移目录已按顺序命名）。
3. 打开 **Authentication → Providers → Email**，启用 Email；打开 **Confirm email**（这样注册才会发验证邮件）。密码最短长度建议设为 8 位或以上。
4. 在 **Authentication → URL Configuration**：
   - **Site URL**：`https://<你的GitHub用户名>.github.io/<仓库名>/`
   - **Redirect URLs** 加入：`http://127.0.0.1:5173/`、`http://localhost:5173/`，以及上面的 Pages 地址。
5. 复制 `.env.example` 为 `.env.local`，填入 **Project URL** 与 **anon public key**：

   ```dotenv
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

   **绝不要**把 `service_role` key 或数据库密码放进 `VITE_` 变量。前端只需要 anon key；真正的权限由 RPC + RLS 控制。
6. `pnpm dev`，打开 <http://127.0.0.1:5173>。
7. 在 Supabase 的 **Storage** 里应能看到公开的 `avatars` 桶；在 **Database → Publications** 的 `supabase_realtime` 里应看到 `messages` 表。不要关闭这两项。

邮箱确认与密码重置链接走 PKCE 流程：请尽量在**发起请求的同一台浏览器**里打开邮件里的链接；如果换了浏览器，按提示重新登录即可。

> 验证链接的跳转地址默认是应用的站点根路径。应用使用 HashRouter（`#/...`），因此静态托管不需要 404 重写规则，邮件回调也不会被路由吃掉。

## 部署到 GitHub Pages

仓库已经包含 `.github/workflows/deploy.yml`。流程是：推送到 `main` → 检查 Secrets → 安装依赖 → 类型检查 + 单测 → `pnpm build` → 上传 `dist/` → 发布 GitHub Pages。

1. 在 GitHub 上新建仓库（建议命名 `yangci-comm-store`），把本目录推到 `main`。
2. **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
3. **Settings → Secrets and variables → Actions → New repository secret** 添加两个 secret：
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. 推送到 `main`，或手动触发 **Deploy GitHub Pages** workflow。成功后页面在：
   `https://<你的GitHub用户名>.github.io/<仓库名>/`
5. 把该地址补进 Supabase 的 Site URL / Redirect URLs；如果仓库名不同，修改 URL 即可。前端用相对资源路径 + HashRouter，不依赖固定仓库名。

说明：

- 没有配置这两个 Actions secret 时，部署 workflow 会在校验步骤直接报错，不会把一个显示“未配置”的空壳页面发到线上。本地演示构建（`build:demo`）永远只用于本地。
- 面向中国大陆用户时，GitHub Pages 与 Supabase 的可达性需要先实测；如果需要更稳定的访问，可保持代码在 GitHub，前端改由其他静态托管，必要时更换后端或配置自定义域名。
- 邮箱送达率取决于 Supabase 项目的 SMTP / 邮件服务配置；正式上线建议配置自有 SMTP。

## 测试

```bash
pnpm typecheck        # TypeScript
pnpm test             # 24 个单元 / SQL 测试，使用嵌入式 Postgres（PGlite）真实执行迁移和 RPC
pnpm build:demo       # 构建本地演示版
pnpm test:e2e         # 3 个 Playwright 端到端场景（需要 Chrome）
```

测试覆盖：

- `tests/delivery.test.ts`：八种方式的速度/概率、100 km 汽车 = 50 分钟、向上取整、同城 10 km、互联网 3 秒下限、状态推导、格式化、倒计时。
- `tests/sql.test.ts`、`tests/sql-smoke.test.ts`：在真实 PostgreSQL 语义下执行整个迁移，验证 UID 生成、资料校验与隐私、好友申请/自动接受/婉拒/撤回、发消息前必须是好友、同城与跨城距离、耗时与送达时间、幂等发送、预抽签丢失只对发送方保留正文、接收方无正文、RLS 与表权限。
- `tests/sprites.test.ts`：像素头像 12×12、方式图标 16×16、每个非透明像素都有颜色。
- `e2e/store.spec.ts`：两个标签页两个账号完整走完注册 → 引导 → UID 查找 → 申请 → 同意 → 汽车慢递在途/密封 → 互联网回信送达 → 强制丢失 → 重新寄送 → 退出登录 → 解除好友；另有 390px 手机布局无横向溢出、忘记密码重置流程。

> Playwright 配置使用本机 Chrome（`channel: 'chrome'`）。`pnpm test:e2e` 前需先有 `pnpm build:demo` 生成的 `dist/`；`playwright.config.ts` 会在 4173 端口启动 `scripts/serve-dist.mjs`，若该端口已有服务会复用。

GitHub Actions 的 **Check** workflow 只跑 `typecheck`、`test` 与 `build:demo`，不需要 Supabase Secrets，也不会调用真实项目。

## 目录结构

```text
.
├─ src/
│  ├─ backend/         supabase.ts（生产）/ demo.ts（本地演示）/ index.ts
│  ├─ components/      像素精灵、头像、店铺场景、表单、弹窗、消息卡片等
│  ├─ data/            china-cities.json（构建生成，384 座城市中心点）
│  ├─ hooks/           useFriendOverview 等
│  ├─ lib/             delivery.ts（速度/概率/距离/时间）、cities.ts、image.ts、errors.ts
│  ├─ pages/           AuthPage、Onboarding、Home、AddFriend、Chat、Profile、PasswordPages
│  ├─ sprites/         手绘像素头像和八种通讯方式图标网格
│  ├─ state/           AuthProvider、ToastProvider
│  └─ styles/          tokens / auth / shell / chat 四份 CSS
├─ supabase/migrations/
│  ├─ ..._schema.sql   表、触发器、RPC、RLS、授权
│  ├─ ..._storage.sql  avatars 桶与 Storage 策略
│  └─ ..._realtime.sql 把 messages 加入 Realtime publication
├─ tests/              Vitest 单元与 SQL 测试
├─ e2e/                Playwright 端到端测试
├─ docs/screenshots/   截图
├─ scripts/            build-cities、serve-dist、capture-showcase
└─ .github/workflows/  deploy.yml、ci.yml
```

## 隐私与安全

- 只保存到市级：`city_code`、`city_name`、城市中心 `lat/lng` 放在私有表。
- 其他用户只能看到昵称、UID、性别、头像；`find_user_by_uid` 不返回邮箱、城市或坐标。
- 头像上传在客户端被中心裁切成 256×256 WebP；Storage 策略限制只能写 `avatars/<auth.uid()>/...`。
- `public.profiles`、`public.friendships`、`public.friend_requests` 不对客户端角色授予直接读写；读资料与所有业务动作走 RPC。
- 客户端角色可以读取自己参与的 `public.messages` 行（信封），但不能直接插入/更新/删除；正文和丢失计划不在该表中。
- 登录、邮箱确认、密码重置由 Supabase Auth 负责；前端从不持有 `service_role` key。
- 本地演示模式的密码哈希只是为避免明文落在浏览器存储里，不构成生产级安全措施。
- 线上已用临时测试账号完成登录、引导、UID 加好友、Realtime 密封信封、互联网信 3 秒送达与刷新后持久化的双账号冒烟；测试账号已清理。实际邮箱确认与密码重置链接仍取决于 Supabase 项目的邮件服务，正式使用建议配置自有 SMTP。

## 已知边界

- 仅一对一文字消息；Emoji 依赖系统字体渲染，像素化程度可能略不同。
- 城市列表覆盖中国大陆地级市/直辖市/自治州等、港澳及台湾主要城市共 384 个；如果定位点不在附近、或用户想用列表外的城市，需要后续扩充数据集。
- 跨城距离是城市中心间的直线距离，同城为 10 km 占位；都不是导航距离。
- 消息送达后没有浏览器 Push，需要用户再次打开页面查看；在途状态在重新打开时会正确结算。
- 生产 Supabase 项目、SMTP、自定义域名与 GitHub 仓库需要部署者账号授权；仓库本身不包含也不需要任何私有密钥。
- 仓库里的自动化测试不依赖线上项目，也不会操作真实用户数据；部署时通过 GitHub Actions Secrets 注入 Supabase 客户端配置。云端项目由部署者按上文章节一次性创建并迁移。

## 许可与致谢

本项目代码采用 MIT 许可（见 `LICENSE`）。字体、图标、城市数据和开源依赖的署名见 `NOTICE.md`。

慢慢寄，也会到。
