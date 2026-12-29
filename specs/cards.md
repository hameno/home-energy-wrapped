# Cards

### WRAP-1 A title card and six cards to swipe through, filled with live data

Solar year, sunniest day, longest run without the grid, most expensive hour, biggest consumer, summary. A remark, such as "it was the cheapest price of that day", only appears when it is true.

- Test: `texts.test.js` › `makes a remark only when it is true`
- Test: `texts.test.js` › `shows names from Home Assistant as text, never as markup`
- By hand: swipe through the cards on a phone and compare them with the design

### WRAP-9 The first card shows the name of the app and the year under review, but none of the results

In January that is the year that just ended, as WRAP-2 says.

- Test: `texts.test.js` › `opens with the year under review`
- By hand: compare the card with the design on a phone

### WRAP-2 The app shows the current year so far, and in January the year that just ended
- Test: `wrapped.test.js` › `shows the past year in January`

### WRAP-3 The sunniest day is the day with the highest yield of the solar sources chosen in the settings

Without a choice, all of them count. A choice helps when a source was added during the year. The others then only count in the summary.

- Test: `wrapped.test.js` › `finds the sunniest day from the chosen solar sources`

### WRAP-4 The longest run without the grid is the most hours in a row with 0.0 kWh of import

Missing data ends a run, so the app never claims hours it cannot prove.

- Test: `wrapped.test.js` › `finds the longest run without import`
- Test: `wrapped.test.js` › `ends a run where data is missing`

### WRAP-5 The most expensive hour is the one with the highest amount paid

That is the imported energy times the price of that hour, which comes from a sensor or is a fixed amount. If the dashboard only has a cost sensor, there is no such card. Hours without a price are left out, and so is the first hour after missing data, because its energy belongs to several hours. The card also shows how much went to the car, the battery and the house.

- Test: `wrapped.test.js` › `finds the hour with the highest amount paid`
- Test: `wrapped.test.js` › `works with a fixed price and with several meters`
- Test: `wrapped.test.js` › `leaves out hours without a price and after missing data`

### WRAP-6 The biggest consumer comes from the devices in the Energy dashboard

Devices that the settings put into one group count together, for example the parts of a heat pump.

- Test: `wrapped.test.js` › `counts the devices of a group together`

### WRAP-10 Solar, grid, battery, price and devices come from the Energy dashboard of Home Assistant

Several sources of one kind count together. For imports, an hour only counts if every meter that has started has a value for it.

- Test: `sources.test.js` › `takes everything from the Energy dashboard`
- Test: `wrapped.test.js` › `works with a fixed price and with several meters`

### WRAP-11 Settings add what the Energy dashboard cannot tell

They name the solar sources for the daily cards, the device that is the car, and the devices that belong together. Without them all solar counts, the car is part of the house, and each device stands alone. A name in the settings that the dashboard does not have is reported in the log.

- Test: `sources.test.js` › `applies the settings`
- Test: `sources.test.js` › `works without settings and reports unknown names`

### WRAP-12 A card only appears if the home has what it needs

The solar year and the sunniest day need solar panels, the run without the grid needs a grid meter and solar panels or a battery, the most expensive hour needs a price, and the biggest consumer needs devices. The same holds for the parts of the summary.

- Test: `texts.test.js` › `leaves out cards that the home has no sources for`

### WRAP-13 Amounts appear in the currency set in Home Assistant

- Test: `texts.test.js` › `shows amounts in the currency of the home`

### WRAP-14 Each card plays a short animation once, when it comes into view

It ends within 3 seconds, on exactly the numbers of the card. If the phone is set to reduce motion, the cards appear without animation.

- Test: `animate.test.js` › `counts up to exactly the number on the card`
- By hand: swipe through the cards on a phone, with and without reduced motion
