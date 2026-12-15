# Treachery Table

This directory contains the GitHub Pages frontend for the hidden-role Commander dealer. The live page uses the Treachery Table room service to shuffle and store roles. Each browser receives only its own private card and any cards already unveiled to the table.

Edit the React frontend in this directory and run the following commands here.

```sh
npm install
npm run build
```

The build writes to dist/. Copy its contents to the parent treachery-table directory and commit the frontend source and built page. The production room service accepts requests from `https://obsidianmango.github.io`.
