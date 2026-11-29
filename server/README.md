# Glass Weather · WeatherNext 3 server

A small server that reads the real WeatherNext 3 forecast from BigQuery and gives the app what it needs: 15 days of hourly steps with typical, low and high ranges.

## 1. Get access (one-time, about 5–7 business days)
1. Create a free Google Cloud account and a project: https://cloud.google.com/free
2. Submit the WeatherNext Data Request Form with the Google account you use in Cloud Console:
   https://docs.google.com/forms/d/e/1FAIpQLSeCf1JY8G78UDWzbm0ly9kJxfSjUIJT5WyMR_HiNqCm-IHIBg/viewform
3. Once approved, open the WeatherNext 3 BigQuery listing and click **Subscribe**. This links the tables into a dataset in your project (for example `my-weather-app.weathernext_3`):
   https://console.cloud.google.com/bigquery/analytics-hub/discovery/projects/gcp-public-data-weathernext/locations/us/dataExchanges/weathernext_19397e1bcb7/listings/weathernext_3_1a067c1e929

## 2. Deploy (Cloud Shell works, nothing to install)
```
gcloud run deploy glass-weather-api \
  --source . --region us-central1 --allow-unauthenticated \
  --set-env-vars DATASET=my-weather-app.weathernext_3,FAMILY_KEY=pick-a-long-secret
```
Give the Cloud Run service account the **BigQuery Job User** and **BigQuery Data Viewer** roles in your project.

Test it: `https://YOUR-SERVICE-URL/forecast?lat=43.62&lon=-116.2&key=pick-a-long-secret` (without the key it answers "family key needed").

## 3. Connect the app
Tap **Sample data · Connect server** at the bottom of the app, paste your service URL, then the family key.
For family: send them one link, `https://YOUR-SITE/?server=YOUR-SERVICE-URL&key=pick-a-long-secret`. Opening it once saves both on their phone. Only share it with people you know (the WeatherNext terms allow sharing with known people, not the public).

## 4. Optional: Google city search
1. Turn on the Geocoding API and create an API key limited to it: https://developers.google.com/maps/documentation/geocoding/guides-v3/get-api-key (this needs billing on; Google charges per search beyond the free monthly credit).
2. Redeploy with the key: add `--set-env-vars GOOGLE_MAPS_KEY=your-key` (comma-separated alongside `DATASET=...`).
The app's search bar then uses Google first. Without a key it uses the built-in city list plus Open-Meteo's free search.

## Notes
- Each lookup filters on `init_time` and location, so BigQuery only scans a small slice. Results are cached for 30 minutes per 0.1° area to keep costs low.
- It uses the newest 6-hourly run (00/06/12/18 UTC) because those go out to 15 days. Temperature and dew point come from the 5 km station-trained table when available.
- Real-time WeatherNext data falls under Google's experimental terms of use. Show the "not an official forecast" note in the app: https://storage.googleapis.com/weathernext-public/terms-of-use.pdf
- In production, set `ALLOW_ORIGIN` to your site's address instead of `*`.
