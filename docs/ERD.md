# AirSense ERD (Chapter 2)

![ERD](ERD.png)

Same design in text form (renders on GitHub):

```mermaid
erDiagram
    SITES ||--o{ READINGS : "has"
    READINGS ||--o{ ALERTS : "triggers"
    SITES {
        int site_id PK
        varchar site_name UK
        varchar location
        decimal max_temperature
        decimal max_humidity
        int max_air_quality
    }
    READINGS {
        int reading_id PK
        int site_id FK
        decimal temperature
        decimal humidity
        int air_quality
        enum source "device | manual"
        datetime recorded_at
        varchar photo_path
        varchar sky_label
        decimal sky_confidence
        varchar notes
    }
    ALERTS {
        int alert_id PK
        int reading_id FK
        enum metric "temperature | humidity | air_quality"
        varchar message
        tinyint acknowledged
        timestamp created_at
    }
```

## Changes from the preliminary ERD
- Same three tables, same names and relationships.
- `readings.source` has two values, `device` and `manual`. A simulated sensor is still a "device": it sends the same HTTP request a real one would.
- Added when the features were built: `photo_path` (Chapter 9), `sky_label` and `sky_confidence` (Chapter 12, Teachable Machine), `notes`, and `alerts.acknowledged`.
- Data types and `ON DELETE CASCADE` are now defined (see `database/schema.sql`).
