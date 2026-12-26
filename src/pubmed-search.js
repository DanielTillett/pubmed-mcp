import { createRequire } from 'node:module';
import axios from 'axios';
import xml2js from 'xml2js';

const { version } = createRequire(import.meta.url)('../package.json');
const base = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';

async function request(endpoint, params) {
  const { data } = await axios.get(base + endpoint, {
    params: { db: 'pubmed', retmode: 'xml', ...params },
    timeout: 30000,
    headers: { 'User-Agent': `PubMed-MCP-Server/${version}` }
  });
  const result = await xml2js.parseStringPromise(data, {
    explicitChildren: true, preserveChildrenOrder: true, charsAsChildren: true,
    includeWhiteChars: true
  });
  const error = result?.eSearchResult?.ERROR ||
    result?.PubmedArticleSet?.ERROR || result?.ERROR || result?.eFetchResult?.ERROR;
  if (error) throw new Error('PubMed rejected the request: ' + JSON.stringify(error));
  return result;
}

// Preserve text on either side of inline markup, including superscripts.
function text(node) {
  if (typeof node === 'string') return node;
  return node?.$$?.map(text).join('') ?? node?._ ?? '';
}

async function searchPubMed(term, limit, unmatched) {
  if (typeof term !== 'string' || !term.trim()) throw new Error('A search term is required');
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
    throw new Error('num_results must be an integer from 1 to 200');
  }
  const { eSearchResult } = await request('esearch.fcgi', { term, retmax: limit });
  for (const entry of eSearchResult?.ErrorList ?? []) {
    for (const field of Object.keys(entry)) {
      if (['$', '$$', '_', '#name'].includes(field)) continue;
      if (field !== 'PhraseNotFound') throw new Error('PubMed rejected part of the query: ' + field);
      unmatched.push(...entry[field].map(text));
    }
  }
  const ids = eSearchResult?.IdList?.[0]?.Id?.map(text) ?? [];
  if (!ids.length && text(eSearchResult?.Count?.[0]) !== '0') {
    throw new Error('Invalid PubMed search response');
  }
  const count = text(eSearchResult?.Count?.[0]);
  if ((count && (!/^\d+$/.test(count) || ids.length !== Math.min(Number(count), limit))) ||
      new Set(ids).size !== ids.length) throw new Error('Incomplete PubMed result page');
  return ids.length ? fetchArticles(ids.slice(0, limit)) : [];
}

async function fetchArticles(ids) {
  if (ids.some(id => !/^[1-9]\d*$/.test(id))) throw new Error('Invalid PMID');
  const { PubmedArticleSet } = await request('efetch.fcgi', { id: ids.join(',') });
  const articles = new Map();
  for (const article of PubmedArticleSet?.PubmedArticle ?? []) {
    const pmid = text(article.MedlineCitation?.[0]?.PMID?.[0]);
    articles.set(pmid, parseArticle(article, pmid));
  }
  for (const article of PubmedArticleSet?.PubmedBookArticle ?? []) {
    const document = article.BookDocument?.[0];
    const pmid = text(document?.PMID?.[0]);
    if (pmid) articles.set(pmid, parseArticle(article, pmid));
  }
  return ids.map(id => {
    if (!articles.has(id)) throw new Error('No article metadata returned for PMID ' + id);
    return articles.get(id);
  });
}

