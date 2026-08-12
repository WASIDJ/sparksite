# Clerk 支付机制、全球与国内认证竞品及国内支付支持调研报告

> 调研日期：2026-08-12 ｜ 适用项目：Sparksite (Next.js 16 + React 19 + Clerk + tRPC + Prisma) ｜ 结论状态：已验证

---

## 一句话结论

**Clerk 官方托管 Billing 仅支持美元 (USD) 计价的标准信用卡/借记卡（通过 Stripe），原生托管 UI 并不支持支付宝、微信支付与银联。** 若项目需面向国内用户支持微信/支付宝/银联支付，**不能直接使用 Clerk Billing 托管组件**，而应采用 **“Clerk 仅做用户认证 (Auth) + 外部支付 (Stripe Native / Ping++ / 微信支付宝官方 SDK) + Webhook/数据库同步订阅”** 的解耦架构；国内认证与支付方案选型中，**Logto** 和 **Authing** 是最主要的国内/跨境替代竞品。

---

## 背景与问题范围

- **背景**：当前 Sparksite 项目已引入 `@clerk/nextjs` (v7.7.4) 作为认证基础设施。随着业务向收费 SaaS 演进，需要评估 Clerk 的计费与支付能力，以及在国内外市场中的竞品与适配性。
- **问题范围**：
  1. Clerk 官方 Billing 支持的支付种类与底层依赖机制是什么？
  2. Clerk 的国际主流竞品有哪些？各自适用于什么场景？
  3. 国内市场主流使用的认证与支付解决方案有哪些？
  4. Clerk Billing 是否支持支付宝 (Alipay)、微信支付 (WeChat Pay) 与银联 (UnionPay)？若不支持，如何落地？

---

## 当前项目现状

- **认证层**：项目 `package.json` 已安装 `@clerk/nextjs@7.7.4`、`@clerk/themes` 与 `@clerk/ui`。
- **技术栈**：Next.js 16.2 (App Router) + React 19 + tRPC + Prisma + PostgreSQL + Trigger.dev + E2B。
- **业务需求**：支持用户注册登录、项目创建、AI 代码生成与预览，后续需接入订阅计费/额度充值功能。

---

## 调研发现

### 1. Clerk Billing 支付种类与底层机制

Clerk 的 Billing 模块并非自建支付清算通道，而是深绑 **Stripe** 作为其独家底层支付处理器：

```mermaid
flowchart LR
    A[用户 User] -->|1. 访问/订阅| B[Clerk UI 组件 / Pricing Table]
    B -->|2. 托管结算/API| C[Stripe Checkout / Payment Element]
    C -->|3. 资金清算| D[ Stripe 商户账户 ]
    D -->|4. Webhook 触发| E[Clerk 后台 & 业务系统]
```

- **官方托管 UI 支持的支付种类**：
  - **信用卡 / 借记卡**：Visa, MasterCard, American Express, Discover 等全球主流卡组织。
  - **数字钱包**：通过 Stripe Payment Element 调起的 Apple Pay、Google Pay（受限于用户浏览器与 Stripe 账户配置）。
- **货币限制**：目前 Clerk Billing 仅支持以 **USD (美元)** 结算和展示，不支持人民币 (CNY) 原生计价。
- **沙箱与生产环境**：开发阶段提供免费的 Clerk Development Gateway 测试通道，生产阶段必须绑定开发者自己的 Stripe 账户。

---

### 2. Clerk 国际主流竞品对比矩阵

在国际 Auth 与 SaaS 领域，Clerk 的主要竞品涵盖企业级 IAM、开源认证系统、数据库绑定 Auth 及 All-in-one SaaS 平台：

| 竞品名称 | 核心定位与优势 | 劣势 / 短板 | 支付与 Billing 支持 | 适用场景建议 |
| :--- | :--- | :--- | :--- | :--- |
| **Clerk** | 极致开发者体验 (DX)，开箱即用 React/Next.js 漂亮 UI | 前端包体偏重、绑定闭源 SaaS、托管 Billing 不支持国内支付 | 内置托管 Stripe Billing (USD) | 专注海外/出海 Next.js 全栈项目、快速验证 MVP |
| **Auth0 (Okta)** | 企业级认证巨头，功能最完备，符合全套 SAML/OIDC 标准 | 价格昂贵，集成与配置极度复杂，开箱组件样式偏老旧 | 无内置 Billing，需集成 Stripe/Chargebee | 大型企业、跨平台复杂身份管理体系 |
| **Supabase Auth** | 数据库原生 Auth，与 Postgres 行级安全 (RLS) 无缝集成 | 离开 Supabase 架构较难独立使用，UI 组件相对简单 | 无内置 Billing，需配合 Stripe 或 Supabase Wrapper | 使用 Supabase 作为统一后端的独立开发者/团队 |
| **WorkOS** | 专注于 B2B Enterprise Ready (SSO, SCIM 目录同步) | 价格较高，非全功能 B2C UI 方案 | 无内置 Billing | 目标客户为中大型企业 (B2B SaaS) 需卖 Enterprise Plan |
| **Kinde** | All-in-one SaaS 平台 (Auth + 多租户 Org + RBAC + 基础 Billing) | 生态丰富度略逊于 Clerk，自定义扩展性有限 | 内置 Billing / Stripe | 想要一站式搞定认证、权限、多租户与简单计费的新项目 |
| **Logto (Silverhand)** | 现代开源 Auth (OIDC/OAuth 2.1)，支持自托管与云服务 | 社区开箱 UI 组件丰富度正在赶超阶段 | 无内置 Billing，提供 API/Webhook | 追求开源数据自主控权、国际化+国内混合项目的首选 |
| **Stytch** | 主打 Passwordless (无密码/Magic Link/生物识别) API | 缺少现成的全套前端 UI 组件，需自己写页面 | 无内置 Billing | 对免密登录、自定义登录流有强诉求的应用 |

