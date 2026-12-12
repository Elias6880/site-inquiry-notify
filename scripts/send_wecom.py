#!/usr/bin/env python3
"""向企业微信群机器人推送一条消息。只依赖标准库。

用法：
  python send_wecom.py --key <WEBHOOK_KEY> --text "新留言：张三 / a@b.com"
  python send_wecom.py --url "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=..." --md "**新询盘**\n> 产品：核桃仁"
  WECOM_KEY=xxx python send_wecom.py --text "来自环境变量"

退出码：0 成功；1 企业微信返回错误；2 参数/网络异常。
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request

ENDPOINT = "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key="
MAX_TEXT_BYTES = 2048


def clip_bytes(text: str, limit: int = MAX_TEXT_BYTES) -> str:
    """按 UTF-8 字节数截断，避免中文超限报 40058。"""
    raw = text.encode("utf-8")
    if len(raw) <= limit:
        return text
    return raw[: limit - 3].decode("utf-8", "ignore") + "…"


def build_payload(text=None, markdown=None, at_all=False) -> dict:
    if markdown:
        return {"msgtype": "markdown", "markdown": {"content": clip_bytes(markdown)}}
    body = {"content": clip_bytes(text or "")}
    if at_all:
        body["mentioned_list"] = ["@all"]
    return {"msgtype": "text", "text": body}


def send(url: str, payload: dict, timeout: float = 8.0) -> dict:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        url, data=data, headers={"Content-Type": "application/json"}, method="POST"
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> int:
    ap = argparse.ArgumentParser(description="企业微信群机器人推送")
    ap.add_argument("--key", default=os.environ.get("WECOM_KEY"), help="webhook 的 key 参数")
    ap.add_argument("--url", help="完整 webhook 地址（优先于 --key）")
    ap.add_argument("--text", help="纯文本内容")
    ap.add_argument("--md", help="markdown 内容")
    ap.add_argument("--at-all", action="store_true", help="文本消息 @所有人")
    args = ap.parse_args()

    url = args.url or (ENDPOINT + args.key if args.key else None)
    if not url:
        print("缺少 --key / --url / 环境变量 WECOM_KEY", file=sys.stderr)
        return 2
    if not (args.text or args.md):
        print("缺少 --text 或 --md", file=sys.stderr)
        return 2

    try:
        result = send(url, build_payload(args.text, args.md, args.at_all))
    except urllib.error.HTTPError as e:
        print(f"HTTP {e.code}: {e.read().decode('utf-8', 'ignore')}", file=sys.stderr)
        return 2
    except Exception as e:  # 网络抖动、DNS、超时
        print(f"请求失败: {e}", file=sys.stderr)
        return 2

    print(json.dumps(result, ensure_ascii=False))
    return 0 if result.get("errcode") == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
