import type {Config} from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#293241",
        jet: "#293241",
        dusk: "#3D5A80",
        powder: "#98C1D9",
        cyan: "#E0FBFC",
        peach: "#EE6C4D",
        emerald: "#3D5A80",
        canvas: "#f5f9fc"
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui"]
      }
    }
  },
  plugins: []
} satisfies Config;
