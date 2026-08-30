import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      boxShadow: {
        glow: "0 0 0 1px rgba(124, 239, 181, .12), 0 18px 50px rgba(0, 0, 0, .28)",
      },
    },
  },
  plugins: [],
};

export default config;
