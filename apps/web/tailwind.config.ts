import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          orange: "var(--brand-orange-text)",
          "orange-primary": "#FC8019",
          "orange-dark": "#B54708",
          charcoal: "#282C3F",
          cream: "#FFF7F0",
          green: "#168A55",
        },
      },
      boxShadow: { card: "0 12px 40px rgba(40, 44, 63, 0.08)" },
    },
  },
  plugins: [],
};
export default config;
