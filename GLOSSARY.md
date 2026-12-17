# Local Weather

A small web app that shows the weather outlook for Atascadero, CA.

## Language

**Forecast**:
The ten-day, day-by-day weather outlook for Atascadero that the app renders.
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