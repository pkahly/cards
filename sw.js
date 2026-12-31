/**
 * Saves one version of the game, and serves it with or without a connection.
 * Made by stamp-game from web-game-kit. Change it there.
 */
const GAME = "cards";
/** The hash of each file. */
const FILES = {"assets/cards/2C.svg":"jyriUcfQcd6p+I7490LcJHRcRVIJ5DxgNpGCtrpaKUU=","assets/cards/2D.svg":"vH34rJAaeyU4jmddzHO9dCMBt4aEb3VPEsSEVLayx98=","assets/cards/2H.svg":"3Ai2eO6jk1Q9rDcr5Kn/RYK/V0Q9HVitsUhhrDbsQJA=","assets/cards/2S.svg":"s/wzQ2aQN5Urrfek3xe53gSS5JBQQ1CrzVCKqGEFWyo=","assets/cards/3C.svg":"Jj33qHAlTHmBH78QAba45+ohOt4Emiv+xtd9195tOGw=","assets/cards/3D.svg":"RNsrGP/nXAIXEbCvRVqv0HIJ+zrQ6wfdAGSgEsGBkGA=","assets/cards/3H.svg":"FOB24Jybj+4kxitkALmSjFjo00Wc3E502W445uHz/Oc=","assets/cards/3S.svg":"4qqA2HXucv7rTANAU2KbNT82SA0CZ8LeD8fzMhzNQXc=","assets/cards/4C.svg":"pm4MU0KBkTxwTOPoY/4Rm9N2u0GiFdBEK7Eb3AmSH50=","assets/cards/4D.svg":"y+8oFqWOpN6Xm2Zv0ixwhul4WpnnSqqGxOftAzt+SF0=","assets/cards/4H.svg":"jUYFBo+/Cpqja1lm+PnaNwI/B/zcALjwchtFv6thDBs=","assets/cards/4S.svg":"7LEbwwKHQI6nRQ0KNNw64jtqsnolGy8gaVNnPQ13lqo=","assets/cards/5C.svg":"OqPYZ+LevHJjrlVNhbyPHnoUMYJOFJGTDBtRq7Q/2Rg=","assets/cards/5D.svg":"RRAxKRG1etzi/mjg4069OMsHqyjwYISxuwjtd8iHcl0=","assets/cards/5H.svg":"uaBalyKqWoCAD6iGT1jkz6jRI8L4xfI9+DgwhlDckpk=","assets/cards/5S.svg":"J4aYIH3QKwvLQ95grBqqMaEosQTEH/iLisJ4IIgNBJc=","assets/cards/6C.svg":"NNTnGAD3mIVaoTVPyYMQfNU0e+ofBQ0wbSrj46+3d4I=","assets/cards/6D.svg":"MdmP5TO3Z6UbU0PjtoMfZnJFVtpIh+sPYDWBM1lWTnw=","assets/cards/6H.svg":"nwg+dpOEU34vVszAY0esnrN7fbbWH9UpOFh/Km86s00=","assets/cards/6S.svg":"5IQj/ojuE+omBs3fbAjABnyIikylsw4pX72YwN5B8fQ=","assets/cards/7C.svg":"i3HQjbat6YP/5VHNmhotvi3cnzGccSMRl/NiXYq+XQc=","assets/cards/7D.svg":"w+E9wcLvEDIxideZtkM+ETcZIvKrT//YW0i+dHt6La8=","assets/cards/7H.svg":"mtAOmXSvKO3ti/lvyQNDhhHPfSQw+CatUyerLX//lKw=","assets/cards/7S.svg":"W6GEcO4HUdxx8RtQSGpFtZql5SXF/P8BCfldv+YxW+c=","assets/cards/8C.svg":"r1CKSVWMQp31QHRdixYRsjZETGI4fEvZBR5LnRiVySU=","assets/cards/8D.svg":"jei6Ei/4JcwNsNaOgOFFBCdHNhMkVJOv+U2Zs/FLJ/Y=","assets/cards/8H.svg":"y9uDOKjgxo9LCuZmBFozdYEJqjE9DlFTe3Kxcr0XMmc=","assets/cards/8S.svg":"eFTHOUX+OVSKqM5CABQ4t0BUcQG8T5QIo1UoYXetPvI=","assets/cards/9C.svg":"LTl1rdldUhMmtiqywh+KlK36UlkSFmJHo8j4bHRwm7Y=","assets/cards/9D.svg":"9kxFQ0PwFRDXVw1PgQgssRVComd5cc27BulRRL+qQu4=","assets/cards/9H.svg":"9tWF1xb+jkjttqiDIl5wuj9hpNRGDjogqjorboZ1G00=","assets/cards/9S.svg":"Wh3q3tNwFq+UI9LRNrhvlwcJerJHs9Nzu+3fYSFzU30=","assets/cards/AC.svg":"1yQ7ibHKKplZuEkbvCtb+WqRvsSeH1whZua91Ab7uoE=","assets/cards/AD.svg":"xy7t72nwOAdiURWcwFm3NbQ5q1oDoD6FHaPdbI0lIUU=","assets/cards/AH.svg":"qkEZkNLo66V1Iu+z8s1lnMRdat6b2RF+mYrbSDXVHOk=","assets/cards/AS.svg":"aHdRAXy1suLy6wvDS/Xv4RyldfrzfE8UoMiLQCzYRRo=","assets/cards/JC.svg":"GQEUgo/aVcPr9NCADTsmx/oX27yA6fQ2Rkw8h9JD0nk=","assets/cards/JD.svg":"+Vkl2Hqzlk0hIp/sm1W76BuqJesdef+jL3a4wzk9Lsg=","assets/cards/JH.svg":"62IGL6CQyYMNe0axustD72SlslNdLB18SY5ibmgkiDk=","assets/cards/JS.svg":"KJMAr1Bkd0x5uomu7txBdNkk5JZYYRrA55dbcxtODxU=","assets/cards/KC.svg":"KDYZRkAX7ewnEwY23YqimQLL3vOZFwu4ka/79vyBNtc=","assets/cards/KD.svg":"DworHwTOPy4jB6CKtW65VRiAhQr1XWlUb799EfTfsh4=","assets/cards/KH.svg":"IG+JacN0lsz0EaK6sVyXNjMCbUogtOyU5KUKpoUvOsA=","assets/cards/KS.svg":"j5qi77cXspPAGpm+fmbvEKWHXJFGhBUr+tag+9e77/c=","assets/cards/QC.svg":"Buh1GV8X9POEJ9e3qbkJL5w/gBrKg7x9lfvPzOJT0ys=","assets/cards/QD.svg":"OKg9AqFZistnYne+L4QP1ueeRbkL+LPWXcbEwxybktY=","assets/cards/QH.svg":"TQp1XiK8uS2MbQmtoXgDojDKJFmUQDjFi8NDY7azyyY=","assets/cards/QS.svg":"b8VpakTUjFUWnCDjVqjzTwDXt4QUsHTD4wrGKMqUVok=","assets/cards/TC.svg":"oOwEjh5JQfBuv0P0uTb92sv2tifKqHlr2pIgGH37QU4=","assets/cards/TD.svg":"/vGQTN8qbZKGQQFeDUXdX9QcbOiChJLED0CT6f9cIRs=","assets/cards/TH.svg":"gTyCxnlJd01pzWKEnxn/W6nHJbnG1nawE7OymQekRFo=","assets/cards/TS.svg":"ANVDBW/3/5Cl/YZPF9ylPTLAbLkZeVRyAvC2FO59mzw=","assets/cards/back.svg":"LDsSRQwav+APKOvEfV8uw1bxlVDswAgcd6gepk+t62I=","assets/icons/icon-180.png":"YXdoONuqruvYsryB7uEdTDYvsCNrBOBzP1V/5XbgpXw=","assets/icons/icon-192.png":"SWnNz6b6At7RrBF9Ls+wZ0tlauOLgWySC0L/Se+03xI=","assets/icons/icon-512.png":"ZuUqBzi8ISx1zRjsT6WKT0UPnAYOMo+ivozw7dPGZKE=","assets/icons/icon.svg":"/eD0FSH0SzhOwV0phFwmFOfe1k4ZR8hyVb9bI5wmrLg=","base.css":"U5PxQTPTceZfko7HF2h7XnVLx/KB+Mwm8V4Kgzvt2mY=","blackjack/icon.svg":"JXXFxhdawHVvsXVKE6pOXvk+FRucEBF1y3Uh7auo4N4=","blackjack/index.html":"YtxYzAUegqWFSkMWh8DXCHwrD/JF3cr7hxv5svPrnmg=","blackjack/src/game.js":"TZ1DjuZDpCFQN2Qx2aycTSjw+IzBkzw3M6W/RVbbrZ0=","blackjack/src/ui.js":"25pApT2v0dwdi/pcFouoVUXua/Ndun4y/iqWZnu5Ubs=","blackjack/style.css":"EFdXZiAgDuX0LbiPnbVAsda6CqiMY846dDQt41m7YB8=","capitalism/icon.svg":"PX7hwCaaJ4y4Y6Yetrcv4PU3ae/MyIlJ5/q+6JMNCao=","capitalism/index.html":"+OcJA8VlfrasL6LmTzD2zQsZ7zHNzG/mDx+v+kBUs1I=","capitalism/src/ai.js":"2VfBwE1080KDeFCgLmtxj97H7RSmIt3HYbS7xKbVJPY=","capitalism/src/game.js":"amvmduNOR4JCE5hHjsaDx+xAyV7zjYE718tnRprglaI=","capitalism/src/ui.js":"FVcGCRckmojWAfB+JD9z4R/UL8EGDBEIL1Omg5FvXdU=","capitalism/style.css":"BAE9/GJQvrBY1Gpgwv6Jb6cFXi0ZnYYaiTc4DBNSvc4=","computer.js":"Pnajjsjas52/XXklnarTSShR/rlpaEoheYrejf/oayA=","deck.js":"GWhNzq5Bulz/AeUUCxkbWt5bKKCgsLGNz6kecHs9bsE=","duel.css":"pR/YLO73AlWkreTVeko1c0g5QpjCxv6DCN51jCEBcEs=","duel.js":"VFzve1fg/ian+AAgLSSTg4/gVPpXML+Ku5R+0ShDrlA=","freecell/icon.svg":"oIk3P8FccuYKVNLdtlyrJ00O2V/9X7ASHQSHRQpkdKs=","freecell/index.html":"vFJq+Y4JR3S2I2JEY+GZcyXZafpQN7P0VU+y/b6q17s=","freecell/src/game.js":"pxHxqrKo/N0RCy4rOPWnJ9dF3sp7oFBsPGKLFs6G5Bo=","freecell/src/ui.js":"KYi9pBGJkxrA9gzoNEOqTZmwQV9d+fKGBgjI45HWw6s=","freecell/style.css":"EMv1tJ/uCcbhcmzEBYkt+5PQv/swGdoK7gyioJOBIjM=","game.css":"6Ol/FVIpmbfybaMz1PyxXCoDJBAFBf5YSZkSgrRQ3v8=","golf/icon.svg":"QE8lILOdKgmM92VH71ccD8hSQE7MmnhkNvobDDTxs3A=","golf/index.html":"tuwSYPQCUf0uVpWSuMMPeXuF7G84YAXcV2Y8Dt4gYvo=","golf/src/ai.js":"lZOlz4+XDE+pw7YX4Itbcm0apscg9LBFQ0wfzBFQVkI=","golf/src/game.js":"s4XLT5pkLbl2xp8p2jhirVOkwkBBrpsDVcko58F1EPY=","golf/src/ui.js":"WNNLT682T/7LB6JtLvJGP3pWFB0+mkE9TW/iCh47aQI=","golf/style.css":"+9jEU8ThWi2GXfmQd9XCZc6JfE2Mpzg/T69wVPoceeg=","grid.js":"vJLO/95b5CaBELBgW5NeMNbtTjYLSCuzC/mexYlz+a0=","hands.js":"QFUkSx2ZHHSuoiObM6qhtGJosIlK+YVpZ4g7RIGY/18=","history.js":"rWeVeZH/VZMwNcq4ajgT6+0M43tjE2Q8A3VOYKWVPfc=","home.css":"QnWBq6w15t9XT53nqaMwM83yK/l5AGWNNGgVBvnz/H4=","home.js":"TQnkh6yvdoesbRChec4kp8tDypRxhZzR7OnM77RZUaQ=","index.html":"Isk7Zgk//I0TKniY+or8hebuMPPo/LQqbaSRuWXEesI=","manifest.webmanifest":"xVwTqm9+kiDqlQykCjFg2/NG6n6AzYXPEeH/s/IoWjg=","money.css":"jIHSgIhZKGQ3XbDmLM5yyRr63aldK++T0I7WWCRSk9c=","offline.js":"IbLjr7dYrvHvJiefXiweaKzDfKCpCAHAZa09mK9vzu8=","page.js":"pkg4kYiGFB18WUwsFLCyYxNkdep5nw4QfWc0XQViV/w=","patience.js":"DgMaQnotZuZU5iZPJVeoqyw+73hVybgFv2fCk1tiZi0=","payments.js":"23Q3IeIbqtUsCFgg6senxAgM3HQuut7D9csjBaybDK8=","poker/icon.svg":"gPU+qBvI/otyDfojdsXk4uC5kUgMFbcQGSBLghWu/xs=","poker/index.html":"2Q6W8paKhfE0LwoIEVLwBRfoqASdmXKGJ7wd70rL4Es=","poker/src/ai.js":"QJ5hvd4G9JtFPST0Bi5vGfjhan1zAOKJWKO7Mcp3UjQ=","poker/src/game.js":"OXZMqiDxhr+54RljsuAcQM1UOROeZhQ17JuONu0F1Og=","poker/src/ui.js":"Tp5sHEgw4h3rTDuUbk+j7KgwMpq3MdyrrthaOytWMaU=","poker/style.css":"Wjxsg3eU7MtJ4huZbg/0Dp4Fpbg/ciftuAhpQKKnZYc=","pusoy-dos/icon.svg":"/p42KeE52puH0S4TsYUHdx12J373fFk2ffJY6azHbos=","pusoy-dos/index.html":"xuceWPUfLMxM/19DxTwJChpFPM7K9qatEjicG5IocSQ=","pusoy-dos/src/ai.js":"ZjIxl6RT26e6ifNL4DTR8bWhMCOi/EkMad5VhYy6nhA=","pusoy-dos/src/game.js":"4e+4YudKQRkdtAhn+RJ9E55Co7pqgpsOVn1aZd+CCh0=","pusoy-dos/src/ui.js":"jqESzQN2aXZ+dOlzUcPfGjBRU0Yh9YHzm3ZBLMsKtoE=","pusoy-dos/style.css":"M/1A7QzvW6XFp89693Ucp1u0r1aWHmd67ssxm8/DEm4=","pusoy/icon.svg":"9P6d+Fo22gbmHc6CjIcGpqWTmImRD1l0b2OKSHQBqAE=","pusoy/index.html":"7d6ayCmyg3Jp+BOTlCIm4XkegTRunCNXgxG6seNa2rw=","pusoy/src/ai.js":"lAU2+tf0MHPr1gO/rosogwpe7RClO2xgkMlAOuapafA=","pusoy/src/game.js":"5/DsgB8WoYzSwAiP0O1gIqERPbIdxI1fEeBe+S/um1g=","pusoy/src/ui.js":"AJgRnmRMNUxw3tx8IrUNvpF7rurOOlU0rQ0D0SR0CBg=","pusoy/style.css":"LbTAXTmCw/Dh6kX66E+KREOR3d762RYgh3gmD2dsNyM=","rivals.js":"oyQZuOwrIPq0nNeV3nOfzH8hpb1FLeAOhoSx6Beldas=","skyjo/icon.svg":"DLH4IyfJ6p563QEpMPyYV5tJXTbhB6M9yyWtgbbg53o=","skyjo/index.html":"taDjdeGVjbU1BEIRx72XB5rZEY3Z7ZbFJREBqWwNX38=","skyjo/src/ai.js":"p+5DvEJ7/aoqHZNmrcnptQmsJC+XgjGV5Fkz9J5CDOY=","skyjo/src/expert.js":"iq7rq5v6LqESSkEL6B7sRuXGfpRZsyOveJPQjDkq6hU=","skyjo/src/game.js":"UUGqZPCl6Hs7+OUnEjraUzKg5MoKfeG+iDTRhDTeUAA=","skyjo/src/ui.js":"nz6WkvHSKOpfV0YCe810+X2x846YKf0Rr2uq1Dp/AvM=","skyjo/style.css":"q5hWKsixcQsBuNTWwU9PcwreAyKPYfsji0tUthyiz4s=","solitaire/icon.svg":"au2ZS9mlauczM3YSx9lJFaJbSkMZ8CVdrPCapCmUIew=","solitaire/index.html":"fQ7HtdwwoxDHajd7PAGy4i9TFERApE+O9N1IlD8S2cM=","solitaire/src/game.js":"xsudXZCsZPxghWLiXaSa4gFSprcpvOiEakDRmrl+giM=","solitaire/src/ui.js":"w5+rx1RJqPpnxqvGk5anPfoB0GGZpks6VfsfintjCZY=","solitaire/style.css":"mbsQC781fprHwD3iSgfICtO///5df9khtqzv7DpD03A=","table.css":"gLA6wSbuk6vYdKEmfZAAt4Qwd4TKNxwgKnVK/xJvnJA=","table.js":"C6wCbYCJQ/427vrqDwEcMHmFi9BGM9vHRj2ZLcXPoHE=","tongits/icon.svg":"N4zst1ttvm2kLN3BAtFac/+niHbSoBAQr2B83CJ5CFk=","tongits/index.html":"8vR+CA2ZwMYTYhye7wmphNzIrmqFnDOmr5/J30zYZ3I=","tongits/src/ai.js":"kk3CYXC2l3ATHhlZfhs4s8nyN4ZgxsW+5OmWcwbbqMM=","tongits/src/game.js":"iqQaFl4u2gkI+aJg6iiBektNEEP3BBLZSH2Ua/0U86Y=","tongits/src/ui.js":"blTRE0aw3MUONjqlHW71wME41dZCtW9dpwRl56tN3Y0=","tongits/style.css":"JuliDqk2BMtrABNhq9HDeCNyzU+3DpN5G+pu5NiMyOs=","war/icon.svg":"unX0ukH/L6Mh1WPQWytavKfno7aoEQMkHPT0NQrcKoQ=","war/index.html":"AIyldkvHJHTXsLgxKX0HbKbBIv7MZaq9RBZdKbnzslI=","war/src/game.js":"zX9RMmxGofgjMmZoIrbcYN8KDMZ5hXQJ58FJ3pEYwY0=","war/src/ui.js":"YU19uXIqv+rpNIIUzhA8cePS/HOIw2ft+JM3H+HLAhQ=","war/style.css":"vMFyPQ5tauTAZSE1RSHtiVosvF0lEHMWeKhFrtITVIM="};

