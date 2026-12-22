/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // homen identity: one deep green, #005535 (brand-700), for actions and accents; lavender for edges.
        brand: { 50: "#EAF4EF", 100: "#CFE6DA", 200: "#9FCCB5", 300: "#66AD8B", 400: "#2E8E66", 500: "#0E7A52", 600: "#006643", 700: "#005535", 800: "#00462C", 900: "#003822" },
        lavender: { 50: "#F6F3FC", 100: "#EEEAF9", 200: "#D9CFF2", 300: "#C4B6EA", 400: "#A897DD" },
        forest: { 700: "#163324", 800: "#10241A", 900: "#0B1A12", 950: "#07130D" },
        // Action green (WhatsApp sends, reminders): the brand family one step deeper, so white text stays readable.
        saudi: { 50: "#EAF4EF", 100: "#CFE6DA", 200: "#9FCCB5", 300: "#66AD8B", 400: "#1F8A5E", 500: "#005535", 600: "#00462C", 700: "#003822", 800: "#002C1B", 900: "#002014" },
        // Text and solid dark surfaces: near-blacks from the forest family, not neutral greys.
        ink: { 700: "#344139", 800: "#25312A", 900: "#16211B", 950: "#0B1A12" },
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
