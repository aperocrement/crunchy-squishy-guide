# Crunchy Squishy Guide

面向美国市场的 **crunchy squishy 玩具导购站**（affiliate 变现）。纯静态站，无后端、无账号、无购物车。

## 线上

- 生产地址：https://crunchysquishyguide.com
- 托管：GitHub Pages + Cloudflare 自定义域名（HTTPS 由 GitHub 自动签发，可能仍在签发中）
- 仓库（公开）：https://github.com/aperocrement/crunchy-squishy-guide

## 目录结构

| 路径 | 说明 |
|---|---|
| `index.html` | 首页：可玩饺子 + 脆皮角（5 个蜡壳玩具）+ 款式索引 + 安全提示 |
| `crunchy-squishy-dumpling/` | 饺子页（目标词 `squishy dumpling`） |
| `crunchy-squishy-soap/` | 肥皂页（目标词 `crunchy soap squishy`） |
| `crunchy-squishy-butter/` `crunchy-squishy-cheese/` | 「guide soon」占位 |
| `assets/styles.css` | 样式 |
| `assets/audio.js` | Web Audio 合成音 |
| `assets/toy.js` | 玩具交互引擎（轻点 / 按住捏碎 / 碎片 / 震动 / 计数器） |
| `assets/main.js` | 声音开关 / 音量 / 耳机提示 / 玩具初始化 |
| `docs/guide-spec.json` | 完整需求文档 |

## 关键技术约定

- 站内资源用**根相对路径**（`/assets/...`），依赖自定义域名根部署——临时 `github.io/仓库名/` 子路径地址会样式错乱，属正常。
- 声音为 **Web Audio 合成音，未经人耳验证**，上线前需真手机实测或换真录音。
- `.nojekyll` 让 GitHub Pages 原样托管静态文件。
- 商品链接目前**无 affiliate 标签**，点击不产生佣金。

## 待办（按优先级）

1. **Google Search Console 收录**：用「网域」方式验证 `crunchysquishyguide.com` → 加 TXT 记录到 Cloudflare DNS → 验证。
2. **affiliate 变现**：注册 Amazon Associates / Walmart Creator / Target Partners / Etsy affiliate → 换带标签链接 → 页脚加分成声明（各页 `site-footer` 已留注释位）。
3. **补 4 个待核实商品链接**（spec 里 `url: null`）：Walmart RMS 金票版、Walmart RMS 圣诞树版、Amazon Moiegouct 粉色饺子、Walmart 白色肥皂条。
4. **可选**：真录音替换合成音。

## 部署

改代码 push 到 `main` 分支，GitHub Pages 自动重新部署。域名 DNS 在 Cloudflare（A 记录 ×4 → `185.199.108/109/110/111.153`；`www` CNAME → `aperocrement.github.io`）。
