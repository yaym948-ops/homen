/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // homen identity: vivid green on deep forest glass, with the Saudi flag green (#006C35) for the "N" and "paid".
        brand: { 50: "#EFFDF3", 100: "#D7F9E0", 200: "#AEF2C1", 300: "#76E696", 400: "#3DDC6B", 500: "#22C55E", 600: "#16A34A", 700: "#15803D", 800: "#166534", 900: "#14532D" },
        forest: { 700: "#163324", 800: "#10241A", 900: "#0B1A12", 950: "#07130D" },
        saudi: { 50: "#E9F6EF", 100: "#CBEBD9", 200: "#97D6B3", 300: "#5DBB87", 400: "#2A9A5E", 500: "#006C35", 600: "#005C2D", 700: "#004B25", 800: "#003B1D", 900: "#002A15" },
        ink: { 700: "#3A3A3C", 800: "#2C2C2E", 900: "#1D1D1F", 950: "#0B0B0C" },
        sand: { 50: "rgb(var(--sand-50) / <alpha-value>)", 100: "rgb(var(--sand-100) / <alpha-value>)" },
        // Neutrals come from CSS variables so dark mode can swap the whole scale (see index.css).
        slate: { 50: "rgb(var(--slate-50) / <alpha-value>)", 100: "rgb(var(--slate-100) / <alpha-value>)", 200: "rgb(var(--slate-200) / <alpha-value>)", 300: "rgb(var(--slate-300) / <alpha-value>)", 400: "rgb(var(--slate-400) / <alpha-value>)", 500: "rgb(var(--slate-500) / <alpha-value>)", 600: "rgb(var(--slate-600) / <alpha-value>)", 700: "rgb(var(--slate-700) / <alpha-value>)", 800: "rgb(var(--slate-800) / <alpha-value>)", 900: "rgb(var(--slate-900) / <alpha-value>)", 950: "rgb(var(--slate-950) / <alpha-value>)" },

      },
      fontFamily: {
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        logo: ['"Poppins"', "system-ui", "sans-serif"],
      },
      // Calm and rounded: generous radii, and soft shadows that lift a surface off the page without a frame.
      borderRadius: { lg: "0.75rem", xl: "1rem", "2xl": "1.25rem", "3xl": "1.75rem" },
      boxShadow: {
        soft: "0 1px 2px rgba(0,0,0,.04), 0 8px 24px -12px rgba(0,0,0,.08)",
        sm: "0 1px 2px rgba(0,0,0,.05)",
        md: "0 2px 6px rgba(0,0,0,.05), 0 12px 32px -16px rgba(0,0,0,.12)",
        lg: "0 12px 40px -12px rgba(0,0,0,.18)",
        xl: "0 20px 50px -16px rgba(0,0,0,.22)",
        "2xl": "0 30px 70px -20px rgba(0,0,0,.28)",
      },
    },
  },
  plugins: [],
};
