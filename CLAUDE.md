# Energy Wrapped

- **Specs:** the behaviour is described in `specs/`, one file per feature, rules in `specs/README.md`. Change the spec first, then the test, then the code.
- **Tests:** `npm test`. They need nothing else.
- **Home Assistant:** only read. Never try the same rejected token twice, because Home Assistant reports failed logins and can ban the address.
- **Data source:** the hourly long-term statistics of Home Assistant, not the history of evcc, which can have gaps and false jumps.
- **Any home:** no names, sensors or addresses of a certain home in the code, the specs or the chart. They come from the Energy dashboard or the settings (`src/sources.js`).
- **Deployment:** every push to `main` publishes a new image and chart, and clusters that follow the chart install it automatically. Merging a pull request is a production deployment.
