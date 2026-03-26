/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  // Light theme only — colors come from :root CSS variables in index.css
  theme: {
    extend: {
      colors: {
        // All dos-* colors reference CSS custom properties.
        // The `/ <alpha-value>` syntax lets Tailwind opacity modifiers
        // (e.g. bg-dos-accent/20, text-dos-muted/60) work automatically.
        dos: {
          bg:       'rgb(var(--dos-bg)       / <alpha-value>)',
          surface:  'rgb(var(--dos-surface)  / <alpha-value>)',
          surface2: 'rgb(var(--dos-surface2) / <alpha-value>)',
          border:   'rgb(var(--dos-border)   / <alpha-value>)',
          text:     'rgb(var(--dos-text)     / <alpha-value>)',
          muted:    'rgb(var(--dos-muted)    / <alpha-value>)',
          accent:   'rgb(var(--dos-accent)   / <alpha-value>)',
          accent2:  'rgb(var(--dos-accent2)  / <alpha-value>)',
          warning:  'rgb(var(--dos-warning)  / <alpha-value>)',
          danger:   'rgb(var(--dos-danger)   / <alpha-value>)',
          success:  'rgb(var(--dos-success)  / <alpha-value>)',
          blue:     'rgb(var(--dos-blue)     / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['"Roboto"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
};
