# Nag & Associates website

Static website for Nag & Associates (survey consultancy, Raniganj) and its group companies, Aadrita Buildcon LLP and Topogrid Consultants. No build step and no database.

- `index.html`: the page
- `assets/css/style.css`: styles
- `assets/js/terrain.js`: the scroll-driven "From land to landmark" scene (plain canvas, no libraries)
- `assets/js/main.js`: menu, services list, one-time drawings, enquiry form (opens WhatsApp or email)

When you change a CSS or JS file, raise the `?v=` number in `index.html` so browsers fetch the new version.
