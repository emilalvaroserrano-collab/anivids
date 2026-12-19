// Builds the demo timeline fixture. Word times are synthetic (no audio):
// 0.12 s + 55 ms per letter, 40 ms gaps, 250 ms after punctuation.
import fs from 'node:fs';
const scenes = [
  {
    id: 's1',
    template: 'title',
    title: 'Why the sky is blue',
    narration: 'Ever wondered why the sky is blue?',
    actions: [
      {at: 0, pose: 'wave', expr: 'happy'},
      {at: 'w:4', pose: 'think', expr: 'thinking'},
    ],
    sfx: [{at: 0, file: 'whoosh-01'}],
  },
  {
    id: 's2',
    template: 'stickman-explain',
    narration:
      'Sunlight is made of every color. [cue:scatter] Blue light scatters the most.',
    actions: [
      {at: 0, pose: 'explain', expr: 'smile'},
      {at: 'cue:scatter', pose: 'point', expr: 'surprised'},
      {at: 'w:-2', pose: 'cheer', expr: 'joy'},
    ],
    sfx: [{at: 'cue:scatter', file: 'pop-02'}],
  },
  {
    id: 's3',
    template: 'stickman-explain',
    narration:
      'So when you look up, [cue:look] you see scattered blue light everywhere.',
    actions: [
      {at: 0, pose: 'talk', expr: 'neutral'},
      {at: 'cue:look', pose: 'pointUp', expr: 'awe'},
      {at: 'w:-1', pose: 'shrug', expr: 'smirk'},
    ],
    sfx: [{at: 'cue:look', file: 'chime-01'}],
  },
];
const r3 = n => Math.round(n * 1000) / 1000;
let t = 0.2;
const out = {words: [], cues: [], sfx: [], actions: [], scenes: []};
scenes.forEach((sc, si) => {
  const start = r3(si === 0 ? 0 : t - 0.125);
  const tokens = sc.narration.split(/\s+/);
  const words = [];
  const cues = {};
  let pendingCue = null;
  for (const tok of tokens) {
    const m = tok.match(/^\[cue:(\w+)\]$/);
    if (m) {
      pendingCue = m[1];
      continue;
    }
    const letters = tok.replace(/[^A-Za-z]/g, '').length;
    const w = {
      text: tok,
      start: r3(t),
      end: r3(t + 0.12 + 0.055 * letters),
      scene: sc.id,
    };
    words.push(w);
    if (pendingCue) {
      cues[pendingCue] = w.start;
      out.cues.push({id: pendingCue, time: w.start, scene: sc.id});
      pendingCue = null;
    }
    t = w.end + (/[.?!,]$/.test(tok) ? 0.25 : 0.04);
  }
  out.words.push(...words);
  const end = r3(words.at(-1).end + 0.125);
  const resolve = at =>
    at === 0
      ? start
      : typeof at === 'string' && at.startsWith('cue:')
        ? cues[at.slice(4)]
        : words.at(Number(at.slice(2))).start;
  for (const a of sc.actions)
    out.actions.push({
      time: resolve(a.at),
      scene: sc.id,
      who: 'host',
      pose: a.pose,
      expr: a.expr,
    });
  for (const s of sc.sfx)
    out.sfx.push({file: s.file, time: resolve(s.at), gainDb: -6, scene: sc.id});
  out.scenes.push({
    id: sc.id,
    template: sc.template,
    ...(sc.title ? {title: sc.title} : {}),
    start,
    end,
    narration: sc.narration,
  });
  t = end + 0.25 + 0.125;
});
const duration = r3(out.scenes.at(-1).end + 0.5);
const timeline = {
  version: 1,
  title: 'Why the sky is blue',
  source: 'Demo fixture: hand-made word times, no narration audio',
  format: 'long',
  fps: 30,
  size: [1920, 1080],
  duration,
  voice: {
    engine: 'gemini',
    model: 'gemini-3.8-flash-tts',
    voice: 'Kore',
    style: 'Warm, curious explainer with a brisk pace',
  },
  music: {file: 'music/lofi-01.mp3', gainDb: -18, duck: true},
  captions: {style: 'karaoke-pop', maxWords: 3},
  cast: [
    {id: 'host', rig: 'stickman', top: 'hoodie', head: 'cap', expr: 'smile'},
  ],
  scenes: out.scenes,
  words: out.words,
  cues: out.cues,
  sfx: out.sfx,
  actions: out.actions,
};
fs.writeFileSync(process.argv[2], JSON.stringify(timeline, null, 2) + '\n');
console.log(
  'duration',
  duration,
  'words',
  out.words.length,
  'actions',
  out.actions.length,
);
