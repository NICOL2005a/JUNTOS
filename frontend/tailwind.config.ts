import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      fontFamily: {
        pixel: ["var(--font-vt323)", "monospace"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"]
      },
      colors: {
        win: {
          bg: "#ECE9D8",
          title: "#0054E3",
          titleLight: "#3D95FF",
          pink: "#FF66B3",
          mint: "#7EF29D",
          sky: "#8BD3FF",
          lilac: "#C5B4FF",
          butter: "#FFF394",
          borderDark: "#404040",
          borderLight: "#FFFFFF"
        }
      },
      boxShadow: {
        win9x: "inset 1px 1px 0px #FFFFFF, inset -1px -1px 0px #808080, 2px 2px 0px #2D2A32",
        win9xInset: "inset 2px 2px 0px #808080, inset -1px -1px 0px #FFFFFF",
        bubbly: "0 4px 0 #2D2A32"
      }
    }
  },
  plugins: []
};

export default config;
