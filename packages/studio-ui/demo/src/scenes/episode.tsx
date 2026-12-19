import {
  Circle,
  Gradient,
  Layout,
  Line,
  Node,
  Rect,
  Txt,
  makeScene2D,
} from '@motion-canvas/2d';
import {
  Color,
  Vector2,
  all,
  createRef,
  createSignal,
  easeOutBack,
  range,
  useRandom,
  useScene,
  useThread,
  waitFor,
} from '@motion-canvas/core';
import {EASING_FUNCTIONS, EasingName, keyedTween} from '../../../src/curves';
import {
  EXPRESSIONS,
  Expression,
  ExpressionName,
  isExpressionName,
} from '../../../src/rig/expressions';
import {
  JOINTS,
  Joint,
  POSES,
  Pose,
  PoseName,
  isPoseName,
} from '../../../src/rig/poses';
import {
  CaptionStyle,
  Timeline,
  actionsFor,
  paginate,
} from '../../../src/timeline';

const INK = '#0b0d1a';
const NEON = ['#ff3ea5', '#22d3ee', '#a78bfa', '#facc15', '#fb7185', '#34d399'];

/**
 * One scene that plays a whole episode from its timeline: a neon street, the
 * stickman host posed by timeline actions, mouth movement from word times and
 * karaoke captions. Editor controls arrive as project variables.
 */
export default makeScene2D(function* (view) {
  const variables = useScene().variables;
  const timeline = variables.get<Timeline | null>('timeline', null)();
  if (!timeline) throw new Error('The demo needs a `timeline` variable.');

  const captionStyle = variables.get<CaptionStyle>(
    'captionStyle',
    timeline.captions.style,
  );
  const maxWords = variables.get(
    'captionMaxWords',
    timeline.captions.maxWords,
  )();
  const blendTime = variables.get('blendTime', 0.35)();
  const easingName = variables.get<EasingName>('easing', 'easeInOut')();
  const ease = EASING_FUNCTIONS[easingName] ?? EASING_FUNCTIONS.easeInOut;
  const mirror = variables.get('mirror', false);
  const exprOverride = variables.get('exprOverride', '');
  const lipSync = variables.get('lipSync', true);

  const time = useThread().time;
  const random = useRandom(7);
  const width = view.width();
  const height = view.height();

  drawStreet(view, width, height, random, time);

  // Rig: one Vector2 signal per joint, posed from the timeline.
  const joints = Object.fromEntries(
    JOINTS.map(joint => [
      joint,
      Vector2.createSignal(toVector(POSES.stand[joint])),
    ]),
  ) as Record<Joint, ReturnType<typeof Vector2.createSignal>>;
  const expression = createSignal<Expression>(EXPRESSIONS.smile);
  const speaking = createSignal(0);
  const shownExpression = () => {
    const name = exprOverride();
    return name && isExpressionName(name) ? EXPRESSIONS[name] : expression();
  };

  view.add(
    <Node
      position={[0, height * 0.42]}
      scale={() => [mirror() ? -2.1 : 2.1, 2.1]}
    >
      <Circle size={[200, 34]} y={4} fill={'#000000'} opacity={0.45} />
      <Stickman joints={joints} />
      <Face
        joints={joints}
        expression={shownExpression}
        speaking={() => (lipSync() ? speaking() : 0)}
      />
    </Node>,
  );

  // Title card for scenes that have one.
  const title = createRef<Txt>();
  const titled = timeline.scenes.find(scene => scene.title);
  view.add(
    <Txt
      ref={title}
      text={titled?.title ?? ''}
      y={-height * 0.3}
      fontFamily={'Inter, sans-serif'}
      fontWeight={800}
      fontSize={104}
      fill={'#ffffff'}
      stroke={'#ff3ea5'}
      lineWidth={4}
      shadowColor={'#ff3ea5'}
      shadowBlur={40}
      opacity={0}
    />,
  );

  // Captions.
  const captions = createRef<Layout>();
  view.add(
    <Layout
      ref={captions}
      layout
      gap={22}
      alignItems={'center'}
      y={height * 0.36}
    />,
  );

  // Same evaluator as the dope sheet's pose curve, so the graph and the
  // render agree frame for frame.
  const actions = actionsFor(timeline, timeline.cast[0]?.id ?? 'host');
  const poseAt = keyedTween<Pose>(
    actions
      .filter(action => action.pose && isPoseName(action.pose))
      .map(action => ({
        time: action.time,
        value: POSES[action.pose as PoseName],
      })),
    {blend: blendTime, ease, start: POSES.stand, lerp: lerpPose},
  );
  const exprKeys = actions.filter(
    action => action.expr && isExpressionName(action.expr),
  );
  const rigThread = function* () {
    const thread = useThread();
    let exprIndex = -1;
    while (thread.time() < timeline.duration) {
      const now = thread.time();
      const pose = poseAt(now);
      for (const joint of JOINTS) joints[joint](toVector(pose[joint]));
      while (
        exprIndex + 1 < exprKeys.length &&
        exprKeys[exprIndex + 1].time <= now
      ) {
        exprIndex++;
        expression(EXPRESSIONS[exprKeys[exprIndex].expr as ExpressionName]);
      }
      yield;
    }
  };

  const mouthThread = function* () {
    for (const word of timeline.words) {
      yield* waitUntil(word.start);
      yield* speaking(1, 0.06);
      yield* waitUntil(word.end - 0.06);
      yield* speaking(0, 0.06);
    }
  };

  const pages = paginate(timeline.words, maxWords);
  const captionThread = function* () {
    for (const page of pages) {
      yield* waitUntil(page.start);
      const nodes = page.words.map(index => (
        <CaptionWord text={timeline.words[index].text} style={captionStyle} />
      )) as CaptionWordNode[];
      captions().removeChildren();
      captions().add(nodes);
      for (let i = 0; i < page.words.length; i++) {
        yield* waitUntil(timeline.words[page.words[i]].start);
        yield* nodes[i].activate();
      }
      yield* waitUntil(page.end);
      captions().removeChildren();
    }
  };

  const titleThread = function* () {
    if (!titled) return;
    yield* waitUntil(titled.start);
    yield* all(title().opacity(1, 0.4), title().scale(1, 0.5, easeOutBack));
    yield* waitUntil(titled.end - 0.4);
    yield* title().opacity(0, 0.4);
  };

  title().scale(0.8);
  yield* all(
    rigThread(),
    mouthThread(),
    captionThread(),
    titleThread(),
    waitUntil(timeline.duration),
  );
});

