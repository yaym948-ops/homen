/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // homeN palette, the bold architectural identity (five colours):
        //   Rock Black #0B0D0C     the page in dark mode (the default), text and primary buttons in light mode → ink, forest
        //   Diriyah Gold #CBB07E   the accent: borders of key figures, links, selected items, the logo           → brand, stone (edges)
        //   AlUla Clay #D95426     critical alerts, contracts about to end, late payments                          → terracotta (red, amber, orange, rose follow it)
        //   Volcanic Olive #1A3828 success, high occupancy, full collection, confirm buttons                       → saudi (and every green)
        //   Architectural Ivory #F4ECE1 text in dark mode, the page in light mode                                 → sand-50
        // Gold text on ivory is too faint, so the 600–800 steps are deeper golds that read in light mode;
        // dark mode lifts them back to the gold itself (index.css).
        brand: { 50: "#FAF5EC", 100: "#F2E8D4", 200: "#E6D5B1", 300: "#D9C295", 400: "#D2B989", 500: "#CBB07E", 600: "#9C8150", 700: "#7D6536", 800: "#634F2A", 900: "#4A3B1F", 950: "#2B2212" },
        saudi: { 50: "#EEF3EF", 100: "#D8E4DB", 200: "#AFC6B6", 300: "#7FA38A", 400: "#4F7A5E", 500: "#1A3828", 600: "#1A3828", 700: "#153022", 800: "#12281C", 900: "#0D1E15", 950: "#08130D" },
        emerald: { 50: "#EEF3EF", 100: "#D8E4DB", 200: "#AFC6B6", 300: "#7FA38A", 400: "#4F7A5E", 500: "#1A3828", 600: "#153022", 700: "#1A3828", 800: "#12281C", 900: "#0D1E15", 950: "#08130D" },
        green: { 50: "#EEF3EF", 100: "#D8E4DB", 200: "#AFC6B6", 300: "#7FA38A", 400: "#4F7A5E", 500: "#1A3828", 600: "#153022", 700: "#1A3828", 800: "#12281C", 900: "#0D1E15", 950: "#08130D" },
        teal: { 50: "#EEF3EF", 100: "#D8E4DB", 200: "#AFC6B6", 300: "#7FA38A", 400: "#4F7A5E", 500: "#1A3828", 600: "#153022", 700: "#1A3828", 800: "#12281C", 900: "#0D1E15", 950: "#08130D" },
        terracotta: { 50: "#FCF1EC", 100: "#F8DFD4", 200: "#F0BCA6", 300: "#E8916D", 400: "#E06F46", 500: "#D95426", 600: "#BF4519", 700: "#A03914", 800: "#7F2E12", 900: "#5F2410", 950: "#3A1608" },
        red: { 50: "#FCF1EC", 100: "#F8DFD4", 200: "#F0BCA6", 300: "#E8916D", 400: "#E06F46", 500: "#D95426", 600: "#BF4519", 700: "#A03914", 800: "#7F2E12", 900: "#5F2410", 950: "#3A1608" },
        rose: { 50: "#FCF1EC", 100: "#F8DFD4", 200: "#F0BCA6", 300: "#E8916D", 400: "#E06F46", 500: "#D95426", 600: "#BF4519", 700: "#A03914", 800: "#7F2E12", 900: "#5F2410", 950: "#3A1608" },
        amber: { 50: "#FCF1EC", 100: "#F8DFD4", 200: "#F0BCA6", 300: "#E8916D", 400: "#E06F46", 500: "#D95426", 600: "#BF4519", 700: "#A03914", 800: "#7F2E12", 900: "#5F2410", 950: "#3A1608" },
        orange: { 50: "#FCF1EC", 100: "#F8DFD4", 200: "#F0BCA6", 300: "#E8916D", 400: "#E06F46", 500: "#D95426", 600: "#BF4519", 700: "#A03914", 800: "#7F2E12", 900: "#5F2410", 950: "#3A1608" },
        // Information that is neither good nor bad: warm neutrals between ivory and rock black, not a sixth colour.
        sky: { 50: "#F8F4EE", 100: "#EFE8DD", 200: "#DED3C2", 300: "#C2B7A6", 400: "#938B7E", 500: "#6E685F", 600: "#504C46", 700: "#383633", 800: "#222422", 900: "#0B0D0C", 950: "#050606" },
        violet: { 50: "#F8F4EE", 100: "#EFE8DD", 200: "#DED3C2", 300: "#C2B7A6", 400: "#938B7E", 500: "#6E685F", 600: "#504C46", 700: "#383633", 800: "#222422", 900: "#0B0D0C", 950: "#050606" },
        // Edges and dividers: ivory warmed towards the gold.
        stone: { 50: "#FBF8F2", 100: "#F4ECE1", 200: "#E4D6BC", 300: "#D6C29C", 400: "#CBB07E", 500: "#A88F60", 600: "#85704A", 700: "#635438", 800: "#413726", 900: "#241F16" },
        forest: { 700: "#1E2220", 800: "#121514", 900: "#0B0D0C", 950: "#050606" },
        ink: { 700: "#383633", 800: "#1B1E1C", 900: "#0B0D0C", 950: "#050606" },
        sand: { 50: "rgb(var(--sand-50) / <alpha-value>)", 100: "rgb(var(--sand-100) / <alpha-value>)" },
        // Neutrals come from CSS variables so dark mode can swap the whole scale (see index.css).
        slate: { 50: "rgb(var(--slate-50) / <alpha-value>)", 100: "rgb(var(--slate-100) / <alpha-value>)", 200: "rgb(var(--slate-200) / <alpha-value>)", 300: "rgb(var(--slate-300) / <alpha-value>)", 400: "rgb(var(--slate-400) / <alpha-value>)", 500: "rgb(var(--slate-500) / <alpha-value>)", 600: "rgb(var(--slate-600) / <alpha-value>)", 700: "rgb(var(--slate-700) / <alpha-value>)", 800: "rgb(var(--slate-800) / <alpha-value>)", 900: "rgb(var(--slate-900) / <alpha-value>)", 950: "rgb(var(--slate-950) / <alpha-value>)" },
      },
      fontFamily: {
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        logo: ['"IBM Plex Sans Arabic"', "system-ui", "sans-serif"],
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
