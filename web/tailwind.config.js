/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // homeN palette (five colours):
        //   Obsidian #141619  text, headings, primary buttons, dark-mode backgrounds   → ink
        //   Off-White #F7F7F5 the page background                                         → sand-50
        //   Terracotta #C85A32 critical alerts, contracts about to end, late payments    → terracotta (red, amber, orange, rose follow it)
        //   Slate Green #3E5446 success, high occupancy, full collection, confirm buttons → brand / saudi (and every green)
        //   Warm Stone #D4D1CA borders, dividers, inactive fields                         → stone
        brand: { 50: "#EEF1EF", 100: "#DCE3DE", 200: "#B9C6BD", 300: "#8FA294", 400: "#66796B", 500: "#4E6556", 600: "#455C4D", 700: "#3E5446", 800: "#33463A", 900: "#29382F", 950: "#1E2922" },
        saudi: { 50: "#EEF1EF", 100: "#DCE3DE", 200: "#B9C6BD", 300: "#8FA294", 400: "#5F7466", 500: "#3E5446", 600: "#33463A", 700: "#29382F", 800: "#1E2922", 900: "#151D18", 950: "#0E1310" },
        emerald: { 50: "#EEF1EF", 100: "#DCE3DE", 200: "#B9C6BD", 300: "#8FA294", 400: "#66796B", 500: "#4E6556", 600: "#455C4D", 700: "#3E5446", 800: "#33463A", 900: "#29382F", 950: "#1E2922" },
        green: { 50: "#EEF1EF", 100: "#DCE3DE", 200: "#B9C6BD", 300: "#8FA294", 400: "#66796B", 500: "#4E6556", 600: "#455C4D", 700: "#3E5446", 800: "#33463A", 900: "#29382F", 950: "#1E2922" },
        teal: { 50: "#EEF1EF", 100: "#DCE3DE", 200: "#B9C6BD", 300: "#8FA294", 400: "#66796B", 500: "#4E6556", 600: "#455C4D", 700: "#3E5446", 800: "#33463A", 900: "#29382F", 950: "#1E2922" },
        terracotta: { 50: "#FBF1EC", 100: "#F6DFD5", 200: "#ECBFAB", 300: "#DF9878", 400: "#D37652", 500: "#C85A32", 600: "#B04D29", 700: "#934022", 800: "#77341C", 900: "#5E2A17", 950: "#3A1A0E" },
        red: { 50: "#FBF1EC", 100: "#F6DFD5", 200: "#ECBFAB", 300: "#DF9878", 400: "#D37652", 500: "#C85A32", 600: "#B04D29", 700: "#934022", 800: "#77341C", 900: "#5E2A17", 950: "#3A1A0E" },
        rose: { 50: "#FBF1EC", 100: "#F6DFD5", 200: "#ECBFAB", 300: "#DF9878", 400: "#D37652", 500: "#C85A32", 600: "#B04D29", 700: "#934022", 800: "#77341C", 900: "#5E2A17", 950: "#3A1A0E" },
        amber: { 50: "#FBF1EC", 100: "#F6DFD5", 200: "#ECBFAB", 300: "#DF9878", 400: "#D37652", 500: "#C85A32", 600: "#B04D29", 700: "#934022", 800: "#77341C", 900: "#5E2A17", 950: "#3A1A0E" },
        orange: { 50: "#FBF1EC", 100: "#F6DFD5", 200: "#ECBFAB", 300: "#DF9878", 400: "#D37652", 500: "#C85A32", 600: "#B04D29", 700: "#934022", 800: "#77341C", 900: "#5E2A17", 950: "#3A1A0E" },
        // Information that is neither good nor bad: the neutrals, not a sixth colour.
        sky: { 50: "#F4F4F2", 100: "#E9E8E5", 200: "#D4D1CA", 300: "#B5B2AA", 400: "#8E9095", 500: "#6B6E74", 600: "#4D5056", 700: "#3A3D42", 800: "#26292D", 900: "#141619", 950: "#0C0D0F" },
        violet: { 50: "#F4F4F2", 100: "#E9E8E5", 200: "#D4D1CA", 300: "#B5B2AA", 400: "#8E9095", 500: "#6B6E74", 600: "#4D5056", 700: "#3A3D42", 800: "#26292D", 900: "#141619", 950: "#0C0D0F" },
        stone: { 50: "#FAF9F7", 100: "#F1EFEB", 200: "#D4D1CA", 300: "#BFBBB2", 400: "#A39E93", 500: "#86817A", 600: "#6B675F", 700: "#55524C", 800: "#3B3934", 900: "#26241F" },
        forest: { 700: "#2A2D31", 800: "#1C1E22", 900: "#141619", 950: "#0C0D0F" },
        ink: { 700: "#3A3D42", 800: "#24272B", 900: "#141619", 950: "#0C0D0F" },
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
