import type {Shape,Task,Color} from './engine';
import {colors} from './engine';
import {strings} from './strings';
const bear = `<g aria-hidden="true"><circle cx="52" cy="51" r="24" fill="#b5835d"/><circle cx="36" cy="30" r="9" fill="#b5835d"/><circle cx="68" cy="30" r="9" fill="#b5835d"/><circle cx="44" cy="49" r="2.8" fill="#203b37"/><circle cx="60" cy="49" r="2.8" fill="#203b37"/><ellipse cx="52" cy="61" rx="7" ry="5" fill="#eed0a7"/></g>`;
function itemShape(shape: Shape, color: Color): string {
  const fill = colors[color];
  const common = `fill="${fill}" stroke="#fff7de" stroke-width="3"`;
  if (shape === 'circle') return `<circle cx="190" cy="52" r="26" ${common}/>`;
  if (shape === 'square') return `<rect x="165" y="27" width="50" height="50" rx="4" ${common}/>`;
  if (shape === 'triangle') return `<polygon points="190,23 220,78 160,78" ${common}/>`;
  if (shape === 'star') return `<polygon points="190,21 198,42 221,42 203,56 210,80 190,66 170,80 177,56 159,42 182,42" ${common}/>`;
  if (shape === 'oval') return `<ellipse cx="190" cy="52" rx="31" ry="21" ${common}/>`;
  return `<polygon points="190,20 221,52 190,84 159,52" ${common}/>`;
}
export function instructionSvg(task: Task): string {
  const {shape,color} = task.request;
  const label = strings.instruction(color,shape);
  return `<svg class="instruction-svg" data-task-id="${task.id}" data-shape="${shape}" data-color="${color}" viewBox="0 0 260 105" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">${bear}<path d="M147 52 H102 M102 52 L113 42 M102 52 L113 62" fill="none" stroke="#fff3c4" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><g data-role="requested-item">${itemShape(shape,color)}</g></svg>`;
}
