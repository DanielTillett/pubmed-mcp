# PubMed MCP server

Search indexed publications and retrieve article metadata by PubMed ID.

A PMID identifies a citation. Access to the citation does not guarantee access to a PDF.

## Connect a client

Use Node.js 26 or later. Run these commands in the repository directory.

```sh
npm ci
npm test
```

Replace `/absolute/path/to` with the directory that contains your checkout. Add this entry to your client’s Model Context Protocol (MCP) configuration. The client starts the server over standard input and output.

```json
{
  "mcpServers": {
    "pubmed": {
      "command": "node",
      "args": [
        "/absolute/path/to/pubmed-mcp/build/index.js"
      ]
    }
  }
}
```

## Try a request

Select `pubmed_articles` in your MCP client. Pass this JSON as the tool arguments.

```json
{
  "method": "search_keywords",
  "keywords": "migraine",
  "num_results": 1
}
```

## Use with BioClaw

Set `PUBMED_MCP_SERVER_PATH` in BioClaw’s `.env` to the absolute path of this checkout. Run `npm run test:literature` from BioClaw to check the [whole suite](https://github.com/DanielTillett/bioclaw/blob/main/docs/servers.md). Prepare the other servers in the suite first.

## Operation reference

The server exposes 1 tool and 4 operations.

### `pubmed_articles`

Pass one of these values in `method`. Use `tools/list` to check the input schema. Each row shows the other fields in one example request. A dash means the example used only `method`.

| Method | Example fields |
| --- | --- |
| `search_keywords` | `keywords`, `num_results` |
| `search_advanced` | `term`, `num_results` |
| `get_article_metadata` | `pmid` |
| `get_article_pdf` | `pmid` |

## API reference

The server provides a single unified tool `pubmed_articles` with four methods:

### 1. Search Keywords (`search_keywords`)

Search PubMed using keywords and natural language queries.

**Parameters:**
- `method`: `"search_keywords"`
- `keywords` (required): Search query string
- `num_results` (optional): Number of results (1-100, default: 10)

**Example:**
```json
{
  "method": "search_keywords",
  "keywords": "CRISPR gene editing cancer therapy",
  "num_results": 5
}
```

### 2. Advanced Search (`search_advanced`)

Perform filtered searches with specific criteria.

**Parameters:**
- `method`: `"search_advanced"`
- `term` (optional): General search term
- `title` (optional): Search in article titles
- `author` (optional): Author name(s)
- `journal` (optional): Journal name or abbreviation
- `start_date` (optional): Start date (YYYY/MM/DD format)
- `end_date` (optional): End date (YYYY/MM/DD format)
- `num_results` (optional): Number of results (1-100, default: 10)

**Example:**
```json
{
  "method": "search_advanced",
  "author": "Smith J",
  "journal": "Nature",
  "start_date": "2023/01/01",
  "end_date": "2024/12/31",
  "num_results": 10
}
```

### 3. Get Article Metadata (`get_article_metadata`)

Retrieve detailed metadata for a specific article.

**Parameters:**
- `method`: `"get_article_metadata"`
- `pmid` (required): PubMed ID (string or integer)

**Example:**
```json
{
  "method": "get_article_metadata",
  "pmid": "12345678"
}
```

### 4. Download PDF (`get_article_pdf`)

Attempt to access the full-text PDF of an article.

**Parameters:**
- `method`: `"get_article_pdf"`
- `pmid` (required): PubMed ID (string or integer)

**Example:**
```json
{
  "method": "get_article_pdf",
  "pmid": "12345678"
}
```

## Response format

All methods return detailed article information including:

```json
{
  "pmid": "12345678",
  "title": "Article Title",
  "authors": ["Smith, John", "Doe, Jane"],
  "journal": "Nature Medicine",
  "publication_date": "2024-03-15",
  "abstract": "Article abstract...",
  "doi": "10.1038/s41591-024-12345-6",
  "pmcid": "PMC1234567",
  "keywords": ["keyword1", "keyword2"],
  "mesh_terms": ["MeSH Term 1", "MeSH Term 2"],
  "url": "https://pubmed.ncbi.nlm.nih.gov/12345678/"
}
```

## Search tips

### Keyword Search Best Practices

- Use medical terminology and standardized terms when possible
- Combine multiple concepts: `"diabetes AND insulin AND therapy"`
- Use wildcards for variations: `"cardi*"` (matches cardiac, cardiology, etc.)
- Include drug names, disease names, and intervention types

### Advanced Search Examples

**Find recent COVID-19 vaccine studies:**
```json
{
  "method": "search_advanced",
  "term": "COVID-19 vaccine",
  "start_date": "2023/01/01",
  "num_results": 20
}
```

**Search specific author's work in high-impact journals:**
```json
{
  "method": "search_advanced",
  "author": "Smith JA",
  "journal": "New England Journal of Medicine",
  "start_date": "2020/01/01"
}
```

**Note**: This is an unofficial tool. Please respect PubMed's usage guidelines and rate limits when using this server.
