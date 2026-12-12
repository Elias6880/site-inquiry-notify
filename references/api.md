# 群机器人 Webhook 协议

## 端点

```
POST https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=<KEY>
Content-Type: application/json
```

- 只有 key 这一种鉴权，**没有 access_token，也不校验来源 IP**。
- 支持 `GET`（把参数塞 query string），但 body 大时会被截断，只用 `POST`。
- 同一个 key 可以多台机器同时用；没白名单、没绑定域名。

## 消息类型

### text（最常用）

```json
{
  "msgtype": "text",
  "text": {
    "content": "新留言 · 询盘\n姓名：张三\n邮箱：a@b.com",
    "mentioned_list": ["@all"],
    "mentioned_mobile_list": ["13800000000"]
  }
}
```

- `content` 上限 **2048 字节**（UTF-8 计，中文 3 字节/字，约 680 个汉字）。
- `mentioned_list` 支持 `"@all"` 或企业成员 UserID。
- 超长内容请自己截断，超了会返回参数错误。

### markdown

```json
{"msgtype":"markdown","markdown":{"content":"**新询盘**\n> 产品：核桃仁\n> 国家：UAE"}}
```

支持子集：`#` 标题（1–6）、`**粗体**`、`>` 引用、`[文字](url)`、`<font color="info|comment|warning">`。不支持表格、图片、代码块。

### 其他

| msgtype | 关键字段 | 说明 |
| --- | --- | --- |
| `image` | `image.base64` + `image.md5` | base64 前先算 MD5；≤ 2 MB，JPG/PNG |
| `news` | `news.articles[]`（title/description/url/picurl） | 1–8 条图文卡片 |
| `file` | `file.media_id` | 需先走 upload_media，webhook 场景很少用 |
| `voice` | `voice.media_id` | 同上 |

## 限流与体积

- 每个机器人 **20 条/分钟**，超了 `45009`。
- 单次请求体 ≤ **20 KB**。
- 没有「重试」机制，失败了要自己重发。

## 错误码（webhook 场景实测/常见）

| errcode | errmsg | 含义 | 处理 |
| --- | --- | --- | --- |
| 0 | ok | 成功 | — |
| 93000 | invalid webhook key | key 错误，或机器人已被移出群 | 重新添加机器人取新 key |
| 45009 | api freq out of limit | 超过 20 条/分钟 | 加队列/降频 |
| 40058 | invalid param | 字段缺失或超长（最常见是 content 超 2048 字节） | 截断内容 |
| 40008 | invalid message type | msgtype 拼错 | 用 text/markdown/image/news |

自建应用 API 那条路的错误码（`60020 not allow to access from your ip`、`60011 no privilege`）与 webhook 无关，别混着查。

## 安全

- key 就是凭据：能拿到 key 的人就能往群里发任意消息。别写进前端代码、别提交进仓库、别贴进公开 issue。
- 存储建议：环境变量 / 平台密钥（Cloudflare：`wrangler pages secret put WECOM_KEY`），日志里做脱敏。
- 轮换：把机器人从群里移出 → 重新添加 → 换新 key。旧 key 立即失效，无需额外操作。