---

### 3. 国内认证与支付技术方案生态

国内网络环境与法规要求（如手机号实名制、工信部备案、微信/支付宝闭环生态）使得国际 SaaS 无法直接照搬。

#### 🇨🇳 国内主流认证 (Auth) 解决方案

1. **主流登录方式**：
   - **手机号验证码 / 手机号一键登录**（基于三大运营商 API，国内最核心登录方式）。
   - **微信扫码登录 (PC Web)** & **微信小程序/公众号一键授权**（国内流量最大入口）。
   - **支付宝快捷登录** & **钉钉 / 飞书企业 OAuth**（B2B/办公场景）。

2. **国内主流 Auth 服务商**：
   - **Logto (开源/SaaS)**：由 Silverhand 团队开发，**原生提供微信 Web/Native、支付宝 Web/Native 连接器**，支持自建部署与中国区合规部署，是海外与国内兼容度最高的现代开源方案。
   - **Authing (蒸蒸日上)**：国内最早的企业级 IDaaS 厂商，全面内置国内所有社交登录（微信、支付宝、钉钉、飞书、企业微信、QQ、微博）及手机号一键登录，符合国内等保与隐私法规。
   - **Casdoor**：Go 语言开发的开源 IAM 平台，社区活跃，内置丰富的国内第三方登录集成。
   - **自研 / NextAuth (Auth.js)**：使用 `next-auth` 自定义 Provider，接入阿里云/腾讯云 SMS 与微信开放平台 SDK。

#### 🇨🇳 国内主流支付 (Payment) 解决方案

1. **两大核心渠道**：
   - **微信支付 (WeChat Pay)**：占用移动支付 80%+ 份额（公众号/小程序/扫码/H5/APP）。
   - **支付宝 (Alipay)**：占 Web/移动端主流份额（电脑网站支付/当面付/手机网站/APP）。
   - **云闪付 / 银联 (UnionPay / QuickPass)**：主要用于政企、金融或大型电商。

2. **接入途径**：
   - **直连官方 SDK**：直接在微信支付商户平台 (`pay.weixin.qq.com`) 和支付宝开放平台 (`open.alipay.com`) 申请商户号并接入。
   - **聚合支付服务商**：使用 **Ping++ (PingPlusPlus)**、首信易、快钱等，一次性集成微信、支付宝、银联等多渠道。
   - **跨境出海（香港/海外实体）**：通过 **Stripe**（开通 Alipay & WeChat Pay 支付渠道）、Airwallex (空中云汇) 或 PingPong 结算。

---

### 4. 支付宝、微信支付、银联支持性详细判定

#### ❓ Clerk Billing 是否支持支付宝、微信支付与银联？

| 支付渠道 | Clerk Billing 官方托管支持状态 | 技术细节与原因 | 替代/解耦落地可行性 |
| :--- | :--- | :--- | :--- |
| **支付宝 (Alipay)** | ❌ **不支持** | Clerk 托管 PricingTable/Checkout 不提供支付宝扫码或 App 唤起的 UI 交互，且仅支持 USD 结算。 | **可行**：使用 Clerk 处理 Auth，支付接入外部 Stripe (开启 Alipay) 或 支付宝官方 SDK。 |
| **微信支付 (WeChat Pay)** | ❌ **不支持** | Clerk 托管组件无微信二维码渲染与微信 Native 唤起逻辑，且不支持 CNY 结算。 | **可行**：使用 Clerk 处理 Auth，支付接入外部 Stripe (开启 WeChat Pay) 或 微信支付官方/Ping++ SDK。 |
| **银联 (UnionPay)** | ⚠️ **仅部分卡片支持** | 仅支持银联发行的双标/单标信用卡（走 Stripe Credit Card 渠道），不支持云闪付或银联原生 App 调起。 | **可行**：用户按标准信用卡在 Stripe 输入卡号支付，或解耦后接入国内银联/Ping++。 |

---

## 与本项目的集成/影响

对于当前的 **Sparksite** 项目（基于 Next.js 16 + React 19 + Clerk + tRPC + Prisma）：

