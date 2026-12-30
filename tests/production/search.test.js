import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { CONFIG } from '../../src/utils/gameConfig.js'
import { GameState } from '../../src/utils/gameEngine.js'

const site = 'https://tetrisgame-fawn.vercel.app'
const dist = new URL('../../dist/', import.meta.url)
const read = path => readFile(new URL(path, dist), 'utf8')
const publicPages = ['index.html', 'how-to-play.html', 'tetris-tips.html']

test('게임 전용 모듈만 첫 HTML에서 한 번씩 미리 읽고 장기 캐시 경로는 해시 파일로 한정한다', async () => {
  const assets = await readdir(new URL('assets/', dist))
  const home = (await read('index.html')).split('</head>')[0]
  for (const asset of assets) assert.match(asset, /-[\w-]{8,}\.\w+$/)
  for (const name of ['phaser', 'gameClassesFull']) {
    const file = assets.find(asset => asset.startsWith(name + '-') && asset.endsWith('.js'))
    assert.ok(file, name)
    assert.equal(home.split(`rel="modulepreload" crossorigin href="/assets/${file}"`).length - 1, 1)
  }
  assert.match(home, /id="game-fonts"[^>]+media="print"/)
  const config = JSON.parse(await read('../vercel.json'))
  const immutable = config.headers.filter(rule => rule.headers.some(h => h.value.includes('immutable')))
  assert.deepEqual(immutable.map(rule => rule.source), ['/assets/:path*'])
})

