# Grades.com Reviews for Tronbyt and Tidbyt displays

A [Pixlet](https://github.com/tronbyt/pixlet) app that shows a business's star rating, review count, the number of reviews that need a reply and the newest review from [Grades.com](https://www.grades.com) on a 64x32 LED display running [Tronbyt](https://github.com/tronbyt/server) (including Tidbyt devices moved to a Tronbyt server).

![Grades.com Reviews on a 64x32 display, sample data](docs/preview.png)

_Sample data, drawn by `pixlet render` from the app with no API key. It is not a photo of a display._

## What it shows

- **Top line:** the business name (scrolls when long).
- **Rating:** the average star rating, with gold stars to the nearest half star.
- **Count:** total reviews, and how many need a reply (optional).
- **Bottom line:** the newest review, scrolling: stars out of 5, the reviewer and the start of the text (optional).

Without an API key the app shows sample data and says so: the top line reads `SAMPLE DATA` and the scrolling review starts with `SAMPLE`.

The app is read-only. It never posts, replies or contacts anyone.

## Install

The app is offered to the Tronbyt community app list ([tronbyt/apps](https://github.com/tronbyt/apps)) as `gradesreviews`. Until it is listed there, add it to your Tronbyt server as a custom app:

1. Download [`apps/gradesreviews/grades_reviews.star`](apps/gradesreviews/grades_reviews.star).
2. Upload it to your Tronbyt server (or add this repository as a custom apps repo).
3. Create a Grades.com API key with the `companies:read` and `reviews:read` scopes in the dashboard under **Reviews MCP**: <https://my.grades.com/connect>.
4. In the app settings, paste the key into **Grades.com API key** (a secret field) and pick the business from **Business**.

## Settings

| Setting | Default | What it does |
|:-|:-|:-|
| Grades.com API key | empty | Read-only key. Empty = sample data. |
| Business | first business | Picker filled from the businesses on the key. |
| Reviews to reply to | on | Show how many reviews need a reply. |
| Newest review | on | Scroll the newest review along the bottom. |

## How it uses the Grades.com Reviews API

Each render makes at most four requests to `https://app.grades.com/api/v1`, all cached with Pixlet's `http.get(ttl_seconds=...)`:

| Request | Cached for |
|:-|:-|
| `GET /companies?limit=100` | 1 hour |
| `GET /companies/{uuid}/stats` | 10 minutes |
| `GET /companies/{uuid}/reviews?needs_reply=true&limit=1&include_total_quantity=true` | 10 minutes |
| `GET /companies/{uuid}/reviews?limit=1` | 10 minutes |

The full API is described at <https://app.grades.com/openapi.json>.

## Errors

The app shows a short message instead of the reviews when the key is not accepted (401), lacks a scope (403), the business is not found (404), Grades.com is busy (429) or has a problem, or there are no businesses on the key.

## Development

You need [Pixlet](https://github.com/tronbyt/pixlet/releases) (the same version as `tronbyt/apps`, currently v0.55.1) and Node.js 18 or later.

```bash
pixlet check apps/gradesreviews
pixlet lint apps/gradesreviews/grades_reviews.star
pixlet render apps/gradesreviews/grades_reviews.star            # sample data
pixlet render -z 9 apps/gradesreviews/grades_reviews.star -o apps/gradesreviews/gradesreviews.webp
node test/run_tests.mjs [path-to-pixlet]
```

`test/run_tests.mjs` runs the app with Pixlet against a local fake Grades.com API on `127.0.0.1`, so no key and no network are needed. It covers the parsing and formatting helpers, the four requests and their headers, the business picker, both toggles, and the error answers (401, 403, 404, 429, 500, unreadable JSON, no businesses, unknown business). CI runs the same checks on every push.

The app has been tested with mocked HTTP and `pixlet render` only. It has not yet been run on a physical display or against the live Grades.com API.

## Related

- [Grades.com Reviews API](https://app.grades.com/openapi.json)
- [Grades.com Reviews MCP](https://github.com/smart-sites/grades-reviews-mcp)
- Support: support@grades.com

## License

MIT