/**
 * Wait until the current thread's clock reaches `seconds`. Waiting for absolute
 * times keeps tweens between waits from pushing later events out of sync.
 */
function* waitUntil(seconds: number) {
  yield* waitFor(Math.max(0, seconds - useThread().time()));
}

type JointSignals = Record<Joint, () => Vector2>;

function toVector([x, y]: readonly [number, number]) {
  return new Vector2(x, y);
}

function lerpPose(from: Pose, to: Pose, k: number): Pose {
  const pose = {} as Record<Joint, readonly [number, number]>;
  for (const joint of JOINTS) {
    const [ax, ay] = from[joint];
    const [bx, by] = to[joint];
    pose[joint] = [ax + (bx - ax) * k, ay + (by - ay) * k];
  }
  return pose;
}

function Stickman({joints}: {joints: JointSignals}) {
  const limb = (...names: Joint[]) => (
    <Line
      points={() => names.map(name => joints[name]())}
      stroke={'#e0f2fe'}
      lineWidth={9}
      lineCap={'round'}
      lineJoin={'round'}
      shadowColor={'#22d3ee'}
      shadowBlur={18}
    />
  );
  return (
    <Node>
      {limb('sh', 'eB', 'hB')}
      {limb('hip', 'kB', 'fB')}
      {limb('sh', 'hip')}
      {limb('hip', 'kF', 'fF')}
      {limb('sh', 'eF', 'hF')}
      <Circle
        position={() => joints.head()}
        size={52}
        fill={'#0f172a'}
        stroke={'#e0f2fe'}
        lineWidth={8}
        shadowColor={'#22d3ee'}
        shadowBlur={18}
      />
    </Node>
  );
}

const EYE_SIZE = {dot: 6, happy: 7, ring: 9, wide: 11, closed: 7};
// Brow lift and inner-end offset (negative is up), per brow type.
const BROWS = {
  raised: {lift: -6, inner: 0},
  worried: {lift: -3, inner: -5},
  angry: {lift: 0, inner: 5},
  confused: {lift: -4, inner: 3},
};
const MOUTH_WIDTH = {
  smallSmile: 10,
  grin: 18,
  smile: 15,
  o: 9,
  oBig: 13,
  wavy: 14,
  flat: 13,
  smallFlat: 9,
  frown: 14,
  smirk: 13,
};

