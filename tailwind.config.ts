/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],

  content: [
    "./index.html",
    "./client/**/*.{js,ts,jsx,tsx}",
  ],

  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: {
        "2xl": "1440px",
      },
    },

    extend: {
      colors: {
        background: "#050A13",

        card: "#0D1523",

        border: "#1E293B",

        primary: {
          DEFAULT: "#00E5A8",
          foreground: "#000000",
        },

        secondary: {
          DEFAULT: "#00C2FF",
          foreground: "#FFFFFF",
        },

        success: "#22C55E",
        danger: "#EF4444",
        warning: "#FACC15",

        sports: {
          green: "#00E5A8",
          cyan: "#00C2FF",
          blue: "#2563EB",
          purple: "#8B5CF6",
          red: "#EF4444",
          yellow: "#FACC15",
        },
      },

      borderRadius: {
        xl: "1rem",
        "2xl": "1.5rem",
        "3xl": "2rem",
      },

      boxShadow: {
        glow: "0 0 30px rgba(0,229,168,0.35)",

        card:
          "0 8px 40px rgba(0,0,0,0.45)",

        cyan:
          "0 0 25px rgba(0,194,255,0.35)",
      },

      backgroundImage: {
        stadium:
          "linear-gradient(to bottom, rgba(0,0,0,.4), rgba(0,0,0,.85)), url('/stadium.jpg')",

        heroGlow:
          "radial-gradient(circle at center, rgba(0,229,168,.18), transparent 60%)",
      },

      animation: {
        pulseLive:
          "pulseLive 1.5s infinite",

        float:
          "float 6s ease-in-out infinite",

        ticker:
          "ticker 25s linear infinite",

        glow:
          "glow 3s ease-in-out infinite",

        fadeUp:
          "fadeUp .6s ease forwards",

        slideIn:
          "slideIn .5s ease forwards",
      },

      keyframes: {
        pulseLive: {
          "0%": {
            transform: "scale(1)",
            opacity: "1",
          },
          "50%": {
            transform: "scale(1.4)",
            opacity: ".6",
          },
          "100%": {
            transform: "scale(1)",
            opacity: "1",
          },
        },

        float: {
          "0%,100%": {
            transform:
              "translateY(0px)",
          },
          "50%": {
            transform:
              "translateY(-10px)",
          },
        },

        glow: {
          "0%,100%": {
            opacity: "0.6",
          },
          "50%": {
            opacity: "1",
          },
        },

        ticker: {
          "0%": {
            transform:
              "translateX(0)",
          },
          "100%": {
            transform:
              "translateX(-100%)",
          },
        },

        fadeUp: {
          from: {
            opacity: 0,
            transform:
              "translateY(20px)",
          },

          to: {
            opacity: 1,
            transform:
              "translateY(0)",
          },
        },

        slideIn: {
          from: {
            opacity: 0,
            transform:
              "translateX(-20px)",
          },

          to: {
            opacity: 1,
            transform:
              "translateX(0)",
          },
        },
      },
    },
  },

  plugins: [],
};
