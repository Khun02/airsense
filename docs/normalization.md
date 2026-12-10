# Normalization (Chapter 5)

## Start: one flat table
```
air_log(site_name, location, max_temperature, max_humidity, max_air_quality,
        temperature, humidity, air_quality, source, recorded_at, alert_messages)
```
Problems with it:
- **Update anomaly:** renaming a site or changing its limit means editing thousands of rows.
- **Insert anomaly:** a new site cannot exist until it has a reading.
- **Delete anomaly:** deleting a site's last reading erases the site itself.
- `alert_messages` holds several alerts in one cell.

## 1NF: atomic values, one key
Each cell holds one value, and every row is identified by a primary key. The repeating `alert_messages` becomes its own `alerts` table, one row per alert.

## 2NF: no partial dependencies
The flat table's natural key is (site, time of reading). `location` and the three limits depend only on the **site**, not on the whole key. They move to `sites`, and readings point to it with `site_id`.

## 3NF: no transitive dependencies
An early draft of `alerts` also stored `site_id`. But `alert -> reading -> site`, so the site is already known through `reading_id`. Keeping it would let an alert disagree with its reading. We left it out, and queries get the site with a JOIN (see `database/joins.sql`, query 4).

## Final tables
| Table | Primary key | Every other column depends on |
|---|---|---|
| `sites` | `site_id` | the site: name, location, its three limits |
| `readings` | `reading_id` | the reading: values, source, time, and its photo and classifier result (one photo per reading) |
| `alerts` | `alert_id` | the alert: which reading, which metric, message, acknowledged, created time |

## Deliberate choices
- Limits live on `sites` because each site has exactly one limit per metric. If sites needed several limits per metric, a separate `thresholds` table would be the next step.
- `alerts.message` is a snapshot of the text at that moment, so it stays true even if the site's limit is edited later. It is a log entry, not derived data.
- `source` is an `ENUM` because it has two fixed values, so a lookup table would add a JOIN for no benefit.
