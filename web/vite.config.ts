import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // Cùng origin khi phát triển: /api đi thẳng tới backend chạy ở máy.
    proxy: {
      "^/api(/|$)": { target: "http://localhost:8000", changeOrigin: false },
    },
  },
});