test('게임과 두 가이드의 구조화 데이터가 같은 게임을 가리킨다', async () => {
  const graph = async page => JSON.parse((await read(page)).match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph']
  const game = (await graph('index.html')).find(node => node['@type'].includes('VideoGame'))
  assert.equal(game['@id'], site + '/#game')
  assert.equal(game.isAccessibleForFree, true)
  assert.deepEqual(game.offers, { '@type': 'Offer', price: 0, priceCurrency: 'KRW' })
  for (const page of publicPages.slice(1)) {
    const article = (await graph(page)).find(node => node['@type'] === 'Article')
    assert.equal(article.about['@id'], game['@id'])
    assert.doesNotMatch(await read(page), /rel="modulepreload"/)
  }
})

test('RSS keeps guide publication dates stable and reports the latest content change', async () => {
  const rss = await read('rss.xml')
  const items = [...rss.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(match => match[1])
  assert.equal(items.length, 2)
  const modified = []
  for (const [index, page] of publicPages.slice(1).entries()) {
    const html = await read(page)
    const article = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(node => node['@type'] === 'Article')
    modified.push(article.dateModified)
    assert.ok(article.datePublished <= article.dateModified)
    assert.ok(items[index].includes('<link>' + site + '/' + page + '</link>'))
    assert.ok(items[index].includes('<pubDate>' + new Date(article.datePublished + 'T00:00:00+09:00').toUTCString() + '</pubDate>'))
    for (const [, heading] of html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)) {
      assert.ok(items[index].includes(heading), 'missing full guide section: ' + heading)
    }
    assert.doesNotMatch(items[index], /(?:href|src)="(?:\/|#)/)
  }
  assert.ok(rss.includes('<lastBuildDate>' + new Date(modified.sort().at(-1) + 'T00:00:00+09:00').toUTCString() + '</lastBuildDate>'))
  for (const page of publicPages) {
    assert.ok((await read(page)).split('</head>')[0].includes('href="' + site + '/rss.xml"'))
  }
})

test('guide schemas agree with visible headings, breadcrumbs and modification dates', async () => {
  const sitemap = await read('sitemap.xml')
  for (const page of publicPages.slice(1)) {
    const html = await read(page)
    const head = html.split('</head>')[0]
    const url = site + '/' + page
    const graph = JSON.parse(head.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph']
    const article = graph.find(node => node['@type'] === 'Article')
    const breadcrumbs = graph.find(node => node['@type'] === 'BreadcrumbList').itemListElement
    assert.equal(article.headline, html.match(/<h1>([^<]+)<\/h1>/)[1])
    assert.equal(article.description, head.match(/<meta name="description" content="([^"]+)"/)[1])
    assert.equal(article.url, url)
    assert.equal(article.mainEntityOfPage, url)
    assert.equal(breadcrumbs[0].item, site + '/')
    assert.equal(breadcrumbs[1].item, url)
    assert.ok(html.includes('aria-current="page">' + breadcrumbs[1].name + '</li>'))
    assert.ok(html.includes('<time datetime="' + article.dateModified + '">'))
    const entry = sitemap.match(new RegExp('<loc>' + url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '</loc>\\s*<lastmod>([^<]+)</lastmod>'))
    assert.equal(entry?.[1], article.dateModified)
  }
})

test('guide navigation resolves to real pages and section anchors in the build', async () => {
  for (const page of publicPages.slice(1)) {
    const html = await read(page)
    for (const [, href] of html.matchAll(/<a[^>]+href="([^"]+)"/g)) {
      const url = new URL(href, site + '/' + page)
      if (url.origin !== site) continue
      const target = await read(url.pathname.slice(1) || 'index.html')
      if (url.hash) assert.ok(target.includes('id="' + url.hash.slice(1) + '"'), page + ': ' + href)
    }
  }
})

test('the production homepage serves its game title and guide link before JavaScript runs', async () => {
  const home = await read('index.html')
  const main = home.match(/<main id="root">([\s\S]*?)<\/main>/)?.[1]
  assert.ok(main, 'missing pre-rendered game')
  assert.match(main, /<h1[^>]*>[\s\S]*?테트리스[\s\S]*?<\/h1>/)
  // The dialog is closed on first load. Both guides must also be reachable outside it.
  const visible = main.replace(/<dialog\b[\s\S]*?<\/dialog>/g, '')
  for (const href of ['/how-to-play.html', '/tetris-tips.html', '#play-guide']) {
    assert.ok(visible.includes('href="' + href + '"'), href)
  }
  assert.ok(!home.includes('<!--app-html-->'))
})

test('the search site name matches the home metadata and supplies a hostname fallback', async () => {
  const home = await read('index.html')
  const json = home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1]
  assert.ok(json, 'missing structured data')
  const website = JSON.parse(json)['@graph'].find(node => node['@type'] === 'WebSite')
  assert.equal(website?.url, site + '/')
  assert.ok(website.alternateName.includes(new URL(site).hostname))
  assert.ok(home.includes('<meta property="og:site_name" content="' + website.name + '">'))
})

test('the game links to a static mobile guide with its control image', async () => {
  const home = await read('index.html')
  const guide = await read('how-to-play.html')
  assert.ok(home.includes('href="/how-to-play.html#mobile-controls"'))
  assert.match(guide, /<h2 id="mobile-controls">/)
  assert.ok(guide.includes('src="/mobile-controls.webp"'))
  const image = await readFile(new URL('mobile-controls.webp', dist))
  assert.equal(image.toString('ascii', 0, 4), 'RIFF')
  assert.equal(image.toString('ascii', 8, 12), 'WEBP')
})

test('the sitemap and canonical URLs point to every public page', async () => {
  const xml = await read('sitemap.xml')
  assert.ok((await read('robots.txt')).includes('Sitemap: ' + site + '/sitemap.xml'))
  const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1])
  assert.deepEqual(locations, publicPages.map(page => site + '/' + (page === 'index.html' ? '' : page)))
  for (const url of locations) {
    const html = await read(new URL(url).pathname.slice(1) || 'index.html')
    assert.ok(html.includes('<link rel="canonical" href="' + url + '">'))
    assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1)
    assert.doesNotMatch(html, /<meta[^>]+content="[^"]*noindex/i)
  }
})

