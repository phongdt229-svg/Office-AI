"""Tải thử các API đọc, kèm nhiều người cùng mở màn Văn phòng (SSE). Chỉ đọc, không tạo dữ liệu.

python scripts/load_test.py http://127.0.0.1:8000 email mật-khẩu [--users 20] [--seconds 20]
"""

import argparse
import asyncio
import statistics
import time

import httpx

PATHS = ["content", "agents", "departments", "costs", "analytics", "comments", "audit-logs"]


async def browse(client, base, until, times, errors):
    i = 0
    while time.monotonic() < until:
        path = PATHS[i % len(PATHS)]
        i += 1
        start = time.monotonic()
        try:
            status = (await client.get(f"{base}/{path}")).status_code
        except httpx.HTTPError as e:
            status = type(e).__name__
        times.setdefault(path, []).append((time.monotonic() - start) * 1000)
        if status != 200:
            errors.append(f"{path}: {status}")


async def watch_office(client, base, until, first, errors):
    start = time.monotonic()
    try:
        async with asyncio.timeout(until - start):
            async with client.stream("GET", f"{base}/office/stream") as res:
                if res.status_code != 200:
                    errors.append(f"office/stream: {res.status_code}")
                    return
                async for line in res.aiter_lines():
                    if line.startswith("data:") and start:
                        first.append((time.monotonic() - start) * 1000)
                        start = 0
    except TimeoutError:
        pass
    except httpx.HTTPError as e:
        errors.append(f"office/stream: {type(e).__name__}")


def report(name, values):
    if len(values) < 2:
        return print(f"{name:14} {len(values):6} lượt")
    cut = statistics.quantiles(values, n=100)
    print(f"{name:14} {len(values):6} lượt  p50 {cut[49]:7.0f} ms  p95 {cut[94]:7.0f} ms")


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("url")
    parser.add_argument("email")
    parser.add_argument("password")
    parser.add_argument("--users", type=int, default=20)
    parser.add_argument("--seconds", type=int, default=20)
    args = parser.parse_args()

    limits = httpx.Limits(max_connections=args.users * 2 + 5)
    async with httpx.AsyncClient(base_url=f"{args.url}/api", timeout=30, limits=limits) as client:
        login = await client.post(
            "/auth/login", json={"email": args.email, "password": args.password}
        )
        login.raise_for_status()
        client.headers["Authorization"] = f"Bearer {login.json()['access_token']}"
        me = (await client.get("/auth/me")).raise_for_status().json()
        base = f"/workspaces/{me['workspaces'][0]['id']}"

        times, errors, first = {}, [], []
        until = time.monotonic() + args.seconds
        await asyncio.gather(
            *(browse(client, base, until, times, errors) for _ in range(args.users)),
            *(watch_office(client, base, until, first, errors) for _ in range(args.users)),
        )

    total = sum(len(v) for v in times.values())
    print(f"{args.users} người dùng, {args.seconds}s: {total / args.seconds:.0f} request/giây")
    for path, values in times.items():
        report(path, values)
    report("office/stream", first)
    print(f"Màn Văn phòng nhận được dữ liệu: {len(first)}/{args.users}")
    print(f"Lỗi: {len(errors)}", *sorted(set(errors))[:5], sep="\n  ")


asyncio.run(main())