function Face({
  joints,
  expression,
  speaking,
}: {
  joints: JointSignals;
  expression: () => Expression;
  speaking: () => number;
}) {
  const head = () => joints.head();
  const eye = (dx: number) => (
    <Rect
      position={() => head().add([dx + 6, -4])}
      size={() => {
        const kind = expression().eyes;
        const size = EYE_SIZE[kind];
        return kind === 'closed' || kind === 'happy'
          ? [size + 2, 3]
          : [size, size];
      }}
      radius={6}
      fill={'#e0f2fe'}
    />
  );
  // `inward` is the direction of the brow's inner end, towards the nose.
  const brow = (dx: number, inward: number) => (
    <Line
      points={() => {
        const {lift, inner} = BROWS[expression().brows ?? 'raised'];
        const centre = head().add([dx + 6, -17 + lift]);
        return [centre.add([-6 * inward, 0]), centre.add([6 * inward, inner])];
      }}
      opacity={() => (expression().brows ? 1 : 0)}
      stroke={'#e0f2fe'}
      lineWidth={3}
      lineCap={'round'}
    />
  );
  return (
    <Node>
      {eye(-9)}
      {eye(9)}
      {brow(-9, 1)}
      {brow(9, -1)}
      <Rect
        position={() => head().add([6, 11])}
        size={() => {
          const mouth = expression().mouth;
          const open = speaking();
          const rest =
            mouth === 'o' || mouth === 'oBig' ? MOUTH_WIDTH[mouth] : 3;
          return [MOUTH_WIDTH[mouth] - open * 3, rest + open * 9];
        }}
        radius={6}
        fill={'#fb7185'}
      />
    </Node>
  );
}

interface CaptionWordNode extends Rect {
  activate(): ReturnType<typeof all>;
}

function CaptionWord({
  text,
  style,
}: {
  text: string;
  style: () => CaptionStyle;
}): CaptionWordNode {
  const lit = createSignal(0);
  const word = createRef<Txt>();
  const box = (
    <Rect
      padding={[6, 18]}
      radius={18}
      fill={() =>
        style() === 'boxed'
          ? Color.lerp('#00000000', '#7c3aed', lit())
          : '#00000000'
      }
    >
      <Txt
        ref={word}
        text={text}
        fontFamily={'Inter, sans-serif'}
        fontWeight={() => (style() === 'classic' ? 600 : 900)}
        fontSize={() => (style() === 'classic' ? 54 : 74)}
        fill={() => {
          if (style() === 'boxed') return '#ffffff';
          const accent = style() === 'classic' ? '#22d3ee' : '#facc15';
          return Color.lerp('#ffffff', accent, lit());
        }}
        stroke={INK}
        lineWidth={() => (style() === 'karaoke-pop' ? 14 : 6)}
        strokeFirst
      />
    </Rect>
  ) as CaptionWordNode;
  box.activate = () =>
    all(
      lit(1, 0.08),
      style() === 'karaoke-pop'
        ? word().scale(1.15, 0.06).to(1.08, 0.06)
        : waitFor(0),
    );
  return box;
}

