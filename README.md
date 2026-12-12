# 网站留言通知 · site-inquiry-notify

> **English summary** — A drop-in "form submit → WeCom (Enterprise WeChat) group bot" notifier for indie sites and small B2B shops. It ships as a reusable Agent Skill (`SKILL.md`), a zero-dependency Python 3 sender, and a Cloudflare Pages Functions example that stores the lead and pushes it to a group chat. WeCom is a China-only product, so the detailed docs are written in Chinese.

给独立站、小外贸站、个人项目用的「表单提交 → 企业微信秒推」方案。仓库本身是一个可复用的 Agent Skill（`SKILL.md`），也是一份能直接抄的实操手册。

有客户在网站留了言，你不想天天开后台看，就想手机「叮」一下——这套东西干的就是这件事。

## 为什么不用企业微信自建应用 API

企业微信自建应用（`gettoken` → `message/send`）从 2022 年起强制「企业可信 IP」白名单。Cloudflare Workers、Vercel、Netlify、GitHub Actions 的出口 IP 都是共享浮动的，填不进白名单，实测直接报：

```
errcode: 60020, errmsg: not allow to access from your ip, from ip: x.x.x.x
```

群机器人 webhook 走的是另一条路：`https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=...`，**不校验来源 IP**，一条 POST 就进群。这是零成本、零服务器、零公网 IP 的唯一可行通道。

## 三步跑通

```bash
# 1. 拿到 webhook（在企业微信客户端：群 → … → 聊天信息 → 消息推送 → 添加 → 保存 → 复制）
export WECOM_KEY='xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'

# 2. 发一条
python scripts/send_wecom.py --key "$WECOM_KEY" --text "通道测试：能收到就说明通了"

# 3. 接进业务（Cloudflare Pages Functions 见 examples/）
```

Python 脚本只用标准库，不用 `pip install`；返回值非 0 表示失败，可安全地放进 cron / 部署脚本里。

## 最容易卡住的三个地方

1. **群里根本没有「消息推送」这一行** —— 管理后台 → 应用管理 → 消息推送，那个应用开关默认可能是**停用**的，停用后群里连入口都不渲染。开启它，再把发起人加进「可创建消息推送的成员」。
2. **群建不出来 / 加不了** —— 只支持**内部群**，且成员至少 3 人；1 人的企业得先拉人（或拉 BOT 成员）凑够。
3. **webhook 只有创建人看得到** —— 在客户端机器人卡片的「…」菜单里，或在创建成功那页。别人（包括其他管理员）都看不到完整 URL。

## 仓库内容

| 路径 | 作用 |
| --- | --- |
| `SKILL.md` | Agent 用的技能定义：通道选择、走查顺序、硬约束、自检清单 |
| `references/quickstart.md` | 后台开关 + 建群 + 客户端操作的逐步说明 |
| `references/api.md` | webhook 协议：消息类型、字段、限流、错误码 |
| `references/pitfalls.md` | 实测踩坑清单（含桌面自动化要用的坐标换算经验） |
| `scripts/send_wecom.py` | 零依赖发送脚本，支持 text / markdown / @all |
| `examples/cloudflare-pages-functions.js` | 把询盘写进 D1 并推企微的完整函数示例 |

## 安装成 Skill

把这个目录放到 Agent 的 skills 目录即可（如 `~/.claude/skills/site-inquiry-notify/`、豆包 `agent_mode/workspace/.skills/`），`SKILL.md` 的 frontmatter 会被自动读取。

## 许可

MIT