function parseArticle(article, pmid) {
  const medlineCitation = article.MedlineCitation?.[0];
  const document = article.BookDocument?.[0];
  const book = document?.Book?.[0];
  const record = medlineCitation?.Article?.[0] ?? document;
  const pubmedData = article.PubmedData?.[0] ?? article.PubmedBookData?.[0];
  const title = text(record?.ArticleTitle?.[0]) || text(book?.BookTitle?.[0]) || 'No title available';
  const journal = text(record?.Journal?.[0]?.Title?.[0]) || text(book?.BookTitle?.[0]) || 'Unknown journal';
  const authors = [];
  const authorList = record?.AuthorList?.[0]?.Author ?? book?.AuthorList?.[0]?.Author;
  if (authorList) {
    for (const author of authorList) {
      const lastName = text(author.LastName?.[0]) || '';
      const foreName = text(author.ForeName?.[0]) || '';
      if (author.CollectiveName?.[0]) {
        authors.push(text(author.CollectiveName[0]));
      } else if (lastName) {
        authors.push([lastName, foreName].filter(Boolean).join(', '));
      }
    }
  }

  let publicationDate = 'Unknown date';
  const pubDate = record?.Journal?.[0]?.JournalIssue?.[0]?.PubDate?.[0] ?? book?.PubDate?.[0];
  if (pubDate) {
    const year = text(pubDate.Year?.[0]) || '';
    const month = text(pubDate.Month?.[0]) || '';
    const day = text(pubDate.Day?.[0]) || '';
    publicationDate = [year, month, day].filter(Boolean).join('-') || text(pubDate.MedlineDate?.[0]) || publicationDate;
  }

  const abstractTexts = record?.Abstract?.[0]?.AbstractText;
  const abstract = (abstractTexts ?? []).map(text).join(' ');

  let doi = '';
  const articleIds = pubmedData?.ArticleIdList?.[0]?.ArticleId ?? document?.ArticleIdList?.[0]?.ArticleId;
  if (articleIds) {
    for (const id of articleIds) {
      if (id.$ && id.$.IdType === 'doi') {
        doi = id._;
        break;
      }
    }
  }

  let pmcid = '';
  if (articleIds) {
    for (const id of articleIds) {
      if (id.$ && id.$.IdType === 'pmc') {
        pmcid = id._;
        break;
      }
    }
  }

  const meshTerms = [];
  const meshHeadingList = medlineCitation?.MeshHeadingList?.[0]?.MeshHeading;
  if (meshHeadingList) {
    for (const heading of meshHeadingList) {
      const descriptorName = heading.DescriptorName?.[0]?._;
      if (descriptorName) {
        meshTerms.push(descriptorName);
      }
    }
  }

  const keywords = [];
  const keywordList = medlineCitation?.KeywordList?.[0]?.Keyword;
  if (keywordList) {
    for (const keyword of keywordList) {
      if (typeof keyword === 'string') {
        keywords.push(keyword);
      } else if (keyword._) {
        keywords.push(keyword._);
      }
    }
  }

  return {
    pmid,
    title,
    authors,
    journal,
    publication_date: publicationDate,
    abstract,
    doi,
    pmcid,
    keywords,
    mesh_terms: meshTerms,
    url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`
  };
}

async function searchKeywords(keywords, numResults = 10, unmatched = []) {
  return searchPubMed(keywords, numResults, unmatched);
}

async function searchAdvanced(params, unmatched = []) {
  let searchTerm = '';

  const terms = [];

  if (params.term) terms.push('(' + params.term + ')');
  for (const date of [params.start_date, params.end_date]) {
    if (date === undefined) continue;
    const iso = typeof date === 'string' ? date.replaceAll('/', '-') : '';
    if (!/^\d{4}([/-])\d{2}\1\d{2}$/.test(date) || !Number.isFinite(Date.parse(iso)) ||
        new Date(iso).toISOString().slice(0, 10) !== iso) throw new Error('Expected YYYY/MM/DD');
  }
  const start = params.start_date?.replaceAll('-', '/');
  const end = params.end_date?.replaceAll('-', '/');
  if (start > end) throw new Error('Invalid publication date range');
  if (params.title) terms.push(`${params.title}[Title]`);
  if (params.author) terms.push(`${params.author}[Author]`);
  if (params.journal) terms.push(`${params.journal}[Journal]`);

  if (start && end) {
    terms.push(`${start}:${end}[Date - Publication]`);
  } else if (start) {
    terms.push(`${start}:3000[Date - Publication]`);
  } else if (end) {
    terms.push(`1800:${end}[Date - Publication]`);
  }

  searchTerm = terms.join(' AND ');

  if (!searchTerm) {
    throw new Error('At least one search parameter is required');
  }

  return searchPubMed(searchTerm, params.num_results ?? 10, unmatched);
}

async function getArticleMetadata(pmid) {
  if (typeof pmid !== 'string' && !Number.isSafeInteger(pmid)) throw new Error('Invalid PMID');
  const [article] = await fetchArticles([String(pmid)]);
  return article;
}

async function downloadFullTextPdf(pmid) {
  const metadata = await getArticleMetadata(pmid);
  if (metadata?.pmcid) {
    return {
      pdf_url: `https://www.ncbi.nlm.nih.gov/pmc/articles/${metadata.pmcid}/pdf/`,
      message: `PDF may be available at PMC: ${metadata.pmcid}`
    };
  }

  return {
    message: `PDF not directly available for PMID ${pmid}. Check publisher website.`
  };
}

export {
  searchKeywords,
  searchAdvanced,
  getArticleMetadata,
  downloadFullTextPdf
};