```mermaid
sequenceDiagram
    autonumber
    actor User as 用户 User
    participant Clerk as Clerk (Auth 认证)
    participant NextServer as Sparksite 后端 (Next.js/tRPC)
    participant PaySystem as 支付系统 (Stripe/Ping++/微信支付宝)
    participant DB as 本地数据库 (Prisma PostgreSQL)

    User->>Clerk: 1. 注册/登录 (Clerk Sign-In)
    Clerk-->>User: 返回 Session Token & userId
    User->>NextServer: 2. 发起购买/订阅请求 (携带 userId)
    NextServer->>PaySystem: 3. 创建支付订单 (附带 userId 为 metadata)
    PaySystem-->>User: 4. 返回支付二维码 / 唤起支付宝微信
    User->>PaySystem: 5. 完成付款
    PaySystem->>NextServer: 6. Webhook 回调通知 (包含 userId & 订单状态)
    NextServer->>DB: 7. 更新用户订阅状态 & 额度 (User.subscription)
    NextServer-->>User: 8. 前端收到成功通知，刷新 UI 权限
```

1. **认证与支付解耦**：
   - 继续使用已安装的 `@clerk/nextjs` 作为项目的主认证与用户管理基础设施。
   - **避开使用 Clerk Billing 组件**，将 Billing/订阅逻辑由 Sparksite 后端自主掌控。
2. **数据库扩展**：
   - 在 Prisma `schema.prisma` 的 `User` 模型中增加订阅相关字段（如 `stripeCustomerId`、`subscriptionTier`、`subscriptionEndsAt` 等）。

---

## 推荐方案与取舍

### 方案 A：出海/全球用户方案（Clerk + 独立 Stripe API）—— **推荐（若面向海外/出海用户）**
- **做法**：认证用 Clerk，支付绕过 Clerk Billing，直接在 Next.js 后端接入 `@stripe/stripe-js` / `stripe` SDK，在 Stripe Dashboard 中开通 **Credit Card、Alipay、WeChat Pay** 渠道。
- **优势**：完美保持当前的 Clerk Auth 体验，同时通过 Stripe 获得支付宝和微信支付的海外结算能力。
- **代价**：需自己写支付 Checkout 页面及处理 Stripe Webhook。

### 方案 B：国内本土化方案（Logto / Authing + Ping++ / 微信支付宝官方 SDK）—— **推荐（若主攻国内市场）**
- **做法**：将 Auth 迁移至 **Logto** 或 **Authing**（支持微信/支付宝一键登录与手机号登录），支付直接对接微信支付/支付宝商户号或 Ping++。
- **优势**：符合国内等保与合规要求，登录与支付体验 100% 本土化。
- **代价**：需替换当前的 `@clerk/nextjs` 依赖。

---

## 落地步骤（以方案 A：Clerk Auth + 独立 Stripe 支持微信/支付宝为例）

1. **安装 Stripe 依赖**：
   ```bash
   bun add stripe @stripe/stripe-js
   ```
2. **Stripe Dashboard 配置**：
   - 登录 Stripe Dashboard -> Settings -> Payment methods，开启 **Alipay** 与 **WeChat Pay**。
3. **创建订单 API (tRPC Router)**：
   - 编写 `paymentRouter.createCheckoutSession`，传入当前 Clerk `userId` 作为 `client_reference_id` 或 `metadata`。
4. **处理 Webhook 状态同步**：
   - 创建 `/app/api/webhooks/stripe/route.ts` 监听 `checkout.session.completed`，更新数据库中该 `userId` 的订阅额度。

---

## 风险、限制与待确认项

1. **Stripe 对微信/支付宝的限制**：
   - Stripe 账户开通 Alipay / WeChat Pay 要求商户主体具备合规资质（如香港、新加坡、美国等实体公司），国内个人无法直接注册开通。
2. **人民币 (CNY) 汇率与结算**：
   - 若使用 Stripe 处理支付宝/微信，结算货币通常为 USD/HKD，用户支付时按即时汇率折算为 CNY。
3. **国内手机号登录**：
   - Clerk 目前不支持国内手机号验证码或一键登录；若后续业务强依赖手机号登录，需考虑切换为 Logto 或增加自定义短信 Provider。

---

## 参考资料

1. Clerk 官方 Billing 文档: <https://clerk.com/docs/billing/overview> （访问日期：2026-08-12）
2. Clerk API & Payment Element 教程: <https://clerk.com/docs/references/javascript/types/payment-element> （访问日期：2026-08-12）
3. Stripe 官方微信支付 (WeChat Pay) 接入指南: <https://stripe.com/docs/payments/wechat-pay> （访问日期：2026-08-12）
4. Stripe 官方支付宝 (Alipay) 接入指南: <https://stripe.com/docs/payments/alipay> （访问日期：2026-08-12）
5. Logto 官方微信与支付宝连接器文档: <https://docs.logto.io/connectors/social> （访问日期：2026-08-12）
6. Authing 官方中国区认证解决方案: <https://www.authing.cn/> （访问日期：2026-08-12）
