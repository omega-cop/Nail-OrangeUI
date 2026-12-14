import { nails, type Point } from './manicureArt';

export const handDuration = 6000;
const duration = handDuration * 2;
const strokeDuration = 740;
const transferDuration = 200;
const firstStroke = 600;
const ease = 'cubic-bezier(.32, .1, .31, 1)';

const frame = (time: number, properties: Keyframe): Keyframe => ({ ...properties, offset: time / duration });
const strokeStart = (index: number) => firstStroke + index * (strokeDuration + transferDuration);

function pose(point: Point, angle: number) {
  return `translate(${point[0]}px, ${point[1]}px) rotate(${angle}deg)`;
}

export function animateHand(panel: HTMLElement, phase: number): Animation[] {
  const animations: Animation[] = [];
  function animate(node: Element, frames: Keyframe[]) {
    animations.push(node.animate(frames, { duration, iterations: Infinity, fill: 'both' }));
  }

  const show = { opacity: 1, transform: 'translateX(0)' };
  const entering = { opacity: 0, transform: 'translateX(18px)' };
  const leaving = { opacity: 0, transform: 'translateX(-18px)' };
  animate(panel, [
    frame(0, entering),
    frame(phase, { ...entering, easing: ease }),
    frame(phase + 335, show), frame(phase + 5600, { ...show, easing: ease }),
    frame(phase + 5940, leaving), frame(duration, leaving),
  ]);

  panel.querySelectorAll('[data-nail-reveal]').forEach((mask, index) => {
    const start = phase + strokeStart(index);
    const stop = start + strokeDuration;
    const empty = { transform: 'scaleY(0)' };
    const full = { transform: 'scaleY(1)' };
    animate(mask, [
      frame(0, empty), frame(start, { ...empty, easing: ease }),
      frame(stop, full), frame(duration, full),
    ]);
  });

  panel.querySelectorAll('[data-nail-shine]').forEach((shine, index) => {
    const finish = phase + strokeStart(index) + strokeDuration;
    animate(shine, [
      frame(0, { opacity: 0 }), frame(finish, { opacity: 0, easing: ease }),
      frame(finish + 160, { opacity: 1 }), frame(finish + 560, { opacity: .65 }),
      frame(duration, { opacity: .65 }),
    ]);
  });

  const brush = panel.querySelector('[data-manicure-brush]');
  if (brush) {
    const outside = pose([-220, 720], -158);
    const parked = { opacity: 0, transform: outside };
    const frames = [frame(0, parked), frame(phase + 290, { ...parked, easing: ease })];
    nails.forEach(({ base, tip, brushAngle }, index) => {
      const start = phase + strokeStart(index);
      const stop = start + strokeDuration;
      frames.push(frame(start, { opacity: 1, transform: pose(base, brushAngle), easing: ease }));
      const next = nails[index + 1];
      frames.push(frame(stop, { opacity: 1, transform: pose(tip, brushAngle), easing: next ? 'ease-out' : ease }));
      if (next) {
        const lifted: Point = [(tip[0] + next.base[0]) / 2 + 20, (tip[1] + next.base[1]) / 2 - 34];
        frames.push(frame(stop + transferDuration / 2, {
          opacity: .9, transform: pose(lifted, (brushAngle + next.brushAngle) / 2), easing: 'ease-in',
        }));
      }
    });
    const offscreen = { opacity: 0, transform: pose([1380, -120], -42) };
    frames.push(frame(phase + 5360, offscreen), frame(duration, offscreen));
    animate(brush, frames);
  }

  return animations;
}