function drawStreet(
  view: Node,
  width: number,
  height: number,
  random: ReturnType<typeof useRandom>,
  time: () => number,
) {
  const horizon = -height * 0.06;
  const bottom = height / 2;

  view.add(
    <Rect
      size={[width, height]}
      fill={
        new Gradient({
          type: 'linear',
          fromY: -height / 2,
          toY: horizon,
          stops: [
            {offset: 0, color: '#04050c'},
            {offset: 1, color: '#241a4d'},
          ],
        })
      }
    />,
  );

  // Far skyline with a few lit windows.
  const skyline = range(30).map(i => {
    const w = random.nextInt(50, 110);
    const h = random.nextInt(140, 460);
    return {x: -width / 2 + i * (width / 29), w, h};
  });
  view.add(
    <Node>
      {skyline.map(({x, w, h}) => (
        <Rect x={x} y={horizon - h / 2} size={[w, h]} fill={'#12163a'}>
          {range(Math.floor(h / 40)).map(row => (
            <Rect
              y={-h / 2 + 20 + row * 40}
              size={[w - 24, 4]}
              fill={'#facc15'}
              opacity={random.nextFloat() > 0.6 ? 0.55 : 0}
            />
          ))}
        </Rect>
      ))}
    </Node>,
  );

  // Ground, sidewalks and the road running to the vanishing point.
  view.add(
    <Rect
      y={(horizon + bottom) / 2}
      size={[width, bottom - horizon]}
      fill={'#0d0f1f'}
    />,
  );
  view.add(
    <Line
      points={[
        [-width * 0.05, horizon],
        [width * 0.05, horizon],
        [width * 0.46, bottom],
        [-width * 0.46, bottom],
      ]}
      closed
      fill={
        new Gradient({
          type: 'linear',
          fromY: horizon,
          toY: bottom,
          stops: [
            {offset: 0, color: '#1a1a36'},
            {offset: 0.6, color: '#2a1f45'},
            {offset: 1, color: '#3a2350'},
          ],
        })
      }
    />,
  );
  for (const side of [-1, 1]) {
    view.add(
      <Line
        points={[
          [side * width * 0.05, horizon],
          [side * width * 0.46, bottom],
        ]}
        stroke={'#8b7bff'}
        lineWidth={4}
        opacity={0.5}
      />,
    );
  }
  const depth = (k: number) => horizon + (bottom - horizon) * k * k;
  for (const i of range(10)) {
    const a = 0.08 + i * 0.1;
    view.add(
      <Line
        points={[
          [0, depth(a)],
          [0, depth(a + 0.045)],
        ]}
        stroke={'#facc15'}
        lineWidth={2 + 16 * a}
        opacity={0.8}
      />,
    );
  }

  // Near buildings, tallest at the frame edges, with neon signs.
  const SIGNS = [
    'NOODLES',
    'ARCADE',
    'HOTEL',
    '24H',
    'NEON',
    'RAMEN',
    'BAR',
    'OPEN',
  ];
  // Each building stands on the road edge at its depth: `near` is 1 at the
  // bottom of the frame and 0 at the horizon. Far ones are drawn first.
  const roadHalf = (y: number) =>
    width * (0.05 + 0.41 * ((y - horizon) / (bottom - horizon)));
  for (const near of [0.32, 0.48, 0.66, 0.86]) {
    for (const side of [-1, 1]) {
      const i = Math.round((1 - near) * 4);
      const base = horizon + (bottom - horizon) * near;
      const w = 360 * near;
      const h = 1250 * near;
      const x = side * (roadHalf(base) + 30 * near + w / 2);
      const y = base - h / 2;
      const colour = NEON[random.nextInt(0, NEON.length)];
      const windows = range(Math.floor((h - 160) / 70)).flatMap(row =>
        range(3).map(col => ({row, col, lit: random.nextFloat() > 0.5})),
      );
      view.add(
        <Rect
          x={x}
          y={y}
          size={[w, h]}
          fill={i % 2 ? '#141936' : '#10142b'}
          stroke={'#262f5c'}
          lineWidth={2}
        >
          {windows.map(({row, col, lit}) => (
            <Rect
              x={-w / 2 + w * 0.22 + col * w * 0.28}
              y={-h / 2 + 80 + row * 70}
              size={[w * 0.14, 34]}
              radius={3}
              fill={lit ? '#fbbf24' : '#1d2448'}
              opacity={lit ? 0.75 : 1}
            />
          ))}
          <Rect
            x={-side * (w / 2 - 34)}
            y={-h / 2 + 260 + i * 40}
            size={[52, 230]}
            radius={10}
            stroke={colour}
            lineWidth={5}
            shadowColor={colour}
            shadowBlur={32}
            fill={'#0b0d1add'}
          >
            <Txt
              text={SIGNS[random.nextInt(0, SIGNS.length)].split('').join('\n')}
              fontFamily={'Inter, sans-serif'}
              fontWeight={800}
              fontSize={26}
              lineHeight={28}
              textAlign={'center'}
              fill={colour}
              shadowColor={colour}
              shadowBlur={16}
            />
          </Rect>
        </Rect>,
      );
    }
  }

  // Rain, scrolled by thread time.
  const drops = range(160).map(() => ({
    x: random.nextFloat(-width / 2, width / 2),
    y: random.nextFloat(0, height),
    speed: random.nextFloat(900, 1500),
    length: random.nextFloat(18, 42),
  }));
  view.add(
    <Node opacity={0.35}>
      {drops.map(drop => (
        <Line
          points={() => {
            const y = ((drop.y + time() * drop.speed) % height) - height / 2;
            return [
              [drop.x, y],
              [drop.x - 4, y + drop.length],
            ];
          }}
          stroke={'#93c5fd'}
          lineWidth={2}
        />
      ))}
    </Node>,
  );
}
