---
name: site-inquiry-notify
description: 把网站留言、询盘、表单提交、订单、报警等事件实时推送到企业微信群。用于搭建「表单 → 企业微信群机器人 webhook → 手机/电脑秒收」的通知链路，也用于排查「群里找不到消息推送入口」「只有 1 人也能不能建」「errcode 60020 / 93000 / 45009」这类问题。
---

# 网站留言通知（企业微信群机器人）

一句话：**别走自建应用 API，走群机器人 webhook。**

自建应用（`gettoken` + `message/send`）从 2022 年起强制「企业可信 IP」白名单，Cloudflare Workers、Vercel、GitHub Actions 这些平台的出口 IP 都是共享且浮动的，填不进白名单，调用必然失败：

```
errcode: 60020, errmsg: not allow to access from your ip
```

群机器人 webhook（`qyapi.weixin.qq.com/cgi-bin/webhook/send?key=...`）**不校验来源 IP**，只要 key 对，服务器侧一条 POST 就落到群里。这就是本 Skill 的唯一推荐通道。

## 走查顺序（照着做，5 分钟能通）

1. **先查后台开关**（90% 的「群里没有入口」都是这里）。管理后台 → 应用管理 → **消息推送**（`#roomRobot`）：
   - 右上角应用开关必须是**启用**状态。停用状态下，群聊「聊天信息」里连「消息推送」这一行都不会出现。
   - 「可创建消息推送的成员」里要有发起创建的人（自己是管理员就填自己）。
   - 细节见 `references/quickstart.md`。
2. **建群**。只有**内部群**支持，外部群/客户群/上下游群不行；群成员至少 3 个（自己 + 2 个同事或 2 个机器人成员）。人不够时，先把两个 BOT 成员拉进群凑数也行。
3. **在客户端建机器人**。群 → 右上「…」→ 聊天信息 → **消息推送** → 添加 → 填名称 → 保存。成功页会出现 `Webhook地址` 和「复制」按钮，**这一页是唯一能拿到完整 URL 的入口**（只有创建人可见）。
4. **发一条测试**：
   ```bash
   curl -s -X POST 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=YOUR_KEY' \
     -H 'content-type: application/json' \
     -d '{"msgtype":"text","text":{"content":"通知通道测试"}}'
   # 期望：{"errcode":0,"errmsg":"ok"}
   ```
5. **接到业务里**。把 key 存到平台密钥（Cloudflare `wrangler pages secret put` / Vercel env / GitHub Secrets），不要硬编码进前端。写法见 `scripts/send_wecom.py` 和 `examples/cloudflare-pages-functions.js`。

## 硬约束（别绕，绕不过去）

- **通知不能阻塞主流程**。表单入库成功即返回，推送失败只记日志。Cloudflare Pages 用 `waitUntil()`，Node 用 `catch` 掉。
- **内容有上限**：单条 text 的 `content` 最长 2048 字节（不是字符），整体请求体 ≤ 20 KB；每个机器人 **20 条/分钟**。超了返回 `45009`。
- **key 等于密码**。泄露了就能往你群里发消息；轮换方式是「移除机器人再重新加一个」，旧 key 立刻失效。
- **机器人被从群里移除后 key 也失效**，返回 `93000 invalid webhook key`。
- 需要 @ 人：`{"msgtype":"text","text":{"content":"...","mentioned_list":["@all"]}}`。

## 决策树

| 场景 | 用什么 |
| --- | --- |
| 服务器/CI 里推消息到自己的群 | **群机器人 webhook**（本 Skill） |
| 要发给指定个人、要应用图标、走审批流 | 自建应用 API，但需要有**固定出口 IP** 的服务器 |
| 用户自己给自己推送、要双向对话 | 企业微信「智能机器人」，不是 webhook |

## 本仓结构

```
SKILL.md                          本文件：通道选择 + 走查顺序
references/quickstart.md          后台开关、建群、客户端逐步截图级说明
references/api.md                 webhook 协议：消息类型、字段、错误码、限流
references/pitfalls.md            实测踩坑清单（含 GUI 自动化要点）
scripts/send_wecom.py             零依赖 Python 发送脚本（标准库 urllib）
examples/cloudflare-pages-functions.js   Cloudflare Pages Functions 里的询盘通知实现
```

## 交付自检

- [ ] 后台「消息推送」开关为启用，且创建人已在「可创建成员」里
- [ ] 群是内部群、成员 ≥ 3
- [ ] 测试消息 `errcode=0` 且群里肉眼可见
- [ ] key 存在平台密钥里，不在代码/前端/日志里
- [ ] 通知失败不影响业务落库（有测试用例证明）
