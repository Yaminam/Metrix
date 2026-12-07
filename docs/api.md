# MentionIndex read API (v1)

Read-only access to a workspace's AI visibility data, for Looker Studio, spreadsheets, BI tools or your
own dashboards. Available on paid plans.

## Authentication

A workspace owner or admin creates a key in **Workspace settings → API access**. The key is shown once;
only its hash is stored. Send it on every request:

```
Authorization: Bearer vos_...
```

A key can read only its own workspace. Revoke a key in the same place; it stops working immediately.

- 401: missing, unknown or revoked key
- 403: workspace not on a paid plan, or suspended
- 404: brand not found (or not in your workspace)
- 429: more than 600 requests an hour for the key

Responses are JSON: `{ "data": ... }` on success, `{ "error": "..." }` otherwise. Nothing is cached.

## Definitions

These match the app everywhere:

- **visibility_pct**: % of analysed AI answers that mention the brand.
- **share_of_voice_pct**: the brand's share of all brand mentions (brand + tracked competitors).
- **rank**: the brand's position among brands by share of voice (null until it is mentioned).
- **avg_position**: average position of the brand in answers that mention it (1 = named first).

## Endpoints

Base URL: `https://visibilityos.ai/api/v1`

### `GET /brands`
The workspace's brands: `id`, `name`, `domain`, `country`, `created_at`.

### `GET /brands/{brandId}/metrics?window=30`
`window` is 7, 30 (default) or 90 days. Returns `answers_analysed`, `visibility_pct`, `share_of_voice_pct`,
`rank`, `avg_position`, `sentiment`, per-engine `engines[]`, `share_of_voice[]` and `top_sources[]`.

### `GET /brands/{brandId}/prompts?window=30`
Per prompt: `id`, `text`, `visibility_pct`, `answers`, `mentions`, `avg_position`, `sentiment`.

### `GET /brands/{brandId}/runs?limit=20`
Recent runs (`limit` 1-100): `kind`, `trigger` (manual / scheduled / remeasure), `status`, `answers`,
`credits_used`, timestamps, and `changes` (what moved compared with the previous comparable run).

### `GET /brands/{brandId}/actions`
Actions with `status`, `fix_type`, `prompt_ids`, `shipped_at` and `result`
(`before_pct`, `after_pct`, `delta_points`, `after_days`) once a re-measure has finished.

## Example

```bash
curl -H "Authorization: Bearer $VOS_KEY" "https://visibilityos.ai/api/v1/brands"
curl -H "Authorization: Bearer $VOS_KEY" "https://visibilityos.ai/api/v1/brands/<brandId>/metrics?window=90"
```

## MCP server (AI assistants)

The same data is available to AI assistants that support remote MCP servers (Claude, ChatGPT connectors,
Cursor and others), using the same read-only API key.

- URL: `https://visibilityos.ai/api/mcp` (Streamable HTTP, stateless, JSON responses)
- Header: `Authorization: Bearer vos_...`
- Tools (all read-only): `list_brands`, `get_brand_metrics`, `get_prompt_visibility`, `get_recent_runs`, `get_actions`

Example client configuration:

```json
{
  "mcpServers": {
    "mentionindex": {
      "type": "http",
      "url": "https://visibilityos.ai/api/mcp",
      "headers": { "Authorization": "Bearer vos_..." }
    }
  }
}
```

Anyone holding the key can read the workspace's visibility data through the assistant, so give each tool
or person its own key and revoke keys you no longer use.
