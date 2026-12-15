/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // homen identity: turquoise "home" + Saudi green "n" (the flag green, #006C35), on deep ink.
        brand: { 50: "#ECFAF9", 100: "#CFF2F0", 200: "#9FE5E1", 300: "#6DD6D1", 400: "#3CC6C1", 500: "#19B3AE", 600: "#0F9A96", 700: "#0B7B78", 800: "#0A615F", 900: "#084B4A" },
        saudi: { 50: "#E9F6EF", 100: "#CBEBD9", 200: "#97D6B3", 300: "#5DBB87", 400: "#2A9A5E", 500: "#006C35", 600: "#005C2D", 700: "#004B25", 800: "#003B1D", 900: "#002A15" },
        ink: { 700: "#163737", 800: "#0F2A2A", 900: "#0A1F1F", 950: "#061515" },
        sand: { 50: "rgb(var(--sand-50) / <alpha-value>)", 100: "rgb(var(--sand-100) / <alpha-value>)" },
        // Neutrals come from CSS variables so dark mode can swap the whole scale (see index.css).
        slate: { 50: "rgb(var(--slate-50) / <alpha-value>)", 100: "rgb(var(--slate-100) / <alpha-value>)", 200: "rgb(var(--slate-200) / <alpha-value>)", 300: "rgb(var(--slate-300) / <alpha-value>)", 400: "rgb(var(--slate-400) / <alpha-value>)", 500: "rgb(var(--slate-500) / <alpha-value>)", 600: "rgb(var(--slate-600) / <alpha-value>)", 700: "rgb(var(--slate-700) / <alpha-value>)", 800: "rgb(var(--slate-800) / <alpha-value>)", 900: "rgb(var(--slate-900) / <alpha-value>)", 950: "rgb(var(--slate-950) / <alpha-value>)" },

      },
      fontFamily: {
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        logo: ['"Poppins"', "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(10,31,31,.04), 0 8px 24px -12px rgba(10,31,31,.12)",
      },
    },
  },
  plugins: [],
};
