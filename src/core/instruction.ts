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
  if (shape === 'apple') return `<g ${common}><path d="M190 39 C178 25 151 34 157 57 C161 79 177 87 190 77 C203 87 219 79 223 57 C229 34 202 25 190 39Z"/><path d="M190 40 Q190 25 200 20" fill="none" stroke="#6e4c31" stroke-width="4"/><path d="M193 27 Q211 16 213 27 Q204 35 193 27" fill="#75bd74" stroke="#f7e9c2" stroke-width="2"/></g>`;
  if (shape === 'pear') return `<g ${common}><path d="M190 26 C177 26 180 41 174 46 C158 58 164 82 190 84 C216 82 222 58 206 46 C200 41 203 26 190 26Z"/><path d="M190 28 L194 17" fill="none" stroke="#6e4c31" stroke-width="4"/><path d="M193 20 Q210 13 209 24 Q202 28 193 20" fill="#75bd74" stroke="#f7e9c2" stroke-width="2"/></g>`;
  if (shape === 'mushroom') return `<g ${common}><path d="M180 55 H200 L204 81 H176Z" fill="#f5dfc0"/><path d="M155 55 C157 19 223 19 225 55Z"/><circle cx="178" cy="43" r="5" fill="#fff7de"/><circle cx="203" cy="38" r="6" fill="#fff7de"/></g>`;
  if (shape === 'flower') return `<g ${common}><path d="M190 57 V84" fill="none" stroke="#77ba76" stroke-width="5"/><path d="M188 69 Q174 57 169 68 Q179 76 188 69 M192 74 Q207 61 213 73 Q203 80 192 74" fill="#77ba76" stroke="#f7e9c2" stroke-width="2"/><circle cx="190" cy="42" r="13"/><circle cx="172" cy="47" r="12"/><circle cx="208" cy="47" r="12"/><circle cx="178" cy="28" r="12"/><circle cx="202" cy="28" r="12"/><circle cx="190" cy="42" r="9" fill="#ffe39a"/></g>`;
  return `<polygon points="190,20 221,52 190,84 159,52" ${common}/>`;
}
export function instructionSvg(task: Task): string {
  const {shape,color} = task.request;
  const label = strings.instruction(color,shape);
  return `<svg class="instruction-svg" data-task-id="${task.id}" data-shape="${shape}" data-color="${color}" viewBox="0 0 260 105" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">${bear}<path d="M147 52 H102 M102 52 L113 42 M102 52 L113 62" fill="none" stroke="#fff3c4" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><g data-role="requested-item">${itemShape(shape,color)}</g></svg>`;
}