const base = new URL('./', location.href);
/** Returns the URL of a file. Its name can have characters that are special in URLs. */
const urlOf = (file) => new URL(file.split('/').map(encodeURIComponent).join('/'), base);
const keyOf = (file) => `${urlOf(file)}?hash=${encodeURIComponent(FILES[file])}`;

/** Downloads a file, unless an older version of the game has the same. The hash rejects files of another release. */
async function save(cache, file) {
  const key = keyOf(file);
  if (await cache.match(key)) return;
  const response = await fetch(urlOf(file), { cache: 'no-cache', integrity: `sha256-${FILES[file]}` });
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  await cache.put(key, response);
}

async function saveAll() {
  const cache = await caches.open(GAME);
  const files = Object.keys(FILES);
  const work = async () => { while (files.length) await save(cache, files.pop()); };
  await Promise.all(Array.from({ length: 6 }, work));
}

async function removeOld() {
  const cache = await caches.open(GAME);
  const current = new Set(Object.keys(FILES).map(keyOf));
  const old = (await cache.keys()).filter(({ url }) => !current.has(url));
  // They can belong to a newer version, which removes old files itself when it takes over.
  if (registration.installing || registration.waiting) return;
  await Promise.all(old.map((request) => cache.delete(request)));
}

/** Takes over from the old version, unless other tabs still use its files. */
async function activate() {
  const tabs = await clients.matchAll({ includeUncontrolled: true });
  if (tabs.filter(({ url }) => url.startsWith(base.href)).length <= 1) await skipWaiting();
}

