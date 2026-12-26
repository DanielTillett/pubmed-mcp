import axios from 'axios';

axios.defaults.adapter = async ({ url, params }) => {
  if (url.endsWith('esearch.fcgi')) {
    if (params.term.startsWith('field-')) {
      const count = params.term.endsWith('1') ? 1 : 0;
      return { data: `<eSearchResult><Count>${count}</Count>
        <ErrorList><FieldNotFound>bad</FieldNotFound></ErrorList>
        <IdList>${count ? '<Id>1</Id>' : ''}</IdList></eSearchResult>` };
    }
    if (params.term === 'mixed') {
      return { data: '<eSearchResult><ErrorList><PhraseNotFound>term</PhraseNotFound></ErrorList>' +
        '<IdList><Id>3</Id><Id>1</Id></IdList></eSearchResult>' };
    }
    if (params.term === 'offline') throw new Error('offline');
    if (params.term === 'invalid') return { data: '<eSearchResult><ERROR>bad query</ERROR></eSearchResult>' };
    if (params.term === 'empty') return { data: '<eSearchResult><Count>0</Count></eSearchResult>' };
    if (params.retmax !== 2) throw new Error('Wrong limit');
    return { data: '<eSearchResult><IdList><Id>2</Id><Id>1</Id></IdList></eSearchResult>' };
  }
  if (params.id === '3,1') {
    return { data: '<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>1</PMID>' +
      '<Article><ArticleTitle>Article</ArticleTitle></Article></MedlineCitation></PubmedArticle>' +
      '<PubmedBookArticle><BookDocument><PMID>3</PMID><ArticleTitle>Chapter</ArticleTitle>' +
      '<Book><BookTitle>Collected Works</BookTitle><PubDate><Year>2024</Year></PubDate></Book>' +
      '</BookDocument></PubmedBookArticle></PubmedArticleSet>' };
  }
  if (params.id !== '2,1') throw new Error('Expected a single batch');
  return { data: '<PubmedArticleSet>' + [1, 2].map(id => `<PubmedArticle>
    <MedlineCitation><PMID>${id}</PMID><Article>
      <ArticleTitle>Text <i>in</i> order</ArticleTitle>
      <Journal><Title>Journal</Title><JournalIssue><PubDate><Year>2025</Year></PubDate></JournalIssue></Journal>
      <AuthorList><Author><LastName>Smith</LastName><ForeName>Jo</ForeName></Author></AuthorList>
      <Abstract><AbstractText Label="Background">One <b>two</b> three</AbstractText></Abstract>
    </Article></MedlineCitation>
  </PubmedArticle>`).join('') + '</PubmedArticleSet>' };
};
