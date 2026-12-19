import {
  Circle,
  Gradient,
  Layout,
  Rect,
  Txt,
  makeScene2D,
} from '@motion-canvas/2d';
import {all, createRef, linear, range, useRandom} from '@motion-canvas/core';

/**
 * A heavier scene for render-speed measurement: 150 moving shapes, a text
 * block and a full-frame gradient, animated for 10 seconds.
 */
export default makeScene2D(function* (view) {
  const random = useRandom(42);
  const dots = range(150).map(() => createRef<Circle>());
  const title = createRef<Txt>();
  const panel = createRef<Rect>();
  const w = view.width();
  const h = view.height();

  view.add(
    <Layout>
      <Rect
        ref={panel}
        width={w}
        height={h}
        fill={
          new Gradient({
            type: 'linear',
            fromY: -h / 2,
            toY: h / 2,
            stops: [
              {offset: 0, color: '#1b2440'},
              {offset: 1, color: '#41205a'},
            ],
          })
        }
      />
      {dots.map(ref => (
        <Circle
          ref={ref}
          size={random.nextInt(12, 60)}
          x={random.nextFloat(-w / 2, w / 2)}
          y={random.nextFloat(-h / 2, h / 2)}
          fill={`hsl(${random.nextInt(0, 360)}, 70%, 60%)`}
          stroke={'#0b0d1a'}
          lineWidth={4}
        />
      ))}
      <Txt
        ref={title}
        text={'Why the sky is blue'}
        fontSize={96}
        fontWeight={800}
        fill={'white'}
        stroke={'#0b0d1a'}
        lineWidth={10}
        strokeFirst
      />
    </Layout>,
  );

  yield* all(
    ...dots.map(dot =>
      dot().position(
        [random.nextFloat(-w / 2, w / 2), random.nextFloat(-h / 2, h / 2)],
        10,
        linear,
      ),
    ),
    title().rotation(360, 10, linear),
  );
});