/** Returns the published file at an address, if the game has it. A folder without the final slash is returned as it is. */
function fileAt(url) {
  if (!url.startsWith(base.href)) return undefined;
  const path = decodeURIComponent(new URL(url).pathname.slice(base.pathname.length));
  const file = path.replace(/(^|\/)$/, '$1index.html');
  return [file, `${file}/index.html`].some((name) => Object.hasOwn(FILES, name)) ? file : undefined;
}

/** Cuts the requested part out of a file. Some browsers play music only from such parts. */
async function partOf(response, range) {
  const [, first, last] = range.match(/^bytes=(\d*)-(\d*)$/) ?? [];
  if (!first && !last) return response;
  const data = await response.blob();
  const start = first ? Number(first) : Math.max(0, data.size - Number(last));
  const end = first && last ? Math.min(Number(last), data.size - 1) : data.size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${data.size}` } });
  return new Response(data.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type') ?? '',
      'Content-Range': `bytes ${start}-${end}/${data.size}`,
      'Content-Length': String(end - start + 1),
    },
  });
}

async function respond(request, file) {
  if (!Object.hasOwn(FILES, file)) {
    const { origin, pathname, search } = new URL(request.url);
    return Response.redirect(`${origin}${pathname}/${search}`);
  }
  const saved = await (await caches.open(GAME)).match(keyOf(file));
  if (!saved) return fetch(request);
  const range = request.headers.get('Range');
  return range ? partOf(saved, range) : saved;
}

addEventListener('install', (event) => event.waitUntil(saveAll()));
addEventListener('activate', (event) => event.waitUntil(removeOld().then(() => clients.claim())));
addEventListener('message', (event) => { if (event.data === 'activate') event.waitUntil(activate()); });
addEventListener('fetch', (event) => {
  const file = event.request.method === 'GET' ? fileAt(event.request.url) : undefined;
  if (file) event.respondWith(respond(event.request, file));
});
