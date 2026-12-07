// Parser for the LineupBuilder-style player syntax.
//
//   (C) Gerrard 8 [8.5] | Allen 28 65' | Reserve 30
//
//   (C)       captain (anywhere in the text)
//   8         shirt number (last word, or first word)
//   [8.5]     rating
//   | or /    separates the starter from the players behind him. On their own
//             they are reserves; with a minute they came on as substitutes
//   65'       came on at minute 65
//   '         came on, minute unknown (a lone apostrophe)
(function (root) {
  'use strict';

  function parseSegment(raw) {
    let s = String(raw || '').trim();
    const out = { name: '', number: null, captain: false, rating: null, minute: null, entered: false };

    if (/\(\s*c\s*\)/i.test(s)) {
      out.captain = true;
      s = s.replace(/\(\s*c\s*\)/ig, ' ');
    }

    const rating = s.match(/\[\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*\]/);
    if (rating) {
      out.rating = rating[1].replace(',', '.');
      s = s.replace(rating[0], ' ');
    }

    // 65'  65’  (65')  90+2'  (the apostrophe touches the number)
    const minute = s.match(/\(?(\d{1,3}(?:\+\d{1,2})?)['’′]\)?/);
    if (minute) {
      out.minute = minute[1];
      out.entered = true;
      s = s.replace(minute[0], ' ');
    }

    // A lone apostrophe: came on, minute unknown. (O'Shea is a name, not a sub.)
    const lone = s.match(/(?:^|\s)['’′](?=\s|$)/);
    if (lone) {
      out.entered = true;
      s = s.replace(lone[0], ' ');
    }

    s = s.replace(/\s+/g, ' ').trim();

    let num = s.match(/(?:^|\s)#?(\d{1,3})$/);
    if (num) {
      out.number = String(parseInt(num[1], 10));
      s = s.slice(0, s.length - num[0].length).trim();
    } else if ((num = s.match(/^#?(\d{1,3})(?:\s|$)/))) {
      out.number = String(parseInt(num[1], 10));
      s = s.slice(num[0].length).trim();
    }

    out.name = s;
    return out;
  }

  function parsePlayer(text) {
    const parts = String(text || '').split(/\s*[|\/]\s*/);
    const starter = parseSegment(parts[0]);
    const subs = parts.slice(1)
      .map(parseSegment)
      .filter(p => p.name || p.number);
    return Object.assign(starter, { subs });
  }

  const api = { parseSegment, parsePlayer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LineupParser = api;
})(this);
