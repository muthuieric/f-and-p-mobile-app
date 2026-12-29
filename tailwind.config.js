/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./App.{js,jsx,ts,tsx}",
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // One bold weight in the file: never pair font-display with font-bold
      fontFamily: { display: "ArchivoCondensed" },
      colors: {
        // Same as the web app. Orange carries ink text; "strong" is orange for text on white
        brand: { DEFAULT: "#ff5a1f", strong: "#b03503", soft: "#ffeee5" },
        ink: { DEFAULT: "#14110f", raised: "#38312b" },
        ground: "#efece7",
      },
    },
  },
  plugins: [],
};
