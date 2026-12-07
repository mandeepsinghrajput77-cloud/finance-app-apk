/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './www/**/*.{html,js}',
    '!./www/vendor/**',
    '!./www/sw.js'
  ],
  // Agar aapki index.html me inline `tailwind.config = { ... }` tha,
  // to uski theme/darkMode settings yahan copy kar dein.
  darkMode: 'class',
  theme: { extend: {} },
  plugins: []
};
