/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'panel-bg': 'rgba(15, 23, 42, 0.95)',
        'panel-border': 'rgba(255, 255, 255, 0.3)',
        'text-primary': '#FFFFFF',
        'text-secondary': '#E0E7FF',
        'accent-green': '#10b981',
        'accent-blue': '#3b82f6',
        'accent-purple': '#8b5cf6',
      },
      backdropBlur: {
        xs: '2px',
      },
      textShadow: {
        'glass': '0 1px 2px rgba(0, 0, 0, 0.8)',
      }
    },
  },
  plugins: [],
}