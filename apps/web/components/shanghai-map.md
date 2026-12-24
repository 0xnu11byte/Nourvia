# Shanghai city demo

Open /demo/admin/ with the River District zone selected and choose **Shanghai · City demo**. Switch back for the original operations map. Only the street geography and landmark names reflect real places. Stops are near those landmarks for illustration. No affiliation, actual pickup, telemetry, dispatch, live traffic or food availability is implied.

The city background (public/shanghai.webp) is a custom rendering of OpenStreetMap streets, buildings, parks, rail and water. Driving geometries and approximate distances in shanghai.json were computed with OSRM (https://project-osrm.org/) using OpenStreetMap data. These files are served locally. Playback speed is illustrative. No routing API or GPS permission is needed at runtime.

Map data © OpenStreetMap contributors, https://www.openstreetmap.org/copyright
The route data is distributed under ODbL 1.0, https://opendatacommons.org/licenses/odbl/1-0/.
For each [x, y] in shanghai.json, longitude = 121.444 + x / 95000 and latitude = 31.246 - y / 111500.
