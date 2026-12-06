export function sortArticleResults(sources = []) {
  return [...(Array.isArray(sources) ? sources : [])].sort((left, right) => {
    const leftDate = Date.parse(left?.publishedAt || left?.published_date || '');
    const rightDate = Date.parse(right?.publishedAt || right?.published_date || '');
    const leftTime = Number.isFinite(leftDate) ? leftDate : null;
    const rightTime = Number.isFinite(rightDate) ? rightDate : null;
    if (leftTime === null && rightTime === null) return 0;
    if (leftTime === null) return 1;
    if (rightTime === null) return -1;
    return rightTime - leftTime;
  });
}

export function paginateArticleResults(sources = [], page = 1, pageSize = 10) {
  const safePageSize = Math.max(1, Math.trunc(Number(pageSize) || 10));
  const pageCount = Math.max(1, Math.ceil(sources.length / safePageSize));
  const safePage = Math.min(pageCount, Math.max(1, Math.trunc(Number(page) || 1)));
  return {
    page: safePage,
    pageCount,
    items: sources.slice((safePage - 1) * safePageSize, safePage * safePageSize),
  };
}

export function buildGrowthThemeFeed(articles = [], fallbackThemes = []) {
  const datedArticles = sortArticleResults(articles).map((article) => ({
    ...article,
    id: `article:${article.id || article.url}`,
    articleSource: article,
  }));
  return [...datedArticles, ...fallbackThemes.map((theme) => ({ ...theme, articleSource: null }))];
}
