import type { CheerioAPI } from 'cheerio';

export interface HomeLink {
  title: string;
  url: string;
}

export interface HomeGame extends HomeLink {
  image: string;
  heat: string;
}

export interface HomePost extends HomeLink {
  image: string;
  author: string;
  authorUrl: string;
  timestamp: string;
  category: string;
  replies: string;
  game: string;
  score: string;
}

export interface HomeData {
  games: HomeGame[];
  channels: HomeLink[];
  topics: HomePost[];
  tips: HomePost[];
  reviews: HomePost[];
}

// Only keep web links. Missing images should render a placeholder, not the homepage.
function webUrl(value = ''): string {
  if (!value.trim()) return '';
  try {
    const url = new URL(value, 'https://www.psnine.com');
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

export function parseHome($: CheerioAPI): HomeData {
  const clean = (value: string) => value.replace(/\s+/g, ' ').trim();
  const games: HomeGame[] = [];
  $('.hot-wall .hot-item').each((_, el) => {
    const item = $(el);
    const title = clean(item.find('.name').text());
    const url = webUrl(item.attr('href'));
    if (title && url) games.push({
      title, url,
      image: webUrl(item.find('img').attr('src')),
      heat: clean(item.find('.heat').text()),
    });
  });

  const channels: HomeLink[] = [];
  $('.channels a').each((_, el) => {
    const item = $(el);
    const title = clean(item.find('.name').text() || item.text());
    const url = webUrl(item.attr('href'));
    if (title && url) channels.push({ title, url });
  });

  function posts(selector: string, topic = false): HomePost[] {
    const result: HomePost[] = [];
    $(selector).each((_, el) => {
      const item = $(el);
      const link = item.find(topic ? '.topic-main .title a' : '.body .text a').first();
      const title = clean(link.text());
      const url = webUrl(link.attr('href'));
      if (!title || !url) return;
      const meta = item.find('.meta');
      const author = meta.find('a[href*="/psnid/"]').first();
      const timestamp = meta.children('span').filter((_, span) => {
        const node = $(span);
        return !node.find('a').length && !node.is('.game, .stars, .trophy-ico, .replies');
      }).first();
      result.push({
        title, url,
        image: webUrl(item.find(topic ? 'img.avatar' : 'img.cover').attr('src')),
        author: clean(author.text()),
        authorUrl: webUrl(author.attr('href')),
        timestamp: clean(timestamp.text()),
        category: clean(item.find('.tag').text()),
        replies: clean(item.find('.replies').text()),
        game: clean(meta.find('.game').text()),
        score: clean(meta.find('.score').text()),
      });
    });
    return result;
  }

  const data = { games, channels, topics: posts('.topic-row', true), tips: posts('.tip-item'), reviews: posts('.review-item') };
  if (!data.games.length && !data.topics.length && !data.tips.length && !data.reviews.length) {
    throw new Error('暂时无法读取首页内容，请稍后重试');
  }
  return data;
}
