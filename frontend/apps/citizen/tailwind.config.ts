import type { Config } from "tailwindcss";

export default {
  content: [
    "./index.html",
    "./src/**/*.{ts,tsx}",
    "../../packages/ui/src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: "#2563eb", light: "#dbeafe", dark: "#1d4ed8" },
      },
    },
  },
  plugins: [],
} satisfies Config;
