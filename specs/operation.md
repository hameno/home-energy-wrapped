# Operation

### WRAP-7 The data comes directly from Home Assistant, at most once an hour, and the app only reads

- If Home Assistant cannot be reached, the last numbers stay, with their time.
- After a restart there are none yet. The page then says what is missing.
- A new token is used within a few minutes, without a restart. A rejected token is not tried again, because Home Assistant reports failed logins and can ban the address.

Tests and checks:

- Test: `homeAssistant.test.js` › `loads the devices and the hourly statistics`
- Test: `loader.test.js` › `loads at most once an hour`
- Test: `loader.test.js` › `keeps the last numbers when Home Assistant is down`
- Test: `loader.test.js` › `tries a rejected token only once, and a new one right away`

### WRAP-8 The app is only on the home network, without a login, and never shows the token

- Test: `server.test.js` › `never returns the token`
- By hand: the address of the app is not reachable from the internet
