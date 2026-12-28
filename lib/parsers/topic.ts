import type { CheerioAPI } from 'cheerio';
import { absoluteUrl } from '../scraper';

export function parseTopic($: CheerioAPI) {
  const body = $('[itemprop="articleBody"]').first().clone();
  body.find('br').replaceWith('\n');
  body.find('script,style').remove();
  return {
    title: $('h1').first().text().trim(),
    author: $('[itemprop="author"]').first().text().trim(),
    content: body.text().trim(),
    images: body.find('img[src]').toArray().map(el => absoluteUrl($(el).attr('src')!)),
    links: body.find('a[href^="https://"]').toArray().map(el => ({ title: $(el).text().trim(), url: $(el).attr('href')! })),
    closed: $('#comment.none').text().includes('回复不能'),
    comments: $('div.post').toArray().map((el, index) => {
      const row = $(el);
      const content = row.find('.content').first().clone();
      content.find('br').replaceWith('\n');
      const meta = row.find('.meta').first().clone();
      const author = meta.find('.psnnode').first().text().trim();
      meta.find('a,form,.r').remove();
      return { id: String(index), author, content: content.text().trim(), meta: meta.text().trim().replace(/\s+/g, ' ') };
    }).filter(item => item.author),
    pages: $('.page a[href], .pagination a[href]').toArray().map(el => ({ label: $(el).text().trim(), href: $(el).attr('href')! })),
  };
}
