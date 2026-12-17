# Local Weather

A small web app that shows the weather outlook for Atascadero, CA by default, or for any U.S. location the user selects.

## Language

**Selected Location**:
The U.S. location whose weather the app is currently showing, chosen via the location selector (typeahead search or ZIP code) and carried in the `?lat=&lon=&name=` query parameters. When none is selected, the app falls back to Atascadero, CA.
_Avoid_: Chosen place, picked location

**Location Selector**:
The search box and ZIP code input on the main page that let the user pick a **Selected Location**.
_Avoid_: Search widget, location picker

**Forecast**:
The ten-day, day-by-day weather outlook for the **Selected Location** that the app renders.
_Avoid_: Weather, prediction, outlook

**Conditions**:
The categorical sky state of a day (e.g. clear, partly cloudy, rain), derived from a WMO weather code and rendered as an icon.
_Avoid_: Weather type, icon type

**Current Conditions**:
The observed weather right now — temperature and sky state — shown in the hero section above the **Forecast**.
_Avoid_: Now, live weather

**Selected Day**:
The **Forecast** day whose detail the hero is currently showing, chosen via the `?day=` query parameter. When no day is selected, the hero shows **Current Conditions**.
_Avoid_: Active day, clicked day

**Day Detail**:
The extra information shown for the **Selected Day** in the hero: hourly temperatures, hourly precipitation probability, and sunrise/sunset times.
_Avoid_: Expanded view, day info

**Hourly Forecast**:
The hour-by-hour temperature and precipitation probability within a single day, shown only for the **Selected Day**.
_Avoid_: Hourly weather, hourly outlook