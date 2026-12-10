# -*- coding: utf-8 -*-
# agentbook-public 部署脚本：换入开发入口 → 构建 → 产物回根目录 → 提交推送
# 用法: python deploy.py [提交信息]
import pathlib, subprocess, sys, io, time, shutil
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

REPO = pathlib.Path(__file__).resolve().parent
DEV_INDEX = REPO / "dev-index.html"          # 开发入口（引用 src/runtime/StoryPlayer.tsx）

msg = sys.argv[1] if len(sys.argv) > 1 else "更新学习应用"

def run(cmd):
    r = subprocess.run(cmd, cwd=REPO, shell=True, capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    if r.returncode != 0:
        print("FAIL:", " ".join(cmd), "\n", (r.stderr or r.stdout)[-300:])
        sys.exit(1)
    return r.stdout

# 1) 换入开发入口（构建需要引用 src 的 index）
shutil.copyfile(DEV_INDEX, REPO / "index.html")

# 2) 构建
run("npx vite build --config vite.agent101.config.ts")
print("构建完成")

# 3) 产物回根目录（Pages 从根目录服务）
# 注意：assets/app-icons 是图标素材源（构建时读它决定是否启用原图标），
# 不属于构建产物，目录替换时必须保留，否则下次构建会静默回退成 SVG 图标
for item in (REPO / "dist-agent101").iterdir():
    dest = REPO / item.name
    if item.is_dir():
        if dest.exists():
            for child in dest.iterdir():
                if child.name == "app-icons":
                    continue
                if child.is_dir():
                    shutil.rmtree(child)
                else:
                    child.unlink()
        shutil.copytree(item, dest, dirs_exist_ok=True)
    else:
        shutil.copyfile(item, REPO / item.name)

# 4) 提交 + 推送（带重试）
run("git add -A")
committed = False
for i in range(3):
    r = subprocess.run(["git", "-c", "user.name=heedo", "-c", "user.email=heedo@local",
                        "commit", "-q", "-m", msg], cwd=REPO, capture_output=True, text=True)
    if r.returncode == 0:
        print("已提交:", msg)
        committed = True
        break
    time.sleep(3)
if not committed:
    print("没有可提交的变更（可能无改动）")
for i in range(5):
    r = subprocess.run(["git", "push", "-q", "origin", "main"], cwd=REPO, capture_output=True, text=True)
    if r.returncode == 0:
        print("推送成功")
        break
    print(f"推送重试 {i+1}/5 …")
    time.sleep(8)
else:
    print("推送失败——检查网络后重跑本脚本")
    sys.exit(1)
print("完成。Pages 会自动重新部署（约 1-2 分钟）。")
