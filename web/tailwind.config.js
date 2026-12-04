/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // homen identity: turquoise "home" + olive green "n"
        brand: { 50: "#ECFAF9", 100: "#CFF2F0", 200: "#9FE5E1", 400: "#3CC6C1", 500: "#19B3AE", 600: "#0F9A96", 700: "#0B7B78", 800: "#0A615F" },
        olive: { 50: "#F4F6EA", 100: "#E4EAC8", 400: "#8A9E3E", 500: "#6B7F2A", 600: "#556622", 700: "#43501C" },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', "system-ui", "sans-serif"],
        logo: ['"Poppins"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
