import type {Task} from './engine';
import {strings} from './strings';

const bear = `<g aria-hidden="true"><circle cx="53" cy="52" r="25" fill="#a97752"/><circle cx="36" cy="31" r="9" fill="#a97752"/><circle cx="70" cy="31" r="9" fill="#a97752"/><circle cx="45" cy="49" r="2.8" fill="#253e39"/><circle cx="61" cy="49" r="2.8" fill="#253e39"/><ellipse cx="53" cy="61" rx="7" ry="5" fill="#e4bd91"/><circle cx="53" cy="58" r="2.5" fill="#253e39"/></g>`;
const arrowToBear = `<path d="M147 52 H101 M101 52 L112 42 M101 52 L112 62" fill="none" stroke="#f7edc5" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"/>`;
const item = (shape: string, drawing: string) => `<g data-role="requested-item" data-shape="${shape}">${drawing}</g>`;

export function instructionSvg(task: Task): string {
  let picture: string;
  let label: string;
  let shape: string;
  if (task.kind === 'lamp') {
    shape = 'lamp'; label = strings.lamp;
    picture = `<circle cx="44" cy="52" r="25" fill="#f9df77" opacity=".22"/><circle cx="44" cy="52" r="13" fill="#f9df77"/><path d="M80 52 H131 M131 52 L120 42 M131 52 L120 62" fill="none" stroke="#f7edc5" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>${item(shape, `<path d="M182 22 V32 M162 38 Q182 25 202 38 L198 74 Q182 84 166 74 Z" fill="#f6d770" stroke="#ffeaa0" stroke-width="5"/><path d="M171 78 H193" stroke="#8c6347" stroke-width="7" stroke-linecap="round"/>`)}`;
  } else {
    label = strings[task.answer as 'red' | 'blue' | 'yellow'];
    if (task.answer === 'red') {
      shape = 'apple';
      picture = `${bear}${arrowToBear}${item(shape, `<path d="M190 32 C176 22 160 34 164 55 C168 80 181 87 190 80 C199 87 212 80 216 55 C220 34 204 22 190 32 Z" fill="#ed8177" stroke="#ffe7cf" stroke-width="3"/><path d="M190 31 Q195 20 205 20 Q201 30 190 31" fill="#8bc27e"/><path d="M190 32 V22" stroke="#6b7651" stroke-width="3"/>`)}`;
    } else if (task.answer === 'blue') {
      shape = 'circle';
      picture = `${bear}${arrowToBear}${item(shape, `<circle cx="190" cy="52" r="26" fill="#83b9dc" stroke="#e3f3fa" stroke-width="3"/>`)}`;
    } else if (task.answer === 'yellow') {
      shape = 'star';
      picture = `${bear}${arrowToBear}${item(shape, `<polygon points="190,23 198,43 220,43 203,56 210,78 190,65 170,78 177,56 160,43 182,43" fill="#ffdc70" stroke="#fff2bb" stroke-width="3" stroke-linejoin="round"/>`)}`;
    } else throw new Error(`Unknown requested item: ${task.answer}`);
  }
  return `<svg class="instruction-svg" data-task-id="${task.id}" data-item="${task.answer}" data-shape="${shape}" viewBox="0 0 260 105" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">${picture}</svg>`;
}