test('all public pages advertise the square PNG favicon in the production build', async () => {
  for (const page of publicPages) {
    const head = (await read(page)).split('</head>')[0]
    const links = head.match(/<link\b[^>]*>/g) ?? []
    assert.ok(links.some(link => link.includes('rel="icon"') && link.includes('href="/favicon.png"')), page)
  }

  const png = await readFile(new URL('favicon.png', dist))
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
  assert.equal(png.readUInt32BE(16), 192, 'PNG width')
  assert.equal(png.readUInt32BE(20), 192, 'PNG height')
  const ico = await readFile(new URL('favicon.ico', dist))
  assert.equal(ico.readUInt16LE(2), 1, 'ICO file type')
  assert.ok(ico.readUInt16LE(4) > 0, 'ICO has at least one image')
})

test('the guide links back to the game and publishes its actual base scores', async () => {
  const guide = await read('how-to-play.html')
  assert.match(guide, /<a[^>]+href="\/"/)
  for (const [lines, score] of Object.entries(CONFIG.SCORES)) {
    assert.ok(guide.includes(lines + '줄</th><td>' + score.toLocaleString('ko-KR') + '점</td>'))
  }
})

test('the beginner guide is linked in static HTML and its scoring example matches the game', async () => {
  const home = await read('index.html')
  const controls = await read('how-to-play.html')
  const tips = await read('tetris-tips.html')
  assert.ok(home.includes('href="/tetris-tips.html"'))
  assert.ok(controls.includes('href="/tetris-tips.html#four-lines"'))
  assert.ok(tips.includes('id="four-lines"'))
  assert.ok(tips.includes('href="/how-to-play.html#scores"') && controls.includes('id="scores"'))

  const game = new GameState()
  game.handleLineClear(4)
  const firstScore = game.score
  game.hardDrop() // A piece on the empty board resets the combo without clearing a line.
  game.handleLineClear(4)
  const secondScore = (game.score - firstScore).toLocaleString('ko-KR')
  assert.ok(tips.includes('<strong>' + secondScore + '점</strong>'))
  const previousScore = game.score
  game.handleLineClear(4)
  const comboScore = (game.score - previousScore).toLocaleString('ko-KR')
  assert.ok(tips.includes('<strong>' + comboScore + '점</strong>'))
})

test('게임 설명과 연결된 공략, 수정일이 배포 HTML 및 사이트맵과 일치한다', async () => {
  const home = await read('index.html')
  const graph = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph']
  const game = graph(home).find(node => node['@type'].includes('VideoGame'))
  assert.equal(game.mainEntityOfPage, site + '/')
  assert.equal(game.description, home.match(/<meta name="description" content="([^"]+)"/)[1])
  assert.equal(game.description, home.match(/<meta property="og:description" content="([^"]+)"/)[1])
  assert.equal(game.dateModified, (await read('sitemap.xml')).match(/<lastmod>([^<]+)<\/lastmod>/)[1])
  const guides = await Promise.all(publicPages.slice(1).map(async page =>
    graph(await read(page)).find(node => node['@type'] === 'Article')['@id']))
  assert.deepEqual(game.subjectOf.map(item => item['@id']), guides)
})

test('네 줄 사이에 한 줄을 지우면 콤보만 유지되는 예시가 실제 점수와 일치한다', async () => {
  const game = new GameState()
  game.handleLineClear(4)
  game.handleLineClear(1)
  const before = game.score
  game.handleLineClear(4)
  const score = (game.score - before).toLocaleString('ko-KR')
  assert.ok((await read('tetris-tips.html')).includes('<strong>' + score + '점</strong>'))
})

test('게임과 가이드의 검색 제목·설명은 페이지마다 고유하며 앱 이름은 일치한다', async () => {
  const titles = new Set()
  const descriptions = new Set()
  for (const file of publicPages) {
    const head = (await read(file)).split('</head>')[0]
    const title = head.match(/<title>([^<]+)<\/title>/)[1]
    const description = head.match(/<meta name="description" content="([^"]+)"/)[1]
    assert.ok(head.includes('<meta property="og:title" content="' + title + '"'), file)
    assert.ok(!titles.has(title) && !descriptions.has(description), file)
    titles.add(title)
    descriptions.add(description)
  }
  const manifest = JSON.parse(await read('manifest.json'))
  assert.ok((await read('index.html')).includes('property="og:site_name" content="' + manifest.name + '"'))
})
