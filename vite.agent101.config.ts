import { localIconPlugin } from "./scripts/local-icon-plugin";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// agent-101 专用配置：
// - publicDir 指向隔离的 public-agent101（work.json = 内置角色第一课）
// - 不注册 PWA Service Worker（避免浏览器缓存旧故事）
// - 构建输出到独立 dist-agent101，不碰共享 dist
export default defineConfig(({ command }) => ({
  base: "./",
  publicDir: "public-agent101",
  plugins: [localIconPlugin(command), react()],
  build: { outDir: "dist-agent101" },
}));
